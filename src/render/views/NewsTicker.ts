// The news ticker: a newspaper strip under the header (UI plan, section 6) that never stops play
// and never takes clicks. It always shows; with nothing to report it reads TICKER_IDLE_TEXT.
// - An event with news, before its warning: the headline on plain newsprint with a rolled-up
//   paper (newsText).
// - An event's warning, then its time left (eventBannerText), with the event's icon: green-tinted
//   for good events, red-tinted for bad ones.
// - Timed rush waves (rushBannerText) on orange-tinted newsprint. With an event at the same time
//   the two lines share the strip, the rush first.
// In Timed the strip stops short of the combo chip at the row's right end (StatsView).
import { GameObjects, Scene } from "phaser"
import type { GameState } from "../../sim/types"
import { TICKER_IDLE_TEXT, eventBannerText, eventIsGood, newsText, rushBannerText } from "../format"
import { ink } from "../theme"
import { Slice, addIcon, eventIcon, fitIcon } from "../art"
import { playLayout } from "./layout"
import { COMBO_W, hasComboChip } from "./StatsView"

const SIDE = 12
const ICON = 32
const GOOD_TINT = 0xcdf2b4
const BAD_TINT = 0xffc6b8
const RUSH_TINT = 0xffc078
const DEPTH = 40

export class NewsTicker {
    private paper: Slice
    private icon: GameObjects.Image
    private label: GameObjects.Text
    private at = playLayout()

    constructor(scene: Scene) {
        const { left, right, tickerY: y, tickerH } = this.at
        this.paper = new Slice(
            scene,
            "ui-news-banner",
            (left + right) / 2,
            y,
            right - left - 2 * SIDE,
            tickerH
        ).setDepth(DEPTH)
        this.icon = addIcon(scene, "ui-icon-news", 0, y, ICON).setDepth(DEPTH + 1)
        this.label = scene.add
            .text(0, y, "", ink(19))
            .setOrigin(0, 0.5)
            .setDepth(DEPTH + 1)
    }

    update(state: GameState): void {
        const news = state.allowEvents ? newsText(state) : null
        const eventLine = state.allowEvents ? (news ?? eventBannerText(state)) : null
        const rush = rushBannerText(state)
        const lines = [rush, eventLine].filter((l): l is string => l !== null)

        let icon = "ui-icon-news"
        let tint: number | null = null
        if (rush !== null) {
            icon = "event-emergency-order"
            tint = RUSH_TINT
        } else if (eventLine !== null && news === null && state.event !== null) {
            icon = eventIcon(state.event.id)
            tint = eventIsGood(state) ? GOOD_TINT : BAD_TINT
        }

        const { tickerY, tickerH } = this.at
        const start = this.at.left + SIDE
        const end = this.at.right - SIDE - (hasComboChip(state) ? COMBO_W + 8 : 0)
        const w = end - start
        this.paper.resize(w, tickerH).setX(start + w / 2)
        if (tint === null) this.paper.clearTint()
        else this.paper.setTint(tint)

        this.label.setText(lines.length > 0 ? lines.join("   ·   ") : TICKER_IDLE_TEXT)
        this.label.setAlpha(lines.length > 0 ? 1 : 0.6)
        const total = ICON + 10 + this.label.width
        const left = Math.max(start + 14, start + w / 2 - total / 2)
        fitIcon(this.icon, icon, ICON).setPosition(left + ICON / 2, tickerY)
        this.label.setX(left + ICON + 10)
    }
}
