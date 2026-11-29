// The Settings pop-up behind the top bar's gear: a shade, a wooden panel with the Sound toggle
// and, on the hub, the seed field (a blank seed picks one at random), and a close button.
// The shade swallows clicks while it is open. See specs/ui.md.
import { GameObjects, Scene } from "phaser"
import { setSoundOn } from "../../app/saves"
import { SEED_PLACEHOLDER, soundButtonText } from "../format"
import { getSave, putSave } from "../saves"
import { COLORS, body, ink, light } from "../theme"
import { Slice, addIcon } from "../art"
import { Button } from "./Button"

const W = 720
const DEPTH = 100
const PANEL_W = 540

type Part = { setVisible(visible: boolean): unknown }

export class SettingsView {
    private shade: GameObjects.Rectangle
    private parts: Part[] = []
    private buttons: Button[] = []
    private seedDom: GameObjects.DOMElement | null = null
    private error: GameObjects.Text | null = null

    // `seedField` is the hub's seed input; other pages pass none and show only Sound.
    constructor(scene: Scene, seedField: HTMLInputElement | null = null) {
        const H = scene.scale.height
        const panelH = seedField === null ? 250 : 390
        const cy = H / 2 - 60
        const top = cy - panelH / 2

        this.shade = scene.add
            .rectangle(0, 0, W, H, COLORS.shade, 0.45)
            .setOrigin(0)
            .setDepth(DEPTH)
            .setInteractive()
            .on("pointerdown", () => this.close())
        // The panel swallows its own clicks so they don't close it.
        const panel = new Slice(scene, "ui-frame-wood", W / 2, cy, PANEL_W, panelH).setDepth(DEPTH)
        const blocker = scene.add
            .zone(W / 2, cy, PANEL_W, panelH)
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
        const sound = new Button(
            scene,
            W / 2 + 120,
            soundY,
            200,
            58,
            soundButtonText(getSave(scene).soundOn),
            () => {
                const save = setSoundOn(getSave(scene), !getSave(scene).soundOn)
                putSave(scene, save)
                sound.setText(soundButtonText(save.soundOn))
            },
            { style: "yellow", fontSize: 22, depth: DEPTH + 1 }
        )
        this.buttons.push(sound)

        if (seedField !== null) {
            const seedY = soundY + 120
            this.parts.push(
                new Slice(
                    scene,
                    "ui-card-parchment",
                    W / 2,
                    seedY + 20,
                    PANEL_W - 60,
                    150
                ).setDepth(DEPTH),
                scene.add
                    .text(left, seedY - 22, "Seed", ink(28))
                    .setOrigin(0, 0.5)
                    .setDepth(DEPTH + 1),
                new Slice(scene, "ui-pill-parchment", W / 2 + 70, seedY - 22, 280, 56)
                    .setTint(0xf2dcae)
                    .setDepth(DEPTH + 1),
                scene.add
                    .text(
                        W / 2,
                        seedY + 34,
                        `Blank: ${SEED_PLACEHOLDER.replace("Seed: ", "")}`,
                        body(18)
                    )
                    .setOrigin(0.5)
                    .setDepth(DEPTH + 1)
            )
            this.seedDom = scene.add.dom(W / 2 + 70, seedY - 22, seedField)
            this.error = scene.add
                .text(W / 2, seedY + 66, "", body(17, { color: "#c0281e", align: "center" }))
                .setOrigin(0.5)
                .setDepth(DEPTH + 1)
            this.parts.push(this.error)
        }

        this.close()
    }

    open(error = ""): void {
        this.error?.setText(error)
        this.show(true)
    }

    close(): void {
        this.error?.setText("")
        this.show(false)
    }

    private show(visible: boolean): void {
        this.shade.setVisible(visible)
        this.shade.input!.enabled = visible
        for (const part of this.parts) part.setVisible(visible)
        for (const b of this.buttons) b.setVisible(visible)
        this.seedDom?.setVisible(visible)
    }
}
