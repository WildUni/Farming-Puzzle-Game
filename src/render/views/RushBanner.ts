// Timed rush wave banner: counts down each wave's warning, then shows how many of its orders
// are still open, on orange-tinted newsprint. Sits where the event banner does, and moves up
// above it while both show. Never takes clicks.
import { Scene } from "phaser"
import type { GameState } from "../../sim/types"
import { eventBannerText, rushBannerText, newsText } from "../format"
import { NewsStrip, bannerY } from "./EventBanner"
import { PLAY } from "./layout"

const RUSH_TINT = 0xffc078

export class RushBanner {
    private strip: NewsStrip

    constructor(scene: Scene) {
        this.strip = new NewsStrip(scene, PLAY.bannerY, 42)
    }

    // `ordersBottom` is the bottom of the lowest order ticket.
    update(state: GameState, ordersBottom: number = PLAY.ordersTop): void {
        const text = rushBannerText(state)
        this.strip.show(text !== null)
        if (text === null) return
        const event =
            state.allowEvents && (eventBannerText(state) !== null || newsText(state) !== null)
        this.strip.set(text, "event-emergency-order", RUSH_TINT, bannerY(ordersBottom, event, true))
    }
}
