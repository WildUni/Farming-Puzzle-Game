// The Leaderboards page, a tab of the landscape menu: the mode, the board and the player's own
// place on the left board, the top 50 on the right one. Portrait has them in a pop-up on the hub,
// so a window that turns portrait goes there. See specs/ui.md.
import { Scene } from "phaser"
import type { GameMode } from "../../sim/types"
import { LEADERBOARD_SOON_TEXT } from "../format"
import { Slice } from "../art"
import { online } from "../online"
import { body, ink } from "../theme"
import { Button } from "../views/Button"
import { addPageFrame, contentArea } from "../views/HubTabBar"
import { LeaderboardView } from "../views/LeaderboardView"
import { ScrollList } from "../views/ScrollList"
import { isWide } from "../wide"

type MenuData = { mode?: GameMode }

export class Leaderboards extends Scene {
    private menuData: MenuData

    constructor() {
        super("Leaderboards")
    }

    // Keeps what the hub handed over (its selected mode) to hand back when leaving.
    init(data: MenuData) {
        this.menuData = data ?? {}
    }

    create() {
        if (!isWide()) {
            this.scene.start("MainMenu", this.menuData)
            return
        }
        addPageFrame(this, "leaderboards", () => this.menuData)
        const left = contentArea("leaderboards", "left")
        const right = contentArea("leaderboards", "right")
        if (online === null) {
            this.add.text(right.cx, 560, LEADERBOARD_SOON_TEXT, body(28)).setOrigin(0.5)
            return
        }
        const { cx, top, width } = left
        const label = (y: number, text: string) =>
            this.add.text(left.left + 20, y, text, ink(24)).setOrigin(0, 0.5)
        label(top + 150, "Mode")
        label(top + 320, "Kind of run")
        label(top + 560, "Your place")
        const mineY = top + 636
        new Slice(this, "ui-card-parchment", cx, mineY, width, 96)

        let open = true
        this.events.once("shutdown", () => (open = false))
        const host = {
            get isOpen() {
                return open
            },
            add: <T>(object: T) => object,
            addButton: (...args: ConstructorParameters<typeof Button>) => new Button(...args),
            addList: (area: ConstructorParameters<typeof ScrollList>[1]) =>
                new ScrollList(this, area)
        }
        new LeaderboardView(this, host, online, this.menuData.mode ?? "survival", {
            title: { x: cx, y: top + 56, size: 44 },
            modes: { cx, y: top + 216, step: width / 2, w: width / 2 - 14, h: 76, font: 28 },
            boards: { cx, y: top + 386, step: width / 2, w: width / 2 - 14, h: 76, font: 28 },
            note: { x: cx, y: top + 452, size: 21 },
            list: {
                left: right.left,
                top: right.top,
                width: right.width,
                height: right.bottom - right.top
            },
            rowH: 64,
            font: 28,
            mine: { left: left.left, width, y: mineY }
        })
    }
}
