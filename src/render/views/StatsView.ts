// The header: one wooden row across the top of the play screen, drawn from statRows (UI plan,
// section 6). Left to right: lives as hearts (Survival) or the time left (Timed), orders
// completed, the score and the coins; the pause button sits at its right end (PauseView). In
// Timed the combo sits on a chip at the right end of the news ticker row, under the header.
import { GameObjects, Scene } from "phaser"
import type { GameState, CropTable } from "../../sim/types"
import { maxLivesFor } from "../../sim/difficulty"
import { statRows } from "../format"
import { lowTimePulse } from "../cues"
import { ART, ink, light } from "../theme"
import { Slice, addIcon, fitIcon } from "../art"
import { playLayout } from "./layout"

const HEART = 34
const MAX_HEART_ICONS = 6
const COMBO_W = 132 // the Timed combo chip, at the right end of the ticker row
const URGENT_COLOR = "#ff5a4a"

export class StatsView {
    private scene: Scene
    private crops: CropTable
    private at = playLayout()
    private hearts: GameObjects.Image[] = []
    private heartCount: GameObjects.Text
    private timeIcon: GameObjects.Image
    private time: GameObjects.Text
    private filled: GameObjects.Text
    private score: GameObjects.Text
    private coins: GameObjects.Text
    private comboChip: Slice
    private comboIcon: GameObjects.Image
    private combo: GameObjects.Text

    constructor(scene: Scene, crops: CropTable) {
        this.scene = scene
        this.crops = crops
        const { left, right, hudH, hudY: Y, hud, tickerY, tickerH } = this.at
        const comboX = right - COMBO_W / 2 - 8
        new Slice(
            scene,
            "ui-frame-wood",
            (left + right) / 2,
            hudH / 2 - 8,
            right - left + 24,
            hudH + 16
        )

        this.heartCount = scene.add.text(0, Y, "", light(26)).setOrigin(0, 0.5)
        this.timeIcon = addIcon(scene, "ui-icon-time", hud.lives + 6, Y, 42)
        this.time = scene.add.text(hud.lives + 32, Y, "", light(30)).setOrigin(0, 0.5)

        addIcon(scene, "ui-icon-check", hud.filled, Y, 34)
        this.filled = scene.add.text(hud.filled + 22, Y, "", light(28)).setOrigin(0, 0.5)

        new Slice(scene, "ui-pill-parchment", hud.score, Y, hud.scoreW, 52)
        addIcon(scene, "stat-icon-score", hud.score - hud.scoreW / 2 + 24, Y, 38)
        this.score = scene.add.text(hud.score + 14, Y, "", ink(27)).setOrigin(0.5)

        new Slice(scene, "ui-button-yellow", hud.coins, Y, hud.coinsW, 52)
        addIcon(scene, "ui-icon-coin", hud.coins - hud.coinsW / 2 + 25, Y, 36)
        this.coins = scene.add.text(hud.coins + 14, Y, "", ink(27)).setOrigin(0.5)

        this.comboChip = new Slice(
            scene,
            "ui-pill-parchment",
            comboX,
            tickerY,
            COMBO_W,
            tickerH
        ).setDepth(41)
        this.comboIcon = addIcon(scene, "stat-icon-combo", comboX - 46, tickerY, 28).setDepth(42)
        this.combo = scene.add
            .text(comboX + 12, tickerY, "", ink(18))
            .setOrigin(0.5)
            .setDepth(42)
    }

    // Y coordinate just below the header.
    get bottom(): number {
        return this.at.hudH
    }

    // Centre of the Score value, where a floating score with no order card starts.
    get scorePoint(): { x: number; y: number } {
        return { x: this.score.x, y: this.score.y + 20 }
    }

    update(state: GameState): void {
        const rows = new Map(statRows(state, this.crops))
        this.score.setText(rows.get("Score") ?? "")
        this.coins.setText(rows.get("Coins") ?? String(state.coins))
        this.filled.setText(rows.get("Filled") ?? String(state.ordersCompleted))

        const survival = state.mode === "survival"
        this.drawHearts(survival ? state.lives : null, survival ? maxLivesFor(state) : 0)
        const timeLeft = rows.get("Time left")
        this.timeIcon.setVisible(timeLeft !== undefined)
        this.time.setVisible(timeLeft !== undefined)
        if (timeLeft !== undefined) {
            this.time.setText(timeLeft)
            // Low time in Timed: the time turns red and swells as each second starts.
            const pulse = lowTimePulse(state)
            this.time.setColor(pulse === null ? ART.cream : URGENT_COLOR)
            this.time.setScale(pulse === null ? 1 : 1 + 0.35 * pulse * pulse)
        }

        // Timed's combo: the multiplier and the time left on the streak (comboText).
        const combo = rows.get("Combo")
        for (const part of [this.comboChip, this.comboIcon, this.combo]) {
            part.setVisible(combo !== undefined)
        }
        if (combo !== undefined) this.combo.setText(combo)
    }

    // Full and empty hearts up to the cap; past MAX_HEART_ICONS, one heart and a count.
    private drawHearts(lives: number | null, max: number): void {
        const { left, hud, hudY } = this.at
        const icons = lives === null ? 0 : max > MAX_HEART_ICONS ? 1 : max
        // Squeeze the hearts so they stay clear of the orders-completed chip.
        const pitch = Math.min(HEART + 2, (hud.filled - left - 40 - HEART / 2) / Math.max(1, icons))
        while (this.hearts.length < icons) {
            this.hearts.push(addIcon(this.scene, "ui-icon-heart", 0, hudY, HEART))
        }
        this.hearts.forEach((h, i) => {
            h.setVisible(i < icons)
            if (lives !== null && i < icons) {
                fitIcon(
                    h,
                    icons === 1 || i < lives ? "ui-icon-heart" : "ui-icon-heart-empty",
                    pitch < HEART ? pitch : HEART
                ).setX(hud.lives + i * pitch)
            }
        })
        this.heartCount.setVisible(lives !== null && icons === 1)
        if (lives !== null && icons === 1) this.heartCount.setText(`x${lives}`).setX(hud.lives + 24)
    }
}

// Whether the header shows a combo chip on the ticker row (Timed).
function hasComboChip(state: GameState): boolean {
    return state.mode === "timed"
}

export { COMBO_W, hasComboChip }
