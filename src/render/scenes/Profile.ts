// The Profile page, a hub tab: the wooden top bar, a header card (avatar, name, runs played and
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
import { ART, body, ink } from "../theme"
import { Button } from "../views/Button"
import { addHubTabBar, addToast, addTopBar } from "../views/HubTabBar"

type Section = (typeof PROFILE_SECTIONS)[number]

const W = 720
const MARGIN = 24
const HEADER_TOP = 106
const HEADER_H = 150
const TABS_Y = 298
const CONTENT_TOP = 346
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
    private tabs: { section: Section; button: Button }[]
    private filters: Button[] = [] // the Run history tab's mode filter
    private filter: (typeof HISTORY_FILTERS)[number] = "All"

    constructor() {
        super("Profile")
    }

    // Keeps what the hub handed over (its selected mode) to hand back when leaving.
    init(data: MenuData) {
        this.menuData = data ?? {}
    }

    create() {
        this.add.rectangle(0, 0, W, this.scale.height, ART.page).setOrigin(0)
        addTopBar(this, () => this.menuData)
        const showToast = addToast(this)
        this.addHeader(() => showToast(NAME_SOON_TEXT))

        const tabW = (W - 2 * MARGIN - 2 * 10) / 3
        this.tabs = PROFILE_SECTIONS.map((section, i) => ({
            section,
            button: new Button(
                this,
                MARGIN + tabW / 2 + i * (tabW + 10),
                TABS_Y,
                tabW,
                58,
                section,
                () => this.show(section),
                { style: "neutral", fontSize: 22 }
            )
        }))
        this.sections = {
            Stats: this.addStats(),
            "Run history": this.addHistory(),
            Almanac: this.addAlmanac()
        }
        this.show("Stats")
        addHubTabBar(this, "profile", () => this.menuData)
    }

    private show(section: Section): void {
        for (const [name, container] of Object.entries(this.sections)) {
            container.setVisible(name === section)
        }
        for (const b of this.filters) b.setVisible(section === "Run history")
        for (const t of this.tabs) t.button.setSelected(t.section === section)
    }

    // The avatar in its wooden ring, the name (tap to edit, later) and two summary lines.
    private addHeader(onTapName: () => void): void {
        const cy = HEADER_TOP + HEADER_H / 2
        new Slice(this, "ui-card-parchment", W / 2, cy, W - 2 * MARGIN, HEADER_H)
        addIcon(this, PLAYER.avatar, MARGIN + 82, cy, 104)
        addIcon(this, "ui-avatar-frame", MARGIN + 82, cy, 118)
        const x = MARGIN + 162
        const name = this.add.text(x, cy - 40, PLAYER.name, ink(36)).setOrigin(0, 0.5)
        this.add
            .text(x + name.width + 12, cy - 38, "(tap to edit)", body(17, { color: "#9a8268" }))
            .setOrigin(0, 0.5)
        profileSummary(PLAYER).forEach((line, i) => {
            this.add.text(x, cy + 10 + i * 30, line, body(21)).setOrigin(0, 0.5)
        })
        this.add
            .zone(W / 2, cy, W - 2 * MARGIN, HEADER_H)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", onTapName)
    }

    // A card per playable mode: its icon and name, then six stats in two columns.
    private addStats(): GameObjects.Container {
        const container = this.add.container(0, 0)
        const cardH = 350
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
                new Slice(this, "ui-card-parchment", W / 2, top + cardH / 2, W - 2 * MARGIN, cardH),
                addIcon(this, MODE_ICONS[mode], MARGIN + 56, top + 46, 62),
                this.add.text(MARGIN + 100, top + 46, modeName(mode), ink(34)).setOrigin(0, 0.5),
                this.add.rectangle(W / 2, top + 88, W - 2 * MARGIN - 40, 3, 0x8b5a2b).setAlpha(0.25)
            ]
            const colW = (W - 2 * MARGIN - 40) / 2
            cells.forEach(([icon, label, value], j) => {
                const x = MARGIN + 20 + (j % 2) * colW
                const y = top + 136 + Math.floor(j / 2) * 78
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
                .text(W / 2, CONTENT_TOP + 2 * (cardH + 16) + 6, LEADERBOARD_NOTE, body(17))
                .setOrigin(0.5, 0)
        )
        return container
    }

    // Past runs, newest first, under a mode filter (All, Survival, Timed). Each row: the mode's
    // icon, the score, the run's length and orders filled, when, and a New best tag.
    private addHistory(): GameObjects.Container {
        const container = this.add.container(0, 0)
        const filterY = CONTENT_TOP + 26
        const filterW = 180
        this.filter = "All"
        this.filters = HISTORY_FILTERS.map(
            (f, i) =>
                new Button(
                    this,
                    W / 2 + (i - 1) * (filterW + 12),
                    filterY,
                    filterW,
                    50,
                    f,
                    () => {
                        this.filter = f
                        this.fillHistory(rows)
                    },
                    { style: "neutral", fontSize: 20 }
                )
        )
        const rows = this.add.container(0, 0)
        container.add(rows)
        this.fillHistory(rows)
        return container
    }

    private fillHistory(rows: GameObjects.Container): void {
        rows.removeAll(true)
        this.filters.forEach((b, i) => b.setSelected(HISTORY_FILTERS[i] === this.filter))
        const rowH = 80
        const top = CONTENT_TOP + 64
        filterRuns(RUN_HISTORY, this.filter).forEach((run, i) => {
            const cy = top + rowH / 2 + i * (rowH + 8)
            rows.add([
                new Slice(this, "ui-card-parchment", W / 2, cy, W - 2 * MARGIN, rowH),
                addIcon(this, MODE_ICONS[run.mode], MARGIN + 44, cy, 54),
                addIcon(this, "stat-icon-score", MARGIN + 100, cy - 14, 28),
                this.add
                    .text(MARGIN + 122, cy - 14, formatCount(run.score), ink(24))
                    .setOrigin(0, 0.5),
                this.add.text(MARGIN + 88, cy + 17, runDetailText(run), body(17)).setOrigin(0, 0.5),
                this.add.text(W - MARGIN - 22, cy + 17, run.when, body(16)).setOrigin(1, 0.5)
            ])
            if (run.newBest) {
                rows.add([
                    new Slice(this, "ui-button-yellow", W - MARGIN - 82, cy - 15, 132, 34),
                    this.add.text(W - MARGIN - 82, cy - 15, "New best", ink(16)).setOrigin(0.5)
                ])
            }
        })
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
                new Slice(this, "ui-card-parchment", W / 2, top + cardH / 2, W - 2 * MARGIN, cardH),
                this.add.text(MARGIN + 24, top + 34, group.title, ink(26)).setOrigin(0, 0.5),
                this.add
                    .text(W - MARGIN - 24, top + 34, `${group.seen.length} / ${total}`, ink(22))
                    .setOrigin(1, 0.5)
            ]
            const step = (W - 2 * MARGIN - 48) / Math.max(total, 7)
            ;[...group.seen, ...group.unseen].forEach((key, j) => {
                const image = addIcon(this, key, MARGIN + 24 + step * j + step / 2, top + 110, icon)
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
