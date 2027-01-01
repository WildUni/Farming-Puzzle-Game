// Crop bar: one wooden tile per crop, in id order, always on the play screen, with the crop's
// picture, name and grow time. Clicking one selects it (yellow); an empty plot click then plants
// the selected crop, which stays selected so several plots can be planted in a row. The
// selection is screen state kept by the Game scene, never part of GameState. Tiles narrow to fit
// when four crops are brought, with a smaller picture and text. See specs/ui.md.
import { GameObjects, Scene } from "phaser"
import type { CropTable, GameState } from "../../sim/types"
import { cropName, formatClock } from "../format"
import { ART, body, ink } from "../theme"
import { Slice, addIcon, cropIcon } from "../art"
import { isWide } from "../wide"
import { playLayout } from "./layout"

const GAP = 10
const SIDE = 12 // room kept at each side of the screen

type Tile = {
    held: GameObjects.Text | null // how many are in storage, in landscape

    bg: Slice
    ring: GameObjects.Graphics
    parts: GameObjects.GameObject[]
    zone: GameObjects.Zone
}

export class CropBar {
    private ids: string[]
    private tiles: Tile[]
    private usable = true

    constructor(scene: Scene, crops: CropTable, onSelect: (cropId: string) => void) {
        this.ids = Object.keys(crops).sort()
        const n = this.ids.length
        // Landscape's tiles are bigger, with room for how many are held.
        const wide = isWide()
        const { left, right, cropBar } = playLayout()
        const { y, tileW: MAX_TILE_W, tileH: TILE_H } = cropBar
        const TILE_W = Math.min(MAX_TILE_W, (right - left - 2 * SIDE - (n - 1) * GAP) / n)
        const narrow = !wide && TILE_W < MAX_TILE_W
        const iconX = wide ? 62 : narrow ? 34 : 46
        const textX = wide ? 116 : narrow ? 64 : 90
        const step = TILE_W + GAP
        const x0 = (left + right) / 2 - ((this.ids.length - 1) * step) / 2
        this.tiles = this.ids.map((id, i) => {
            const x = x0 + i * step
            const bg = new Slice(scene, "ui-crop-tile", x, y, TILE_W, TILE_H)
            const ring = scene.add
                .graphics()
                .lineStyle(6, ART.yellow, 1)
                .strokeRoundedRect(
                    x - TILE_W / 2 - 3,
                    y - TILE_H / 2 - 3,
                    TILE_W + 6,
                    TILE_H + 6,
                    18
                )
            const held = wide
                ? scene.add.text(x - TILE_W / 2 + textX, y + 36, "", ink(21)).setOrigin(0, 0.5)
                : null
            const parts = [
                ...(held === null ? [] : [held]),
                addIcon(
                    scene,
                    cropIcon(id, true),
                    x - TILE_W / 2 + iconX,
                    y,
                    wide ? 92 : narrow ? 52 : 68
                ),
                scene.add
                    .text(
                        x - TILE_W / 2 + textX,
                        y - (wide ? 36 : 14),
                        cropName(crops[id]),
                        ink(wide ? 25 : narrow ? 18 : 22)
                    )
                    .setOrigin(0, 0.5),
                scene.add
                    .text(
                        x - TILE_W / 2 + textX,
                        y + (wide ? 0 : 18),
                        formatClock(crops[id].growTicks),
                        body(wide ? 21 : narrow ? 16 : 19)
                    )
                    .setOrigin(0, 0.5)
            ]
            const zone = scene.add
                .zone(x, y, TILE_W, TILE_H)
                .setInteractive({ useHandCursor: true })
                .on("pointerdown", () => this.usable && onSelect(id))
            return { held, bg, ring, parts, zone }
        })
    }

    // `selected` is drawn yellow; `usable` is false while the board is covered or the run is over.
    // `shown` is false while the drawer is open over the bar.
    update(
        inventory: GameState["inventory"],
        selected: string,
        usable: boolean,
        shown = true
    ): void {
        this.usable = usable && shown
        this.tiles.forEach((t, i) => {
            t.held?.setText(`${inventory[this.ids[i]] ?? 0} held`)
            const on = this.ids[i] === selected
            t.bg.setVisible(shown)
            for (const p of t.parts) (p as GameObjects.Image).setVisible(shown)
            t.zone.input!.enabled = shown
            t.ring.setVisible(on && shown)
            if (on) t.bg.setTint(0xffe27a)
            else t.bg.clearTint()
            const alpha = usable ? 1 : 0.55
            t.bg.setAlpha(alpha)
            for (const p of t.parts) (p as GameObjects.Image).setAlpha(alpha)
        })
    }
}
