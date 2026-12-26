// The Profile page, a hub tab in the shared hub page frame: on the board, a header card (avatar, name, runs played and
// almanac progress), and three sections: Stats (a card per mode), Run history (recent runs) and
// Almanac (what has been seen, unseen entries as dark silhouettes). Everything but each mode's
// best score (from the save) is hard-coded in placeholders.ts until runs are recorded.
// See specs/ui.md.
import { Scene, TintModes } from "phaser"
import type { GameObjects } from "phaser"
import type { GameMode } from "../../sim/types"
import { UPGRADES } from "../../sim/upgrades"
import { PLAYABLE_MODES, modeName } from "../format"
import {
    ALMANAC,
    LEADERBOARD_NOTE,
    MODE_STATS,
    PLAYER,
    PROFILE_SECTIONS,
    RUN_HISTORY,
    HISTORY_FILTERS,
    filterRuns,
    formatCount,
    profileSummary,
    runDetailText
} from "../placeholders"
import { Slice, addIcon, cropIcon, upgradeIcon } from "../art"
import { getSave } from "../saves"
import { online, onlineName } from "../online"
import { AccountView } from "../views/AccountView"
import { body, ink } from "../theme"
import { Button } from "../views/Button"
import { BoardTabs } from "../views/BoardTabs"
import { CONTENT, addPageFrame, addToast } from "../views/HubTabBar"
import { ScrollList } from "../views/ScrollList"

type Section = (typeof PROFILE_SECTIONS)[number]

const LEFT = CONTENT.left
const RIGHT = CONTENT.right
const CX = CONTENT.cx
const CW = CONTENT.width
const HEADER_TOP = CONTENT.top
const HEADER_H = 132
const TABS_Y = HEADER_TOP + HEADER_H + 46
const CONTENT_TOP = TABS_Y + 48
const NAME_SOON_TEXT = "Name editing coming soon"

const MODE_ICONS: Record<GameMode, string> = {
    survival: "mode-icon-survival",
    timed: "mode-icon-timed",
    puzzle: "mode-icon-puzzle"
}

type MenuData = { mode?: unknown }

export class Profile extends Scene {
    private menuData: MenuData
    private sections: Record<Section, GameObjects.Container>
    private tabs: BoardTabs<Section>
    private filters: Button[] = [] // the Run history tab's mode filter
    private history: ScrollList // the Run history tab's rows
    private filter: (typeof HISTORY_FILTERS)[number] = "All"

    constructor() {
        super("Profile")
    }

    // Keeps what the hub handed over (its selected mode) to hand back when leaving.
    init(data: MenuData) {
        this.menuData = data ?? {}
    }

    create() {
        addPageFrame(this, "profile", () => this.menuData)
        const showToast = addToast(this)
        this.addHeader(() => {
            if (online === null) showToast(NAME_SOON_TEXT)
            else new AccountView(this, online, () => this.scene.restart(this.menuData))
        })

        this.tabs = new BoardTabs(this, PROFILE_SECTIONS, CX, TABS_Y, CW, (s) => this.show(s), 22)
        this.sections = {
            Stats: this.addStats(),
            "Run history": this.addHistory(),
            Almanac: this.addAlmanac()
        }
        this.show("Stats")
    }

    private show(section: Section): void {
        for (const [name, container] of Object.entries(this.sections)) {
            container.setVisible(name === section)
        }
        for (const b of this.filters) b.setVisible(section === "Run history")
        this.history.setVisible(section === "Run history")
        this.tabs.select(section)
    }

    // The avatar in its wooden ring, the name (tap to edit, later) and two summary lines.
    private addHeader(onTapName: () => void): void {
        const cy = HEADER_TOP + HEADER_H / 2
        new Slice(this, "ui-card-parchment", CX, cy, CW, HEADER_H)
        addIcon(this, PLAYER.avatar, LEFT + 82, cy, 104)
        addIcon(this, "ui-avatar-frame", LEFT + 82, cy, 118)
        const x = LEFT + 162
        const name = this.add
            .text(x, cy - 40, onlineName() ?? PLAYER.name, ink(36))
            .setOrigin(0, 0.5)
        this.add
            .text(
                x + name.width + 12,
                cy - 38,
                online === null ? "(tap to edit)" : "(account)",
                body(17, { color: "#9a8268" })
            )
            .setOrigin(0, 0.5)
        profileSummary(PLAYER).forEach((line, i) => {
            this.add.text(x, cy + 10 + i * 30, line, body(21)).setOrigin(0, 0.5)
        })
        this.add
            .zone(CX, cy, CW, HEADER_H)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", onTapName)
    }

    // A card per playable mode: its icon and name, then six stats in two columns.
    private addStats(): GameObjects.Container {
        const container = this.add.container(0, 0)
        const cardH = 284
        const highScores = getSave(this).highScores
        PLAYABLE_MODES.forEach((mode, i) => {
            const stats = MODE_STATS[mode]
            if (stats === undefined) return
            const top = CONTENT_TOP + i * (cardH + 16)
            const best = highScores[mode]
            const cells: [string, string, string][] = [
                [
                    "stat-icon-score",
                    "Best score",
                    best === undefined ? "None yet" : formatCount(best)
                ],
                ["stat-icon-runs", "Runs played", formatCount(stats.runsPlayed)],
                [
                    "stat-icon-orders",
                    "Orders filled / failed",
                    `${formatCount(stats.ordersFilled)} / ${formatCount(stats.ordersFailed)}`
                ],
                [
                    mode === "timed" ? "stat-icon-combo" : "stat-icon-time",
                    stats.longest.label,
                    stats.longest.value
                ],
                [
                    cropIcon(stats.favoriteCrop),
                    "Most-used crop",
                    stats.favoriteCrop.charAt(0).toUpperCase() + stats.favoriteCrop.slice(1)
                ],
                [
                    upgradeIcon(stats.favoriteUpgrade),
                    "Favorite upgrade",
                    UPGRADES.upgrades[stats.favoriteUpgrade]?.name ?? stats.favoriteUpgrade
                ]
            ]
            const parts: GameObjects.GameObject[] = [
                new Slice(this, "ui-card-parchment", CX, top + cardH / 2, CW, cardH),
                addIcon(this, MODE_ICONS[mode], LEFT + 50, top + 40, 56),
                this.add.text(LEFT + 90, top + 40, modeName(mode), ink(30)).setOrigin(0, 0.5),
                this.add.rectangle(CX, top + 76, CW - 40, 3, 0x8b5a2b).setAlpha(0.25)
            ]
            const colW = (CW - 40) / 2
            cells.forEach(([icon, label, value], j) => {
                const x = LEFT + 20 + (j % 2) * colW
                const y = top + 116 + Math.floor(j / 2) * 64
                parts.push(
                    addIcon(this, icon, x + 26, y, 48),
                    this.add.text(x + 60, y - 14, label, body(16)).setOrigin(0, 0.5),
                    this.add.text(x + 60, y + 13, value, ink(22)).setOrigin(0, 0.5)
                )
            })
            container.add(parts)
        })
        container.add(
            this.add
                .text(CX, CONTENT_TOP + 2 * (cardH + 16) + 6, LEADERBOARD_NOTE, body(17))
                .setOrigin(0.5, 0)
        )
        return container
    }

    // Past runs, newest first, under a mode filter (All, Survival, Timed), in a list that
    // scrolls. Each row: the mode's icon, the score, the run's length and orders filled, when,
    // and a New best tag.
    private addHistory(): GameObjects.Container {
        const container = this.add.container(0, 0)
        const filterY = CONTENT_TOP + 26
        const filterW = 180
        this.filter = "All"
        this.filters = HISTORY_FILTERS.map(
            (f, i) =>
                new Button(
                    this,
                    CX + (i - 1) * (filterW + 12),
                    filterY,
                    filterW,
                    50,
                    f,
                    () => {
                        this.filter = f
                        this.history.scrollTo(0)
                        this.fillHistory()
                    },
                    { style: "neutral", fontSize: 20 }
                )
        )
        const top = CONTENT_TOP + 64
        this.history = new ScrollList(this, {
            left: LEFT,
            top,
            width: CW,
            height: CONTENT.bottom - top
        })
        this.fillHistory()
        return container
    }

    private fillHistory(): void {
        const rows = this.history.clear()
        this.filters.forEach((b, i) => b.setSelected(HISTORY_FILTERS[i] === this.filter))
        const rowH = 80
        const gap = 8
        const w = CW - 14 // room for the scroll bar
        const right = LEFT + w
        const runs = filterRuns(RUN_HISTORY, this.filter)
        runs.forEach((run, i) => {
            const cy = rowH / 2 + i * (rowH + gap)
            rows.add(
                new Slice(this, "ui-card-parchment", LEFT + w / 2, cy, w, rowH),
                addIcon(this, MODE_ICONS[run.mode], LEFT + 44, cy, 54),
                addIcon(this, "stat-icon-score", LEFT + 100, cy - 14, 28),
                this.add
                    .text(LEFT + 122, cy - 14, formatCount(run.score), ink(24))
                    .setOrigin(0, 0.5),
                this.add.text(LEFT + 88, cy + 17, runDetailText(run), body(17)).setOrigin(0, 0.5),
                this.add.text(right - 22, cy + 17, run.when, body(16)).setOrigin(1, 0.5)
            )
            if (run.newBest) {
                rows.add(
                    new Slice(this, "ui-button-yellow", right - 82, cy - 15, 132, 34),
                    this.add.text(right - 82, cy - 15, "New best", ink(16)).setOrigin(0.5)
                )
            }
        })
        rows.setContentHeight(runs.length * (rowH + gap) - gap)
    }

    // One card per almanac group: its title and count, then every entry, unseen ones as dark
    // silhouettes.
    private addAlmanac(): GameObjects.Container {
        const container = this.add.container(0, 0)
        const cardH = 172
        const icon = 66
        ALMANAC.forEach((group, i) => {
            const top = CONTENT_TOP + i * (cardH + 12)
            const total = group.seen.length + group.unseen.length
            const parts: GameObjects.GameObject[] = [
                new Slice(this, "ui-card-parchment", CX, top + cardH / 2, CW, cardH),
                this.add.text(LEFT + 24, top + 34, group.title, ink(26)).setOrigin(0, 0.5),
                this.add
                    .text(RIGHT - 24, top + 34, `${group.seen.length} / ${total}`, ink(22))
                    .setOrigin(1, 0.5)
            ]
            const step = (CW - 48) / Math.max(total, 7)
            ;[...group.seen, ...group.unseen].forEach((key, j) => {
                const image = addIcon(this, key, LEFT + 24 + step * j + step / 2, top + 110, icon)
                if (j >= group.seen.length) {
                    image.setTint(0x4b260e).setTintMode(TintModes.FILL).setAlpha(0.35)
                }
                parts.push(image)
            })
            container.add(parts)
        })
        return container
    }
}
