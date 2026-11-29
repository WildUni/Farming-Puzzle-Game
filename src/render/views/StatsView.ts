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
import { PLAY } from "./layout"

const Y = PLAY.hudY
const HEART = 34
const MAX_HEART_ICONS = 6
const FILLED_X = 186 // the orders-completed chip's icon
const SCORE_X = 344 // centre of the Score pill
const COINS_X = 528 // centre of the Coins pill
const COMBO_X = 646 // centre of the Timed combo chip, on the ticker row
const COMBO_W = 132
const URGENT_COLOR = "#ff5a4a"

export class StatsView {
    private scene: Scene
    private crops: CropTable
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
        new Slice(
            scene,
            "ui-frame-wood",
            PLAY.width / 2,
            PLAY.hudH / 2 - 8,
            PLAY.width + 24,
            PLAY.hudH + 16
        )

        this.heartCount = scene.add.text(0, Y, "", light(26)).setOrigin(0, 0.5)
        this.timeIcon = addIcon(scene, "ui-icon-time", 36, Y, 42)
        this.time = scene.add.text(62, Y, "", light(30)).setOrigin(0, 0.5)

        addIcon(scene, "ui-icon-check", FILLED_X, Y, 34)
        this.filled = scene.add.text(FILLED_X + 22, Y, "", light(28)).setOrigin(0, 0.5)

        new Slice(scene, "ui-pill-parchment", SCORE_X, Y, 180, 52)
        addIcon(scene, "stat-icon-score", SCORE_X - 66, Y, 38)
        this.score = scene.add.text(SCORE_X + 14, Y, "", ink(27)).setOrigin(0.5)

        new Slice(scene, "ui-button-yellow", COINS_X, Y, 150, 52)
        addIcon(scene, "ui-icon-coin", COINS_X - 50, Y, 36)
        this.coins = scene.add.text(COINS_X + 14, Y, "", ink(27)).setOrigin(0.5)

        this.comboChip = new Slice(
            scene,
            "ui-pill-parchment",
            COMBO_X,
            PLAY.tickerY,
            COMBO_W,
            PLAY.tickerH
        ).setDepth(41)
        this.comboIcon = addIcon(scene, "stat-icon-combo", COMBO_X - 46, PLAY.tickerY, 28).setDepth(
            42
        )
        this.combo = scene.add
            .text(COMBO_X + 12, PLAY.tickerY, "", ink(18))
            .setOrigin(0.5)
            .setDepth(42)
    }

    // Y coordinate just below the header.
    get bottom(): number {
        return PLAY.hudH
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
        const icons = lives === null ? 0 : max > MAX_HEART_ICONS ? 1 : max
        // Squeeze the hearts so they stay clear of the orders-completed chip.
        const pitch = Math.min(HEART + 2, (FILLED_X - 40 - HEART / 2) / Math.max(1, icons))
        while (this.hearts.length < icons) {
            this.hearts.push(addIcon(this.scene, "ui-icon-heart", 0, Y, HEART))
        }
        this.hearts.forEach((h, i) => {
            h.setVisible(i < icons)
            if (lives !== null && i < icons) {
                fitIcon(
                    h,
                    icons === 1 || i < lives ? "ui-icon-heart" : "ui-icon-heart-empty",
                    pitch < HEART ? pitch : HEART
                ).setX(30 + i * pitch)
            }
        })
        this.heartCount.setVisible(lives !== null && icons === 1)
        if (lives !== null && icons === 1) this.heartCount.setText(`x${lives}`).setX(54)
    }
}

// Whether the header shows a combo chip on the ticker row (Timed).
function hasComboChip(state: GameState): boolean {
    return state.mode === "timed"
}

export { COMBO_X, COMBO_W, hasComboChip }
