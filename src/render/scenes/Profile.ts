// The Profile page, a hub tab in the shared hub page frame: on the board, a header card (avatar,
// name, runs played and almanac progress), and three sections: Stats (a card per mode), Run
// history (recent runs) and Almanac (what has been seen in runs, the rest as dark silhouettes).
// The stats and runs come from the server (Online.history), the almanac from the save. See
// specs/ui.md.
import { Scene, TintModes } from "phaser"
import type { GameObjects } from "phaser"
import type { GameMode } from "../../sim/types"
import { EVENTS } from "../../sim/events"
import { UPGRADES } from "../../sim/upgrades"
import { ALMANAC, ALMANAC_TOTAL, foundCount, upgradesFor } from "../../app/almanac"
import type { AlmanacEntry } from "../../app/almanac"
import type { RunHistory } from "../../app/online"
import {
    HISTORY_FILTERS,
    LOADING_RUNS_TEXT,
    NO_SERVER_HISTORY_TEXT,
    OFFLINE_TEXT,
    PLAYABLE_MODES,
    UNSEEN_NAME,
    UNSEEN_TEXT,
    almanacPage,
    filterRuns,
    formatClock,
    modeName,
    noRunsText,
    runDetailText,
    runWhenText
} from "../format"
import type { HistoryFilter } from "../format"
import {
    LEADERBOARD_NOTE,
    PLAYER,
    PROFILE_SECTIONS,
    formatCount,
    profileSummary
} from "../placeholders"
import { Slice, addIcon, cropIcon, eventIcon, powerUpIcon, upgradeIcon } from "../art"
import { getSave } from "../saves"
import { online, onlineName, watchOnline, watchScene } from "../online"
import { openAccount } from "../views/AccountView"
import { body, ink } from "../theme"
import { isWide } from "../wide"
import { Button } from "../views/Button"
import { BoardTabs } from "../views/BoardTabs"
import { addPageFrame, addToast, contentArea } from "../views/HubTabBar"
import { Popup } from "../views/Popup"
import { ScrollList } from "../views/ScrollList"
import { addSpinner } from "../views/Spinner"
import { slideIn } from "../views/slide"
import { addTutorial } from "../views/TutorialView"

type Section = (typeof PROFILE_SECTIONS)[number]

const HEADER_H = 132
const ALMANAC_CELL_H = 126
const NAME_SOON_TEXT = "Name editing coming soon"

// Where each part goes. In portrait the header, the tabs and the open tab are one under another.
// In landscape the header and the stats are on the left board, and the tabs for the rest on the
// right one.
function layout() {
    const main = contentArea("profile", "left") // the header and the stats
    const side = contentArea("profile", "right") // the tabs, the runs and the almanac
    const headerTop = main.top
    if (isWide()) {
        const tabsY = side.top + 34
        const stats = { top: main.top + HEADER_H + 16, cardH: 412, row: 100, icon: 64, font: 19 }
        return { main, side, headerTop, tabsY, top: tabsY + 52, stats, almanacCols: 6 }
    }
    const tabsY = headerTop + HEADER_H + 46
    const top = tabsY + 48
    const stats = { top, cardH: 284, row: 64, icon: 48, font: 16 }
    return { main, side, headerTop, tabsY, top, stats, almanacCols: 5 }
}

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
    private filter: HistoryFilter = "All"
    private summary: GameObjects.Text[] = [] // the header's lines under the name
    private message: GameObjects.Text // stands in for the runs when there are none to show
    private runs: RunHistory | null = null // null until loaded, or when it can't be
    private failed = false
    private loading: boolean // waiting for the server's stats and runs
    private spinner: GameObjects.Image // beside the header's runs
    private historySpinner: GameObjects.Image
    private playerName: GameObjects.Text
    private nameNote: GameObjects.Text
    private almanac: ScrollList
    private shownSeen: string | null // the almanac keys drawn
    private asked = 0 // counts loads, so a slow answer can't replace a newer one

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
            else openAccount(this, online, () => this.scene.restart(this.menuData))
        })

        // In landscape the stats are always up, so they have no tab.
        const shown = PROFILE_SECTIONS.filter((s) => s !== "Stats" || !isWide())
        const { side, tabsY } = layout()
        const { left, width, cx } = side
        this.tabs = new BoardTabs(this, shown, cx, tabsY, width, (s) => this.show(s), 22)
        this.runs = online?.knownHistory ?? null
        this.failed = false
        this.loading = online !== null
        this.shownSeen = null
        this.sections = {
            Stats: this.add.container(0, 0),
            "Run history": this.addHistory(),
            Almanac: this.add.container(0, 0)
        }
        const top = layout().top - 6
        this.almanac = new ScrollList(this, {
            left,
            top,
            width,
            height: side.bottom - top
        })
        this.show(shown[0])
        this.refresh()
        void this.loadRuns()
        // Also when a run that was waiting has been checked, or another player logs in.
        watchOnline(this, () => void this.loadRuns())

        addTutorial(
            this,
            "profile",
            { tabs: { left: left - 4, top: tabsY - 38, w: width + 8, h: 76 } },
            () => this.menuData
        )
    }

    private async loadRuns(): Promise<void> {
        if (online === null) return
        const asked = ++this.asked
        this.loading = true
        this.refresh()
        const shown = watchScene(this)
        const history = await online.history()
        if (!shown() || asked !== this.asked) return
        this.loading = false
        // Without an answer, what was loaded before (for the same player) stays.
        this.runs = history ?? online.knownHistory
        this.failed = history === null
        this.refresh()
    }

    // Redraws everything that shows runs.
    private refresh(): void {
        const stats = this.runs === null ? null : Object.values(this.runs.stats)
        const runs = stats === null ? null : stats.reduce((sum, s) => sum + s.runs, 0)
        const { seen } = getSave(this)
        this.summary.forEach((text, i) =>
            text.setText(profileSummary(runs, foundCount(seen), ALMANAC_TOTAL)[i])
        )
        this.playerName.setText(onlineName() ?? PLAYER.name)
        this.nameNote.setX(this.playerName.x + this.playerName.width + 12)
        this.spinner.setVisible(this.loading)
        this.spinner.setX(this.summary[0].x + this.summary[0].width + 24)
        this.fillStats()
        this.fillHistory()
        this.fillAlmanac()
    }

    private show(section: Section): void {
        for (const [name, container] of Object.entries(this.sections)) {
            container.setVisible(name === section || (name === "Stats" && isWide()))
        }
        for (const b of this.filters) b.setVisible(section === "Run history")
        this.history.setVisible(section === "Run history")
        this.almanac.setVisible(section === "Almanac")
        const content: GameObjects.GameObject[] = [this.sections[section]]
        if (section === "Run history") {
            content.push(this.history.content, ...this.filters.flatMap((b) => b.objects))
        }
        if (section === "Almanac") content.push(this.almanac.content)
        slideIn(this, content, this.tabs.select(section))
    }

    // The avatar in its wooden ring, the name (tap to edit, later) and two summary lines.
    private addHeader(onTapName: () => void): void {
        const { left, cx, width } = layout().main
        const cy = layout().headerTop + HEADER_H / 2
        new Slice(this, "ui-card-parchment", cx, cy, width, HEADER_H)
        addIcon(this, PLAYER.avatar, left + 82, cy, 104)
        addIcon(this, "ui-avatar-frame", left + 82, cy, 118)
        const x = left + 162
        this.playerName = this.add
            .text(x, cy - 40, onlineName() ?? PLAYER.name, ink(36))
            .setOrigin(0, 0.5)
        this.nameNote = this.add
            .text(
                x + this.playerName.width + 12,
                cy - 38,
                online === null ? "(tap to edit)" : "(account)",
                body(17, { color: "#9a8268" })
            )
            .setOrigin(0, 0.5)
        this.summary = [0, 1].map((i) =>
            this.add.text(x, cy + 10 + i * 30, "", body(21)).setOrigin(0, 0.5)
        )
        this.spinner = addSpinner(this, x, cy + 10, 26)
        this.add
            .zone(cx, cy, width, HEADER_H)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", onTapName)
    }

    // A card per playable mode: its icon and name, then six stats in two columns. Without the
    // server's numbers only the best score saved on this device shows.
    private fillStats(): void {
        const { left, cx, width } = layout().main
        const container = this.sections.Stats
        container.removeAll(true)
        const { top: statsTop, cardH, row, icon: iconSize, font } = layout().stats
        const { highScores } = getSave(this)
        PLAYABLE_MODES.forEach((mode, i) => {
            if (mode === "puzzle") return
            const top = statsTop + i * (cardH + 16)
            const loaded = this.runs !== null
            const stats = this.runs?.stats[mode]
            const waiting = !loaded && this.loading
            const count = (n: number | undefined) => (loaded ? formatCount(n ?? 0) : "-")
            const best = loaded ? stats?.best : highScores[mode]
            const none = loaded ? "None yet" : "-"
            const crop = stats?.crop ?? null
            const upgrade = stats?.upgrade ?? null
            const cells: [string, string, string][] = [
                [
                    "stat-icon-score",
                    "Best score",
                    best === undefined ? "None yet" : formatCount(best)
                ],
                ["stat-icon-runs", "Runs played", count(stats?.runs)],
                [
                    "stat-icon-orders",
                    "Orders filled / failed",
                    loaded ? `${count(stats?.filled)} / ${count(stats?.failed)}` : "-"
                ],
                mode === "timed"
                    ? [
                          "stat-icon-combo",
                          "Best combo",
                          stats === undefined ? none : `x${stats.bestCombo}`
                      ]
                    : [
                          "stat-icon-time",
                          "Longest run",
                          stats === undefined ? none : formatClock(stats.longestTicks)
                      ],
                [
                    crop === null ? "ui-icon-crops" : cropIcon(crop),
                    "Most-used crop",
                    crop === null ? none : crop.charAt(0).toUpperCase() + crop.slice(1)
                ],
                [
                    upgrade === null ? "ui-icon-mystery-box" : upgradeIcon(upgrade),
                    "Favorite upgrade",
                    upgrade === null ? none : (UPGRADES.upgrades[upgrade]?.name ?? upgrade)
                ]
            ]
            const parts: GameObjects.GameObject[] = [
                new Slice(this, "ui-card-parchment", cx, top + cardH / 2, width, cardH),
                addIcon(this, MODE_ICONS[mode], left + 50, top + 40, 56),
                this.add.text(left + 90, top + 40, modeName(mode), ink(30)).setOrigin(0, 0.5),
                this.add.rectangle(cx, top + 76, width - 40, 3, 0x8b5a2b).setAlpha(0.25)
            ]
            const colW = (width - 40) / 2
            cells.forEach(([icon, label, value], j) => {
                const x = left + 20 + (j % 2) * colW
                const textX = x + iconSize + 12
                const y = top + 84 + row / 2 + Math.floor(j / 2) * row
                parts.push(
                    addIcon(this, icon, x + iconSize / 2 + 2, y, iconSize),
                    this.add.text(textX, y - font + 2, label, body(font)).setOrigin(0, 0.5),
                    waiting && value === "-"
                        ? addSpinner(this, textX + 12, y + 13, 22)
                        : this.add.text(textX, y + 13, value, ink(font + 6)).setOrigin(0, 0.5)
                )
            })
            container.add(parts)
        })
        if (isWide()) return // the landscape menu has a button for them
        container.add(
            this.add
                .text(cx, layout().top + 2 * (cardH + 16) + 6, LEADERBOARD_NOTE, body(17))
                .setOrigin(0.5, 0)
        )
    }

    // Past runs, newest first, under a mode filter (All, Survival, Timed), in a list that
    // scrolls. Each row: the mode's icon, the score, the run's length and orders filled, when,
    // and a New best tag.
    private addHistory(): GameObjects.Container {
        const { left, cx, width } = layout().side
        const container = this.add.container(0, 0)
        const filterY = layout().top + 26
        const filterW = 180
        this.filter = "All"
        this.filters = HISTORY_FILTERS.map(
            (f, i) =>
                new Button(
                    this,
                    cx + (i - 1) * (filterW + 12),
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
        const top = layout().top + 64
        this.history = new ScrollList(this, {
            left: left,
            top,
            width: width,
            height: layout().side.bottom - top
        })
        this.message = this.add
            .text(cx, top + 180, "", body(22, { align: "center", lineSpacing: 6 }))
            .setOrigin(0.5)
        this.historySpinner = addSpinner(this, cx, top + 110, 64)
        return container.add([this.message, this.historySpinner])
    }

    private fillHistory(): void {
        const { left, width } = layout().side
        const rows = this.history.clear()
        this.filters.forEach((b, i) => b.setSelected(HISTORY_FILTERS[i] === this.filter))
        const rowH = 80
        const gap = 8
        const w = width - 14 // room for the scroll bar
        const right = left + w
        const runs = filterRuns(this.runs?.runs ?? [], this.filter)
        this.message.setText(runs.length > 0 ? "" : this.emptyText())
        this.historySpinner.setVisible(this.loading && this.runs === null)
        const now = new Date()
        runs.forEach((run, i) => {
            const cy = rowH / 2 + i * (rowH + gap)
            rows.add(
                new Slice(this, "ui-card-parchment", left + w / 2, cy, w, rowH),
                addIcon(this, MODE_ICONS[run.mode], left + 44, cy, 54),
                addIcon(this, "stat-icon-score", left + 100, cy - 14, 28),
                this.add
                    .text(left + 122, cy - 14, formatCount(run.score), ink(24))
                    .setOrigin(0, 0.5),
                this.add.text(left + 88, cy + 17, runDetailText(run), body(17)).setOrigin(0, 0.5),
                this.add
                    .text(right - 22, cy + 17, runWhenText(run.playedAt, now), body(16))
                    .setOrigin(1, 0.5)
            )
            if (run.newBest) {
                rows.add(
                    new Slice(this, "ui-button-yellow", right - 82, cy - 15, 132, 34),
                    this.add.text(right - 82, cy - 15, "New best", ink(16)).setOrigin(0.5)
                )
            }
        })
        rows.setContentHeight(Math.max(0, runs.length * (rowH + gap) - gap))
    }

    private emptyText(): string {
        if (online === null) return NO_SERVER_HISTORY_TEXT
        if (this.runs !== null) return noRunsText(this.filter)
        return this.failed ? OFFLINE_TEXT : LOADING_RUNS_TEXT
    }

    // Every entry in the game by group, in a list that scrolls: what a run has shown with its
    // picture and name, the rest as dark silhouettes. Tapping one opens its page.
    private fillAlmanac(): void {
        const { left, width } = layout().side
        const { seen } = getSave(this)
        if (this.shownSeen === seen.join()) return
        this.shownSeen = seen.join()
        const known = new Set(seen)
        const list = this.almanac.clear()
        const w = width - 14 // room for the scroll bar
        const cols = layout().almanacCols
        const cellW = (w - 24) / cols
        let top = 0
        for (const group of ALMANAC) {
            const h = 72 + Math.ceil(group.entries.length / cols) * ALMANAC_CELL_H + 8
            const count = `${foundCount(seen, [group])} / ${group.entries.length}`
            const cx = left + w / 2
            list.add(
                new Slice(this, "ui-card-parchment", cx, top + h / 2, w, h),
                this.add.text(left + 24, top + 36, group.title, ink(26)).setOrigin(0, 0.5),
                this.add.text(left + w - 24, top + 36, count, ink(22)).setOrigin(1, 0.5),
                this.add.rectangle(cx, top + 64, w - 40, 3, 0x8b5a2b).setAlpha(0.25)
            )
            group.entries.forEach((entry, i) => {
                const x = left + 12 + cellW * ((i % cols) + 0.5)
                const y = top + 72 + Math.floor(i / cols) * ALMANAC_CELL_H
                const found = known.has(entry.key)
                const wrap = { width: cellW - 8 }
                list.add(
                    ...this.entryIcon(entry, x, y + 42, 66, found),
                    this.add
                        .text(
                            x,
                            y + 80,
                            found ? entry.name : UNSEEN_NAME,
                            body(15, { align: "center", lineSpacing: -3, wordWrap: wrap })
                        )
                        .setOrigin(0.5, 0),
                    this.add
                        .zone(x, y + ALMANAC_CELL_H / 2, cellW, ALMANAC_CELL_H)
                        .setInteractive({ useHandCursor: true })
                        .on(
                            "pointerdown",
                            list.tap(() => this.openEntry(entry))
                        )
                )
            })
            top += h + 12
        }
        list.setContentHeight(top - 12)
    }

    // An entry's picture, dark when not seen yet. Power-ups and upgrades are solid badges, so
    // their dark ones get a "?".
    private entryIcon(
        { kind, id }: AlmanacEntry,
        x: number,
        y: number,
        size: number,
        found: boolean
    ): GameObjects.GameObject[] {
        const icons = { powerup: powerUpIcon, event: eventIcon, upgrade: upgradeIcon }
        const image = addIcon(this, icons[kind](id), x, y, size)
        if (found) return [image]
        image.setTint(0x4b260e).setTintMode(TintModes.FILL).setAlpha(0.35)
        if (kind === "event") return [image]
        const mark = this.add.text(x, y, "?", ink(Math.round(size * 0.5), { color: "#fff2d4" }))
        return [image, mark.setOrigin(0.5)]
    }

    // An entry's page: its picture, name, kind and what it does, and for an event the upgrades
    // that help with it. One not seen yet gives nothing away.
    private openEntry(entry: AlmanacEntry): void {
        const known = new Set(getSave(this).seen)
        const found = known.has(entry.key)
        const helpers = found && entry.kind === "event" ? upgradesFor(EVENTS.events[entry.id]) : []
        const popup = new Popup(this, 560, helpers.length > 0 ? 640 : 440)
        const { cx, top } = popup
        const center = (y: number, text: string, style: ReturnType<typeof ink>) =>
            popup.add(this.add.text(cx, y, text, style).setOrigin(0.5))
        for (const o of this.entryIcon(entry, cx, top + 124, 130, found)) popup.add(o)
        const page = found ? almanacPage(entry) : null
        center(top + 224, page?.name ?? UNSEEN_NAME, ink(34))
        if (page !== null) center(top + 266, page.kind, body(19, { color: "#9a6a3a" }))
        center(
            top + 338,
            page?.text ?? UNSEEN_TEXT,
            body(23, { align: "center", lineSpacing: 4, wordWrap: { width: 460 } })
        )
        if (helpers.length === 0) return
        center(top + 428, "Upgrades that help", ink(22))
        const step = 150
        helpers.forEach((helper, i) => {
            const x = cx + (i - (helpers.length - 1) / 2) * step
            const seen = known.has(helper.key)
            for (const o of this.entryIcon(helper, x, top + 492, 72, seen)) popup.add(o)
            popup.add(
                this.add
                    .text(
                        x,
                        top + 536,
                        seen ? helper.name : UNSEEN_NAME,
                        body(16, { align: "center", wordWrap: { width: step - 10 } })
                    )
                    .setOrigin(0.5, 0)
            )
        })
    }
}
