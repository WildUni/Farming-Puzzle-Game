// The plots on the background's soil patch: all 15 (MAX_PLOTS), PLOT_COLUMNS (3) a row (UI plan,
// section 6), drawn from the start. Plots the farm hasn't unlocked yet are greyed tiles with a
// lock, and ignore taps; they fill from the back row forward as Extra plot is bought. Each plot is a raised soil tile (plot-tile-left, -middle or -right, by where it sits in
// its row) with its crop drawn at its growth stage (seed mound, sprout, growing, ready), a
// sparkle ring around a ready crop and a growth ring (fx-progress-ring-1 … 8) at the
// bottom-right of a growing one's tile. The patch is drawn in perspective, so each row takes its
// width and height from the patch at its depth (fieldEdges, fieldRows): back rows are smaller
// and flatter, front rows bigger. Reports clicks by plot index.
// Event and upgrade markers come from plotOverlays: frost and drought cover the tile's top
// (under its crop), crows,
// worms and birds sit on it as critters, and the rest show as small badges along its top. The
// plot a plot event will hit gets a red outline and the event's icon. While a power-up,
// fertilizer or Miracle grow is being aimed, the valid plots get a yellow outline and the rest
// are dimmed.
import { GameObjects, Scene } from "phaser"
import type { GameState, Plot } from "../../sim/types"
import { progress } from "../../sim/plot"
import { MAX_PLOTS, PLOT_COLUMNS } from "../../sim/game_constants"
import { growthRingFrame, isFogged, plotOverlays } from "../format"
import type { PlotOverlay } from "../format"
import { ART, light } from "../theme"
import { PLOT_TILES, cropHarvest, cropStage, eventIcon, fitIcon, plotTile } from "../art"
import { fieldEdges, fieldRows, fieldScale } from "./layout"

const MAX_ROWS = MAX_PLOTS / PLOT_COLUMNS // 5
const LOCK_SIZE = 34 // the lock on a locked plot
const TILE_W = 0.88 // a tile's width, as a share of its column on the patch
const TILE_H = 0.86 // a tile's height, as a share of its row
const EDGE_ROOM = 0.05 // the patch's width left clear at each side, as a share
const CROP_BASE = 210 // a tile this wide draws its crop at 95% of the crop art's size
const TOP_Y = PLOT_TILES.top / 2 - 0.5 // the tile's flat top's centre, from the tile's centre
const RING_SIZE = 32 // the growth ring
const BADGE_SIZE = 30
const CRITTER_MS = 320 // a critter's two frames swap this often

// Badges along the top of the bed, in this order.
const BADGES: Partial<Record<PlotOverlay, string>> = {
    shield: "upgrade-greenhouse",
    fertilized: "ui-icon-fertilizer",
    clover: "event-lucky-clover",
    wet: "event-rain-shower",
    fast: "event-sunny-spell"
}

// Critters that sit on the bed: two frames each.
const CRITTERS: Partial<Record<PlotOverlay, string>> = {
    blocked: "critter-crow",
    seeds: "critter-bird",
    worms: "critter-worm"
}

type Square = {
    w: number // the tile's size: rows nearer the front are bigger
    h: number
    root: GameObjects.Container
    soil: GameObjects.Image
    glow: GameObjects.Image
    crop: GameObjects.Image
    cover: GameObjects.Image // frost or drought over the bed
    critter: GameObjects.Image
    critterKey: string | null
    badges: GameObjects.Image[]
    outline: GameObjects.Graphics
    ring: GameObjects.Image
    fog: GameObjects.Text
    zone: GameObjects.Zone
}

// The growth stage drawn for a plot: 1 seed mound, 2 sprout, 3 growing, 4 ready.
function stageOf(plot: Plot, now: number): 1 | 2 | 3 | 4 {
    if (plot.state === "ready") return 4
    const p = progress(plot, now)
    return p < 0.25 ? 1 : p < 0.6 ? 2 : 3
}

export class PlotsView {
    private scene: Scene
    private onClick: (plot: number) => void
    private squares: Square[] = [] // the unlocked plots
    private locks: GameObjects.Container[] = [] // the locked ones
    private builtFor = "" // the plot count and top the grid was laid out for
    private frame = 0
    private rows = fieldRows(MAX_ROWS)
    private scale = fieldScale()

    constructor(scene: Scene, onClick: (plot: number) => void) {
        this.scene = scene
        this.onClick = onClick
        scene.time.addEvent({
            delay: CRITTER_MS,
            loop: true,
            callback: () => {
                this.frame = 1 - this.frame
                for (const s of this.squares) {
                    if (s.critterKey !== null)
                        s.critter.setTexture(`${s.critterKey}-frame${this.frame + 1}`)
                }
            }
        })
    }

    // `selected` is a plot to outline, or null. `targets` lists the plots a power-up can be
    // used on while the player is choosing one (the rest are dimmed), else null. `top` is where
    // the grid may start: below the order tickets, which reach lower during a rush wave.
    update(
        state: GameState,
        selected: number | null,
        targets: number[] | null = null,
        top: number = 0
    ): void {
        const key = `${state.plots.length}:${Math.round(top)}`
        if (key !== this.builtFor) {
            this.builtFor = key
            this.build(state.plots.length, top)
        }

        const BADGE = BADGE_SIZE * this.scale
        const RING = RING_SIZE * this.scale
        const overlays = plotOverlays(state)
        const fog = isFogged(state)
        state.plots.forEach((plot, i) => {
            const sq = this.squares[i]
            const here = overlays[i]
            const { w, h } = sq
            const s = w / CROP_BASE

            // The crop at its stage.
            sq.crop.setVisible(plot.state !== "empty")
            if (plot.state !== "empty") {
                sq.crop
                    .setTexture(cropStage(plot.cropId, stageOf(plot, state.tick)))
                    .setScale(s * 0.95)
                    .setOrigin(0.5, 200 / 224)
            }
            sq.glow.setVisible(plot.state === "ready")

            // Frost and drought cover the bed; a sunny spell warms it.
            const cover = here.includes("frozen")
                ? "overlay-frost"
                : here.includes("dry")
                  ? "overlay-drought"
                  : null
            sq.cover.setVisible(cover !== null)
            // Stretched over the tile's flat top.
            if (cover !== null) {
                sq.cover
                    .setTexture(cover)
                    .setDisplaySize(w * 0.8, h * PLOT_TILES.top * 0.85)
                    .setY(h * TOP_Y)
            }
            const warm = here.includes("fast") ? 0xffe8a0 : null
            const cold = here.includes("frozen") ? ART.frozenTint : null
            const tint = cold ?? warm
            for (const part of [sq.soil, sq.crop]) {
                if (tint === null) part.clearTint()
                else part.setTint(tint)
            }

            // One critter at a time: crows first, then birds, then worms.
            const critter = (["blocked", "seeds", "worms"] as PlotOverlay[]).find((m) =>
                here.includes(m)
            )
            sq.critterKey = critter === undefined ? null : CRITTERS[critter]!
            sq.critter.setVisible(sq.critterKey !== null)
            if (sq.critterKey !== null) {
                fitIcon(sq.critter, `${sq.critterKey}-frame${this.frame + 1}`, w * 0.38)
            }

            // Badges, and the incoming event's icon on its target plot.
            const badgeKeys = (Object.keys(BADGES) as PlotOverlay[])
                .filter((m) => here.includes(m))
                .map((m) => BADGES[m]!)
            if (here.includes("target") && state.event !== null) {
                badgeKeys.unshift(eventIcon(state.event.id))
            }
            sq.badges.forEach((b, j) => {
                b.setVisible(j < badgeKeys.length)
                if (j < badgeKeys.length) {
                    fitIcon(b, badgeKeys[j], BADGE).setPosition(
                        -w / 2 + BADGE / 2 + 4 + j * (BADGE + 2),
                        -h / 2 + BADGE / 2 - 4
                    )
                }
            })

            // Outlines: the event's target in red, aimable plots and `selected` in yellow.
            const isTarget = targets !== null && targets.includes(i)
            const lit = targets === null ? i === selected : isTarget
            sq.outline.clear()
            const color = here.includes("target") ? ART.red : lit ? ART.yellow : null
            if (color !== null) {
                sq.outline
                    .lineStyle(6, color, 1)
                    .strokeRoundedRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 16)
            }
            sq.root.setAlpha(targets !== null && !isTarget ? 0.45 : 1)

            // Growth ring on a growing crop's bed; Fog hides how far along it is.
            const growing = plot.state === "growing"
            sq.ring.setVisible(growing && !fog)
            sq.fog.setVisible(growing && fog)
            if (growing && !fog) {
                const key = `fx-progress-ring-${growthRingFrame(progress(plot, state.tick))}`
                fitIcon(sq.ring, key, RING)
            }
        })
    }

    // Harvest pop: the plot punches up in size, the harvested crop (crop-<crop>-harvest) jumps
    // out of it and floats up, and a coin bursts out beside it.
    pop(plot: number, cropId: string): void {
        const square = this.squares[plot]
        if (square === undefined) return
        const { root } = square
        this.scene.tweens.killTweensOf(root)
        root.setScale(1)
        this.scene.tweens.add({
            targets: root,
            scale: 1.1,
            duration: 90,
            yoyo: true,
            ease: "Quad.Out"
        })
        const key = cropHarvest(cropId)
        const size = square.w * 0.6
        const picked = fitIcon(this.scene.add.image(root.x, root.y - 10, key), key, size).setDepth(
            61
        )
        const full = picked.scale
        picked.setScale(full * 0.4)
        this.scene.tweens.add({
            targets: picked,
            scale: full,
            y: root.y - square.h * 0.9,
            duration: 220,
            ease: "Back.Out",
            onComplete: () =>
                this.scene.tweens.add({
                    targets: picked,
                    y: picked.y - 40,
                    alpha: 0,
                    delay: 180,
                    duration: 320,
                    ease: "Quad.In",
                    onComplete: () => picked.destroy()
                })
        })
        const coin = this.scene.add
            .image(root.x + square.w * 0.3, root.y - 10, "fx-coin-pop-frame1")
            .setScale(0.9)
            .setDepth(60)
        let frame = 1
        this.scene.time.addEvent({
            delay: 70,
            repeat: 3,
            callback: () => {
                if (!coin.active) return // on a slow device the tween below can end first
                frame = Math.min(4, frame + 1)
                coin.setTexture(`fx-coin-pop-frame${frame}`)
            }
        })
        this.scene.tweens.add({
            targets: coin,
            y: root.y - 70,
            alpha: 0,
            duration: 420,
            ease: "Cubic.Out",
            onComplete: () => coin.destroy()
        })
    }

    // Lays out all MAX_PLOTS plots in rows of PLOT_COLUMNS on the soil patch (fieldRows), the
    // first `count` unlocked and the rest locked. A row is as wide as the patch at its depth,
    // split into PLOT_COLUMNS columns. If the order tickets reach past the first row (`top`), the
    // rows move down to clear them. Rebuilt whenever the plot count or the top changes.
    private build(count: number, top: number): void {
        this.squares.forEach((s) => s.root.destroy())
        this.locks.forEach((l) => l.destroy())
        this.locks = []

        const FULL_FARM = this.rows
        const LOCK = LOCK_SIZE * this.scale
        const cols = PLOT_COLUMNS
        const shift = Math.max(0, top - (FULL_FARM[0].y - FULL_FARM[0].h / 2))

        const squares: Square[] = []
        for (let i = 0; i < MAX_PLOTS; i++) {
            const row = Math.floor(i / cols)
            const y = FULL_FARM[row].y + shift
            const [left, right] = fieldEdges(y)
            const room = (right - left) * (1 - 2 * EDGE_ROOM)
            const cellW = room / cols
            const offset = (i % cols) - (cols - 1) / 2
            const x = (left + right) / 2 + offset * cellW
            const w = cellW * TILE_W
            const h = FULL_FARM[row].h * TILE_H
            const tile = this.scene.add.image(0, 0, plotTile(offset)).setDisplaySize(w, h)
            if (i >= count) {
                // Locked: a grey tile with a lock on it.
                tile.setTint(ART.grey).setAlpha(0.7)
                const lock = fitIcon(
                    this.scene.add.image(0, h * TOP_Y, "ui-icon-lock"),
                    "ui-icon-lock",
                    LOCK
                ).setAlpha(0.85)
                this.locks.push(this.scene.add.container(x, y, [tile, lock]).setDepth(10 + row))
                continue
            }
            squares.push(this.square(i, x, y, w, h, FULL_FARM[row].h, row, tile))
        }
        this.squares = squares
    }

    // An unlocked plot's parts, around its tile, in a container at (x, y).
    private square(
        i: number,
        x: number,
        y: number,
        w: number,
        h: number,
        rowH: number,
        row: number,
        soil: GameObjects.Image
    ): Square {
        const RING = RING_SIZE * this.scale
        const s = w / CROP_BASE
        const glow = this.scene.add.image(0, 4, "fx-ready-glow").setScale(s * 1.12)
        // The crop stands on the middle of the tile's flat top.
        const crop = this.scene.add.image(0, h * TOP_Y, "plot-seed-mound").setOrigin(0.5, 200 / 224)
        const cover = this.scene.add.image(0, 0, "overlay-frost")
        const critter = this.scene.add.image(w * 0.28, -h * 0.18, "critter-crow-frame1")
        const badges = Array.from({ length: 4 }, () => this.scene.add.image(0, 0, "ui-icon-coin"))
        const outline = this.scene.add.graphics()
        // The growth ring sits at the tile's bottom-right, on its edge.
        const ring = this.scene.add.image(
            w / 2 - RING / 2 - 2,
            h / 2 - RING / 2 - 2,
            "fx-progress-ring-1"
        )
        const fog = this.scene.add.text(0, -6, "?", light(44 * this.scale)).setOrigin(0.5)
        // The tap area runs from the tile's foot up through its crop, a row's height (so it
        // stops where the row behind starts).
        const zone = this.scene.add
            .zone(0, h / 2 - rowH / 2, w + 8, rowH)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => this.onClick(i))
        const root = this.scene.add
            .container(x, y, [
                soil,
                cover,
                glow,
                crop,
                critter,
                ...badges,
                outline,
                ring,
                fog,
                zone
            ])
            .setDepth(10 + row)
        return {
            w,
            h,
            root,
            soil,
            glow,
            crop,
            cover,
            critter,
            critterKey: null,
            badges,
            outline,
            ring,
            fog,
            zone
        }
    }
}
