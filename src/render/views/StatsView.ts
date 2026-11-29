// The HUD: a wooden bar across the top of the play screen, drawn from statRows. The first row
// holds lives (Survival) or the time left (Timed), the score and the coins; the pause button
// sits at its right end (PauseView). The second row is a line of small icon chips: the time
// (Survival), level or combo, orders filled and failed, and each crop held.
import { GameObjects, Scene } from "phaser"
import type { GameState, CropTable } from "../../sim/types"
import { maxLivesFor } from "../../sim/difficulty"
import { statRows } from "../format"
import { lowTimePulse } from "../cues"
import { ART, ink, light } from "../theme"
import { Slice, addIcon, cropIcon, fitIcon } from "../art"
import { PLAY } from "./layout"

const ROW1_Y = 40
const ROW2_Y = 94
const HEART = 36
const MAX_HEART_ICONS = 6
const CHIP_ICON = 28
const URGENT_COLOR = "#ff5a4a"

// Row labels from statRows drawn somewhere other than the chip line.
const TOP_ROW = new Set(["Mode", "Score", "Coins", "Lives", "Time left"])

const CHIP_ICONS: Record<string, string> = {
    Time: "ui-icon-time",
    Level: "stat-icon-upgrade",
    Combo: "stat-icon-combo",
    Filled: "ui-icon-check",
    Failed: "ui-icon-close"
}

type Chip = { label: string; icon: GameObjects.Image; value: GameObjects.Text }

export class StatsView {
    private scene: Scene
    private crops: CropTable
    private hearts: GameObjects.Image[] = []
    private heartCount: GameObjects.Text
    private timeIcon: GameObjects.Image
    private time: GameObjects.Text
    private score: GameObjects.Text
    private coins: GameObjects.Text
    private chips: Chip[] = []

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

        this.heartCount = scene.add.text(0, ROW1_Y, "", light(26)).setOrigin(0, 0.5)
        this.timeIcon = addIcon(scene, "ui-icon-time", 40, ROW1_Y, 44)
        this.time = scene.add.text(68, ROW1_Y, "", light(32)).setOrigin(0, 0.5)

        new Slice(scene, "ui-pill-parchment", 340, ROW1_Y, 200, 54)
        addIcon(scene, "stat-icon-score", 268, ROW1_Y, 40)
        this.score = scene.add.text(356, ROW1_Y, "", ink(28)).setOrigin(0.5)

        new Slice(scene, "ui-button-yellow", 532, ROW1_Y, 160, 54)
        addIcon(scene, "ui-icon-coin", 478, ROW1_Y, 38)
        this.coins = scene.add.text(546, ROW1_Y, "", ink(28)).setOrigin(0.5)
    }

    // Y coordinate just below the HUD.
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

        const chipRows = [...rows].filter(([label]) => !TOP_ROW.has(label))
        if (this.chips.map((c) => c.label).join() !== chipRows.map(([l]) => l).join()) {
            this.buildChips(chipRows.map(([label]) => label))
        }
        chipRows.forEach(([, value], i) => this.chips[i].value.setText(value))
        this.layoutChips()
    }

    // Full and empty hearts up to the cap; past MAX_HEART_ICONS, one heart and a count.
    private drawHearts(lives: number | null, max: number): void {
        const icons = lives === null ? 0 : max > MAX_HEART_ICONS ? 1 : max
        while (this.hearts.length < icons) {
            const i = this.hearts.length
            this.hearts.push(
                addIcon(this.scene, "ui-icon-heart", 34 + i * (HEART + 2), ROW1_Y, HEART)
            )
        }
        this.hearts.forEach((h, i) => {
            h.setVisible(i < icons)
            if (lives !== null && i < icons) {
                fitIcon(
                    h,
                    icons === 1 || i < lives ? "ui-icon-heart" : "ui-icon-heart-empty",
                    HEART
                )
            }
        })
        this.heartCount.setVisible(lives !== null && icons === 1)
        if (lives !== null && icons === 1) this.heartCount.setText(`x${lives}`).setX(58)
    }

    private buildChips(labels: string[]): void {
        for (const c of this.chips) {
            c.icon.destroy()
            c.value.destroy()
        }
        this.chips = labels.map((label) => ({
            label,
            icon: addIcon(this.scene, CHIP_ICONS[label] ?? cropIcon(label), 0, ROW2_Y, CHIP_ICON),
            value: this.scene.add.text(0, ROW2_Y, "", light(20)).setOrigin(0, 0.5)
        }))
    }

    // Spreads the chips evenly across the bar.
    private layoutChips(): void {
        const widths = this.chips.map((c) => CHIP_ICON + 6 + c.value.width)
        const total = widths.reduce((a, b) => a + b, 0)
        const gap = Math.min(40, (PLAY.width - 48 - total) / Math.max(1, this.chips.length - 1))
        let x = (PLAY.width - (total + gap * (this.chips.length - 1))) / 2
        this.chips.forEach((c, i) => {
            c.icon.setX(x + CHIP_ICON / 2)
            c.value.setX(x + CHIP_ICON + 6)
            x += widths[i] + gap
        })
    }
}
