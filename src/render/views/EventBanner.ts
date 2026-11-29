// Newspaper strip above the plots announcing the next event and counting down its warning, then
// its time left, with the event's icon. Green-tinted for good events, red-tinted for bad ones.
// Before the warning of an event with news, it is the news ticker instead: the headline on plain
// newsprint with a rolled-up paper. It keeps clear of the order tickets. Never takes clicks.
import { GameObjects, Scene } from "phaser"
import type { GameState } from "../../sim/types"
import { eventBannerText, eventIsGood, newsText, rushBannerText } from "../format"
import { ink } from "../theme"
import { Slice, addIcon, eventIcon, fitIcon } from "../art"
import { PLAY } from "./layout"

const HEIGHT = 54
const ICON = 40
const GOOD_TINT = 0xcdf2b4
const BAD_TINT = 0xffc6b8

// A strip of newsprint with an icon and a line of text, centred at (x, y).
class NewsStrip {
    readonly paper: Slice
    readonly icon: GameObjects.Image
    readonly label: GameObjects.Text

    constructor(scene: Scene, y: number, depth: number) {
        const x = PLAY.width / 2
        this.paper = new Slice(scene, "ui-news-banner", x, y, PLAY.bannerW, HEIGHT).setDepth(depth)
        this.icon = addIcon(scene, "ui-icon-news", 0, y, ICON).setDepth(depth + 1)
        this.label = scene.add
            .text(x, y, "", ink(21))
            .setOrigin(0.5)
            .setDepth(depth + 1)
    }

    show(visible: boolean): void {
        for (const part of [this.paper, this.icon, this.label]) part.setVisible(visible)
    }

    set(text: string, icon: string, tint: number | null, y: number): void {
        this.label.setText(text)
        const w = Math.min(PLAY.width - 24, Math.max(PLAY.bannerW, this.label.width + ICON + 80))
        this.paper.resize(w, HEIGHT).setY(y)
        if (tint === null) this.paper.clearTint()
        else this.paper.setTint(tint)
        const total = ICON + 10 + this.label.width
        const left = PLAY.width / 2 - total / 2
        fitIcon(this.icon, icon, ICON).setPosition(left + ICON / 2, y)
        this.label.setPosition(left + ICON + 10 + this.label.width / 2, y)
    }
}

// Where a banner goes: its usual spot, or lower when the order tickets reach past it. While
// both show, the rush banner (`upper`) sits above the event banner.
function bannerY(ordersBottom: number, both: boolean, upper: boolean): number {
    const clear = ordersBottom + 8 + HEIGHT / 2
    if (!both) return Math.max(PLAY.bannerY, clear)
    const top = Math.max(PLAY.bannerStackedY, clear)
    return upper ? top : top + HEIGHT + 6
}

class EventBanner {
    private strip: NewsStrip

    constructor(scene: Scene) {
        this.strip = new NewsStrip(scene, PLAY.bannerY, 40)
    }

    // `ordersBottom` is the bottom of the lowest order ticket.
    update(state: GameState, ordersBottom: number = PLAY.ordersTop): void {
        const news = state.allowEvents ? newsText(state) : null
        const text = state.allowEvents ? (news ?? eventBannerText(state)) : null
        this.strip.show(text !== null)
        if (text === null || state.event === null) return
        const tint = news !== null ? null : eventIsGood(state) ? GOOD_TINT : BAD_TINT
        const icon = news !== null ? "ui-icon-news" : eventIcon(state.event.id)
        this.strip.set(
            text,
            icon,
            tint,
            bannerY(ordersBottom, rushBannerText(state) !== null, false)
        )
    }
}

export { EventBanner, NewsStrip, bannerY }
