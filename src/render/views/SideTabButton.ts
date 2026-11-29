// A button on the wooden tab along the right edge of the board: a picture with a short caption
// under it. Buy life and Miracle grow use it. Disabled buttons are faded and ignore clicks; an
// active one (Miracle grow while a plot is being chosen) gets a yellow ring.
import { GameObjects, Scene } from "phaser"
import { ART, light } from "../theme"
import { Slice, addIcon } from "../art"
import { PLAY } from "./layout"

const W = PLAY.sideTabW
const H = 138
const ICON = 62

export class SideTabButton {
    private tab: Slice
    private icon: GameObjects.Image
    private label: GameObjects.Text
    private ring: GameObjects.Graphics
    private zone: GameObjects.Zone
    private enabled = true
    readonly bottom: number

    // `top` is the tab piece's top edge.
    constructor(scene: Scene, top: number, icon: string, onClick: () => void) {
        const x = PLAY.width - W / 2 + 6
        const cx = x - 6 // the visible middle of the tab
        const y = top + H / 2
        this.bottom = top + H
        this.tab = new Slice(scene, "ui-side-tab-right", x, y, W, H)
        this.icon = addIcon(scene, icon, cx, y - 22, ICON)
        this.ring = scene.add
            .graphics()
            .lineStyle(5, ART.yellow, 1)
            .strokeCircle(cx, y - 22, ICON / 2 + 4)
        this.label = scene.add
            .text(
                cx,
                y + 36,
                "",
                light(13, "#3b2410", {
                    align: "center",
                    lineSpacing: -3,
                    wordWrap: { width: W - 12 }
                })
            )
            .setOrigin(0.5)
        this.zone = scene.add
            .zone(cx, y, W, H)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => this.enabled && onClick())
    }

    update(visible: boolean, text: string, enabled: boolean, active = false): void {
        for (const part of [this.tab, this.icon, this.label]) part.setVisible(visible)
        this.ring.setVisible(visible && active)
        this.zone.input!.enabled = visible
        if (!visible) return
        this.enabled = enabled
        this.label.setText(text)
        this.icon.setAlpha(enabled ? 1 : 0.45)
        this.label.setAlpha(enabled ? 1 : 0.7)
        this.zone.input!.cursor = enabled ? "pointer" : "default"
    }
}
