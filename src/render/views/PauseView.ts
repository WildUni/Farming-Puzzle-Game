// The pause button at the right end of the HUD, plus the pause menu: a shade over the board and
// a wooden panel with Resume, Restart and Quit. The shade swallows clicks so nothing can be
// planted, harvested or delivered while paused.
import { GameObjects, Scene } from "phaser"
import { COLORS, light } from "../theme"
import { Slice } from "../art"
import { Button } from "./Button"
import { H, W } from "../wide"

type PauseHandlers = {
    onToggle: () => void // the corner button and Resume
    onRestart: () => void
    onQuit: () => void
}

const CORNER_X = 674
const CORNER_Y = 40
const DEPTH = 200 // above the board and the drawer
const PANEL_W = 440
const PANEL_H = 470
const MENU_W = 300
const MENU_H = 84
const MENU_GAP = 22

export class PauseView {
    private shade: GameObjects.Rectangle
    private panel: GameObjects.GameObject[]
    private menu: Button[]

    constructor(scene: Scene, handlers: PauseHandlers) {
        const { onToggle, onRestart, onQuit } = handlers
        const [width, height] = [W, H]

        this.shade = scene.add
            .rectangle(0, 0, width, height, COLORS.shade, 0.45)
            .setOrigin(0)
            .setDepth(DEPTH)
            .setInteractive()

        const cy = height / 2 - 20
        this.panel = [
            new Slice(scene, "ui-frame-wood", width / 2, cy, PANEL_W, PANEL_H).setDepth(DEPTH),
            scene.add
                .text(width / 2, cy - PANEL_H / 2 + 62, "Paused", light(56, "#4a2a10"))
                .setOrigin(0.5)
                .setDepth(DEPTH + 1)
        ]

        new Button(scene, CORNER_X, CORNER_Y, 66, 58, "", onToggle, {
            style: "neutral",
            icon: "ui-icon-pause",
            iconSize: 40,
            depth: DEPTH + 1
        })

        const items: [string, () => void, "green" | "yellow" | "neutral"][] = [
            ["Resume", onToggle, "green"],
            ["Restart", onRestart, "yellow"],
            ["Quit", onQuit, "neutral"]
        ]
        const top = cy - PANEL_H / 2 + 150
        this.menu = items.map(
            ([text, onClick, style], i) =>
                new Button(
                    scene,
                    width / 2,
                    top + i * (MENU_H + MENU_GAP),
                    MENU_W,
                    MENU_H,
                    text,
                    onClick,
                    { fontSize: 34, style, depth: DEPTH + 1 }
                )
        )

        this.update(false)
    }

    update(paused: boolean): void {
        this.shade.setVisible(paused)
        this.shade.input!.enabled = paused
        for (const part of this.panel) (part as GameObjects.Text).setVisible(paused)
        for (const button of this.menu) button.setVisible(paused)
    }
}
