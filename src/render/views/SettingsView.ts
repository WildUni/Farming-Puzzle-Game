// The Settings pop-up behind the top bar's gear: a shade, a wooden panel with the Sound toggle
// and Reset save data, and a close button. Reset asks first: the first tap turns the button red
// and reads "Tap again to reset"; the second clears the high scores and settings (the defaults
// of app/saves.ts). Closing the pop-up cancels a pending reset. The seed field moved to the
// pre-run sheet. The shade swallows clicks while it is open. See specs/ui.md.
import { GameObjects, Scene } from "phaser"
import { defaultSave, setSoundOn } from "../../app/saves"
import { RESET_CONFIRM_TEXT, RESET_DONE_TEXT, RESET_SAVE_TEXT, soundButtonText } from "../format"
import { getSave, putSave } from "../saves"
import { applyOnlineProgress } from "../online"
import { body, ink, light } from "../theme"
import { Slice, addIcon } from "../art"
import { addShade } from "./shade"
import { H, W } from "../wide"
import { Button } from "./Button"
import { riseIn } from "./slide"

const DEPTH = 100
const PANEL_W = 540
const PANEL_H = 380

type Part = { setVisible(visible: boolean): unknown }

export class SettingsView {
    private shade: GameObjects.Rectangle
    private parts: Part[] = []
    private buttons: Button[] = []
    private sound: Button
    private reset: Button
    private status: GameObjects.Text
    private confirming = false

    // `onReset` runs after the save is cleared, so the page can redraw what it showed.
    constructor(
        private scene: Scene,
        onReset: () => void = () => {}
    ) {
        const cy = H / 2 - 60
        const top = cy - PANEL_H / 2

        this.shade = addShade(scene, DEPTH).on("pointerdown", () => this.close())
        // The panel swallows its own clicks so they don't close it.
        const panel = new Slice(scene, "ui-frame-wood", W / 2, cy, PANEL_W, PANEL_H).setDepth(DEPTH)
        const blocker = scene.add
            .zone(W / 2, cy, PANEL_W, PANEL_H)
            .setDepth(DEPTH)
            .setInteractive()
        const close = addIcon(scene, "ui-icon-close", W / 2 + PANEL_W / 2 - 44, top + 46, 58)
            .setDepth(DEPTH + 2)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => this.close())
        this.parts.push(
            panel,
            blocker,
            close,
            scene.add
                .text(W / 2, top + 50, "Settings", light(42, "#4a2a10"))
                .setOrigin(0.5)
                .setDepth(DEPTH + 1)
        )

        // Sound: the label on the left, the toggle on the right.
        const soundY = top + 140
        const left = W / 2 - PANEL_W / 2 + 50
        this.parts.push(
            new Slice(scene, "ui-card-parchment", W / 2, soundY, PANEL_W - 60, 84).setDepth(DEPTH),
            scene.add
                .text(left, soundY, "Sound", ink(28))
                .setOrigin(0, 0.5)
                .setDepth(DEPTH + 1)
        )
        this.sound = new Button(
            scene,
            W / 2 + 120,
            soundY,
            200,
            58,
            soundButtonText(getSave(scene).soundOn),
            () => {
                const save = setSoundOn(getSave(scene), !getSave(scene).soundOn)
                putSave(scene, save)
                this.sound.setText(soundButtonText(save.soundOn))
            },
            { style: "yellow", fontSize: 22, depth: DEPTH + 1 }
        )

        // Reset save data, with a second tap to confirm.
        const resetY = soundY + 104
        this.reset = new Button(
            scene,
            W / 2,
            resetY,
            PANEL_W - 100,
            64,
            RESET_SAVE_TEXT,
            () => {
                if (!this.confirming) {
                    this.confirming = true
                    this.refreshReset()
                    return
                }
                putSave(scene, defaultSave())
                applyOnlineProgress(scene) // the server's levels and currency stay
                this.confirming = false
                this.refreshReset()
                this.sound.setText(soundButtonText(getSave(scene).soundOn))
                this.status.setText(RESET_DONE_TEXT)
                onReset()
            },
            { style: "neutral", fontSize: 22, depth: DEPTH + 1 }
        )
        this.status = scene.add
            .text(W / 2, resetY + 54, "", body(17))
            .setOrigin(0.5)
            .setDepth(DEPTH + 1)
        this.parts.push(this.status)
        this.buttons.push(this.sound, this.reset)

        this.close()
    }

    open(): void {
        this.status.setText("")
        this.show(true)
        const parts = this.parts as unknown as GameObjects.GameObject[]
        riseIn(this.scene, [...parts, ...this.buttons.flatMap((b) => b.objects)], { stagger: 0 })
    }

    close(): void {
        this.confirming = false
        this.refreshReset()
        this.show(false)
    }

    private refreshReset(): void {
        this.reset
            .setText(this.confirming ? RESET_CONFIRM_TEXT : RESET_SAVE_TEXT)
            .setStyle(this.confirming ? "red" : "neutral")
    }

    private show(visible: boolean): void {
        this.shade.setVisible(visible)
        this.shade.input!.enabled = visible
        for (const part of this.parts) part.setVisible(visible)
        for (const b of this.buttons) b.setVisible(visible)
    }
}
