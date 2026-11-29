// The plot grid in the middle of the play screen: up to 15 plots, PLOT_COLUMNS (3) a row,
// centred (UI plan, section 6). Only unlocked plots are drawn, so a new run shows its first rows
// and the grid grows (and its beds shrink to fit) as plots unlock. Each plot is a garden bed with
// its crop drawn at its growth stage (seed mound, sprout, growing, ready), a sparkle ring around
// a ready crop and a growth bar under a growing one. Reports clicks by plot index.
// Event and upgrade markers come from plotOverlays: frost and drought cover the bed (under its
// crop), crows,
// worms and birds sit on it as critters, and the rest show as small badges along its top. The
// plot a plot event will hit gets a red outline and the event's icon. While a power-up,
// fertilizer or Miracle grow is being aimed, the valid plots get a yellow outline and the rest
// are dimmed.
import { GameObjects, Scene } from "phaser"
import type { GameState, Plot } from "../../sim/types"
import { progress } from "../../sim/plot"
import { PLOT_COLUMNS } from "../../sim/game_constants"
import { isFogged, plotOverlays } from "../format"
import type { PlotOverlay } from "../format"
import { ART, light } from "../theme"
import { Slice, cropStage, eventIcon, fitIcon } from "../art"
import { PLAY } from "./layout"

const COL_GAP = 18
const MAX_CELL_W = 172
const ROW_ROOM = 40 // under each bed: its growth bar, and room for the next row's crops
const SOIL_ASPECT = 176 / 256
const BAR_H = 14
const BADGE = 30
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
    root: GameObjects.Container
    soil: GameObjects.Image
    glow: GameObjects.Image
    crop: GameObjects.Image
    cover: GameObjects.Image // frost or drought over the bed
    critter: GameObjects.Image
    critterKey: string | null
    badges: GameObjects.Image[]
    outline: GameObjects.Graphics
    track: Slice
    bar: Slice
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
    private squares: Square[] = []
    private cellW = MAX_CELL_W
    private builtFor = "" // the plot count and top the grid was laid out for
    private frame = 0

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
        top: number = PLAY.plotsTop
    ): void {
        const key = `${state.plots.length}:${Math.round(top)}`
        if (key !== this.builtFor) {
            this.builtFor = key
            this.build(state.plots.length, top)
        }

        const overlays = plotOverlays(state)
        const fog = isFogged(state)
        const w = this.cellW
        const soilH = w * SOIL_ASPECT
        state.plots.forEach((plot, i) => {
            const sq = this.squares[i]
            const here = overlays[i]
            const s = w / 256

            // The crop at its stage.
            sq.crop.setVisible(plot.state !== "empty")
            if (plot.state !== "empty") {
                const key = cropStage(plot.cropId, stageOf(plot, state.tick))
                if (key.startsWith("portrait-")) {
                    // A round portrait (a crop with no field art) floats over the bed.
                    fitIcon(sq.crop, key, w * 0.5).setOrigin(0.5, 0.8)
                } else {
                    sq.crop
                        .setTexture(key)
                        .setScale(s * 0.95)
                        .setOrigin(0.5, 200 / 224)
                }
            }
            sq.glow.setVisible(plot.state === "ready")

            // Frost and drought cover the bed; a sunny spell warms it.
            const cover = here.includes("frozen")
                ? "overlay-frost"
                : here.includes("dry")
                  ? "overlay-drought"
                  : null
            sq.cover.setVisible(cover !== null)
            if (cover !== null) sq.cover.setTexture(cover).setScale(s)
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
                        -soilH / 2 + BADGE / 2 - 4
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
                    .strokeRoundedRect(-w / 2 - 2, -soilH / 2 - 2, w + 4, soilH + 4, 16)
            }
            sq.root.setAlpha(targets !== null && !isTarget ? 0.45 : 1)

            // Growth bar under a growing crop; Fog hides how far along it is.
            const growing = plot.state === "growing"
            sq.track.setVisible(growing && !fog)
            sq.bar.setVisible(growing && !fog)
            sq.fog.setVisible(growing && fog)
            if (growing && !fog) {
                const barW = w * 0.7
                const bw = Math.max(BAR_H, barW * progress(plot, state.tick))
                sq.bar.resize(bw, BAR_H * 0.75).setPosition(-barW / 2 + bw / 2, sq.track.y)
            }
        })
    }

    // Harvest pop: the plot punches up in size and coins burst out of it.
    pop(plot: number): void {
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
        const coin = this.scene.add
            .image(root.x, root.y - 10, "fx-coin-pop-frame1")
            .setScale(0.9)
            .setDepth(60)
        let frame = 1
        this.scene.time.addEvent({
            delay: 70,
            repeat: 3,
            callback: () => {
                frame = Math.min(4, frame + 1)
                coin.setTexture(`fx-coin-pop-frame${frame}`)
            }
        })
        this.scene.tweens.add({
            targets: coin,
            y: root.y - 80,
            alpha: 0,
            duration: 420,
            ease: "Cubic.Out",
            onComplete: () => coin.destroy()
        })
    }

    // Lays out `count` plots in rows of PLOT_COLUMNS, from `top` down to PLAY.plotsBottom, with
    // the beds as big as the rows allow. A last row that isn't full is centred. Rebuilt whenever
    // the plot count or the top changes.
    private build(count: number, top: number): void {
        this.squares.forEach((s) => s.root.destroy())

        const cols = PLOT_COLUMNS
        const rows = Math.max(1, Math.ceil(count / cols))
        const room = PLAY.width - 2 * PLAY.sideTabW
        const top0 = Math.max(PLAY.plotsTop, top)
        const height = PLAY.plotsBottom - top0
        const byWidth = (room - (cols - 1) * COL_GAP) / cols
        const byHeight = (height / rows - ROW_ROOM) / SOIL_ASPECT
        this.cellW = Math.max(60, Math.min(MAX_CELL_W, byWidth, byHeight))
        const w = this.cellW
        const soilH = w * SOIL_ASPECT
        const pitchY = soilH + ROW_ROOM
        const pitchX = w + COL_GAP
        // Centred in the board area, a little low so the top row's crops have room.
        const y0 = top0 + (height - (rows - 1) * pitchY) / 2 + 10
        const s = w / 256

        this.squares = Array.from({ length: count }, (_, i) => {
            const row = Math.floor(i / cols)
            const inRow = Math.min(cols, count - row * cols)
            const x = PLAY.width / 2 + ((i % cols) - (inRow - 1) / 2) * pitchX
            const y = y0 + row * pitchY
            const soil = this.scene.add.image(0, 0, "plot-soil").setScale(s)
            const glow = this.scene.add.image(0, 4, "fx-ready-glow").setScale(s * 1.12)
            const crop = this.scene.add
                .image(0, soilH * 0.16, "plot-seed-mound")
                .setOrigin(0.5, 200 / 224)
            const cover = this.scene.add.image(0, 0, "overlay-frost").setScale(s)
            const critter = this.scene.add.image(w * 0.28, -soilH * 0.18, "critter-crow-frame1")
            const badges = Array.from({ length: 4 }, () =>
                this.scene.add.image(0, 0, "ui-icon-coin")
            )
            const outline = this.scene.add.graphics()
            const barY = soilH / 2 + BAR_H / 2 + 2
            const track = new Slice(this.scene, "ui-bar-track", 0, barY, w * 0.7, BAR_H)
            const bar = new Slice(this.scene, "ui-bar-fill", 0, barY, w * 0.7, BAR_H * 0.75)
            bar.setTint(ART.green)
            const fog = this.scene.add.text(0, -6, "?", light(44)).setOrigin(0.5)
            const zone = this.scene.add
                .zone(0, 0, w, soilH + 24)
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
                    track,
                    bar,
                    fog,
                    zone
                ])
                .setDepth(10 + row)
            return {
                root,
                soil,
                glow,
                crop,
                cover,
                critter,
                critterKey: null,
                badges,
                outline,
                track,
                bar,
                fog,
                zone
            }
        })
    }
}
