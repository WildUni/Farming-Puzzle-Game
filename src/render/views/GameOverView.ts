// End-of-run panel: a shade over the board, and a wooden panel with the title, a parchment card
// with the summary for the mode and the high-score line, and Restart / Menu buttons. The shade
// swallows clicks so the finished board can't be used.
import { GameObjects, Scene } from "phaser"
import type { GameState } from "../../sim/types"
import { gameOverText, gameOverTitle } from "../format"
import { COLORS, body, light } from "../theme"
import { Slice, addIcon } from "../art"
import { Button } from "./Button"
import { H, W } from "../wide"

const PANEL_W = 540
const PANEL_H = 760 // room for the score breakdown, the run's stats and the best line (up to 9)
const CARD_W = 460
const CARD_H = 470
const BUTTON_W = 200
const BUTTON_H = 80
const BUTTON_GAP = 24
const DEPTH = 300 // above the pause shade

export class GameOverView {
    private shade: GameObjects.Rectangle
    private parts: { setVisible(v: boolean): unknown }[]
    private buttons: Button[]
    private title: GameObjects.Text
    private summary: GameObjects.Text

    constructor(scene: Scene, onRestart: () => void, onMenu: () => void) {
        const [width, height] = [W, H]
        const cx = width / 2
        const cy = height / 2

        this.shade = scene.add
            .rectangle(0, 0, width, height, COLORS.shade, 0.55)
            .setOrigin(0)
            .setDepth(DEPTH)
            .setInteractive()

        const top = cy - PANEL_H / 2
        this.title = scene.add
            .text(cx, top + 70, "", light(50, "#4a2a10"))
            .setOrigin(0.5)
            .setDepth(DEPTH + 2)
        this.summary = scene.add
            .text(cx, top + 150 + CARD_H / 2, "", body(24, { align: "center", lineSpacing: 8 }))
            .setOrigin(0.5)
            .setDepth(DEPTH + 2)
        this.parts = [
            new Slice(scene, "ui-frame-wood", cx, cy, PANEL_W, PANEL_H).setDepth(DEPTH + 1),
            new Slice(
                scene,
                "ui-card-parchment",
                cx,
                top + 150 + CARD_H / 2,
                CARD_W,
                CARD_H
            ).setDepth(DEPTH + 1),
            addIcon(scene, "ui-icon-trophy", cx - 200, top + 70, 56).setDepth(DEPTH + 2),
            addIcon(scene, "ui-icon-trophy", cx + 200, top + 70, 56).setDepth(DEPTH + 2),
            this.title,
            this.summary
        ]

        const buttonY = cy + PANEL_H / 2 - 40 - BUTTON_H / 2
        const offset = (BUTTON_W + BUTTON_GAP) / 2
        this.buttons = [
            new Button(scene, cx - offset, buttonY, BUTTON_W, BUTTON_H, "Restart", onRestart, {
                style: "green",
                fontSize: 30,
                depth: DEPTH + 2
            }),
            new Button(scene, cx + offset, buttonY, BUTTON_W, BUTTON_H, "Menu", onMenu, {
                style: "yellow",
                fontSize: 30,
                depth: DEPTH + 2
            })
        ]

        this.update(null)
    }

    // Shows the panel for an ended run, with `bestLine` (bestScoreText) under the summary;
    // hides it otherwise.
    update(state: GameState | null, bestLine = ""): void {
        const visible = state !== null && state.status === "ended"
        for (const part of this.parts) part.setVisible(visible)
        for (const b of this.buttons) b.setVisible(visible)
        this.shade.setVisible(visible)
        this.shade.input!.enabled = visible
        if (!visible) return
        this.title.setText(gameOverTitle(state))
        this.summary.setText(
            bestLine === ""
                ? gameOverText(state)
                : `${gameOverText(state)}
${bestLine}`
        )
    }
}
