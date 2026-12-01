// Crop bar: one wooden tile per crop, in id order, always on the play screen, with the crop's
// picture, name and grow time. Clicking one selects it (yellow); an empty plot click then plants
// the selected crop, which stays selected so several plots can be planted in a row. The
// selection is screen state kept by the Game scene, never part of GameState. Tiles narrow to fit
// when four crops are brought, with a smaller picture and text. See specs/ui.md.
import { GameObjects, Scene } from "phaser"
import type { CropTable } from "../../sim/types"
import { cropName, formatClock } from "../format"
import { ART, body, ink } from "../theme"
import { Slice, addIcon, cropIcon } from "../art"
import { PLAY } from "./layout"

const MAX_TILE_W = 216
const TILE_H = 96
const GAP = 10
const SIDE = 12 // room kept at each side of the screen

type Tile = {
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
        const TILE_W = Math.min(MAX_TILE_W, (PLAY.width - 2 * SIDE - (n - 1) * GAP) / n)
        const narrow = TILE_W < MAX_TILE_W
        const iconX = narrow ? 34 : 46
        const textX = narrow ? 64 : 90
        const step = TILE_W + GAP
        const x0 = PLAY.width / 2 - ((this.ids.length - 1) * step) / 2
        const y = PLAY.cropBarY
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
            const parts = [
                addIcon(scene, cropIcon(id, true), x - TILE_W / 2 + iconX, y, narrow ? 52 : 68),
                scene.add
                    .text(
                        x - TILE_W / 2 + textX,
                        y - 14,
                        cropName(crops[id]),
                        ink(narrow ? 18 : 22)
                    )
                    .setOrigin(0, 0.5),
                scene.add
                    .text(
                        x - TILE_W / 2 + textX,
                        y + 18,
                        formatClock(crops[id].growTicks),
                        body(narrow ? 16 : 19)
                    )
                    .setOrigin(0, 0.5)
            ]
            const zone = scene.add
                .zone(x, y, TILE_W, TILE_H)
                .setInteractive({ useHandCursor: true })
                .on("pointerdown", () => this.usable && onSelect(id))
            return { bg, ring, parts, zone }
        })
    }

    // The first crop, selected when a run starts.
    get first(): string {
        return this.ids[0]
    }

    // `selected` is drawn yellow; `usable` is false while the board is covered or the run is over.
    // `shown` is false while the drawer is open over the bar.
    update(selected: string, usable: boolean, shown = true): void {
        this.usable = usable && shown
        this.tiles.forEach((t, i) => {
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
