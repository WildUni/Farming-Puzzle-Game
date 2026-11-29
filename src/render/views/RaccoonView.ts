// Raccoon: while one is in the barn, a red button with the raccoon covers the Storage pill in
// the bottom bar. Clicking it shoos the raccoon away. See specs/ui.md.
import { GameObjects, Scene } from "phaser"
import type { GameState } from "../../sim/types"
import { raccoonText } from "../format"
import { Button } from "./Button"
import { PILL_H, STORAGE_W, STORAGE_X } from "./DrawerView"
import { PLAY } from "./layout"

const DEPTH = 50 // above the bottom bar, below the pause shade
const FRAME_MS = 300

export class RaccoonView {
    private button: Button
    private critter: GameObjects.Image
    private frame = 1

    constructor(scene: Scene, onShoo: () => void) {
        this.button = new Button(scene, STORAGE_X, PLAY.barY, STORAGE_W, PILL_H, "", onShoo, {
            style: "red",
            fontSize: 16,
            depth: DEPTH
        })
        this.button.label.setX(STORAGE_X + 30)
        this.critter = scene.add
            .image(STORAGE_X - STORAGE_W / 2 + 46, PLAY.barY - 6, "critter-raccoon-frame1")
            .setScale(0.72)
            .setDepth(DEPTH + 3)
        scene.time.addEvent({
            delay: FRAME_MS,
            loop: true,
            callback: () => {
                this.frame = 3 - this.frame
                this.critter.setTexture(`critter-raccoon-frame${this.frame}`)
            }
        })
        this.button.setVisible(false)
        this.critter.setVisible(false)
    }

    // `usable` is false while paused, while an upgrade offer or the shop is open, and after the
    // run ends.
    update(state: GameState, usable: boolean): void {
        const text = raccoonText(state)
        this.button.setVisible(text !== null)
        this.critter.setVisible(text !== null)
        if (text === null) return
        this.button.setText(text).setEnabled(usable)
        // The label sits right of the raccoon.
        this.button.label.setX(STORAGE_X + 30)
    }
}
