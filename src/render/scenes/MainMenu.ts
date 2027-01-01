// The game hub (UI plan, section 2), in the shared hub page frame. In portrait: a trophy button
// beside the logo, and on the board the mode cards stacked top to bottom (Daily Challenge,
// Survival, Timed, Puzzle; the ones not built yet are locked) and a How to play button. Tapping a
// playable mode opens the pre-run sheet, which starts the run, Classic or Standard. In landscape
// (the menu's Play page) the cards have a board on the left, playable ones first, and the sheet's
// board is always open beside it for the mode picked. Each card's best line shows the Classic best
// and, once there is one, the Standard best. See specs/ui.md.
import { Scene, GameObjects } from "phaser"
import type { CropTable, GameMode } from "../../sim/types"
import {
    PLAYABLE_MODES,
    modeName,
    modeDescription,
    hubBestText,
    LOCKED_HUB_ROWS,
    COMING_SOON_TEXT,
    STARTING_RUN_TEXT
} from "../format"
import { getSave } from "../saves"
import { beginRun, online } from "../online"
import { boardFor } from "../../app/saves"
import { Slice, addIcon } from "../art"
import { ART, body, ink } from "../theme"
import { Button } from "../views/Button"
import { isWide } from "../wide"
import {
    CONTENT,
    MENU_BUTTONS,
    addPageFrame,
    addToast,
    contentTop,
    openLeaderboard
} from "../views/HubTabBar"
import { PreRunSheet } from "../views/PreRunSheet"
import { addTutorial } from "../views/TutorialView"

const CARD_W = CONTENT.width
const CARD_H = 206
const LOCKED_H = 84
const WIDE_CARD_X = -413

// Where the cards go on the board: portrait follows the UI plan's order, the Daily Challenge
// (locked), Survival, Timed, then Puzzle (locked); landscape puts the playable ones first.
function layout() {
    if (isWide()) {
        const gap = 48
        const survival = contentTop("hub") + 62
        const timed = survival + CARD_H + gap
        const daily = timed + CARD_H + gap
        const puzzle = daily + LOCKED_H + gap
        return { cardX: WIDE_CARD_X, lockedW: CARD_W, daily, cards: [survival, timed], puzzle }
    }
    const gap = 24
    const daily = contentTop("hub") + 20
    const survival = daily + LOCKED_H + gap
    const timed = survival + CARD_H + gap
    const puzzle = timed + CARD_H + gap
    // The ? button is beside the locked Puzzle row.
    return { cardX: CONTENT.left, lockedW: CARD_W - 96, daily, cards: [survival, timed], puzzle }
}

const MODE_ICONS: Record<GameMode, string> = {
    survival: "mode-icon-survival",
    timed: "mode-icon-timed",
    puzzle: "mode-icon-puzzle"
}
const LOCKED_ICONS: Record<(typeof LOCKED_HUB_ROWS)[number], string> = {
    "Daily Challenge": "mode-icon-daily",
    Puzzle: "mode-icon-puzzle"
}

// The hub's selection, handed between the hub pages and back from a run: the mode, Classic or
// Standard, and the crops and power-ups the last run brought (the pre-run sheet's picks).
type MenuData = {
    mode: GameMode
    standard: boolean
    crops?: string[] | null
    powerUps?: string[]
}
type ModeCard = { mode: GameMode; ring: GameObjects.Graphics }

export class MainMenu extends Scene {
    private showToast: (text: string) => void
    private mode: GameMode
    private standard: boolean // the pre-run sheet's last choice
    private crops: string[] | null = null // the sheet's last crop picks
    private powerUps: string[] = [] // the sheet's last power-up slots
    private cards: ModeCard[]
    private sheet: PreRunSheet | null = null
    private at: ReturnType<typeof layout>

    constructor() {
        super("MainMenu")
    }

    // Coming back from a run selects the mode that was just played, Classic or Standard.
    init(data: Partial<MenuData>) {
        this.mode = data.mode ?? "survival"
        this.standard = data.standard ?? false
        this.crops = Array.isArray(data.crops) ? data.crops : null
        this.powerUps = Array.isArray(data.powerUps) ? data.powerUps : []
        this.sheet = null
    }

    create() {
        addPageFrame(this, "hub", () => this.menuData())
        const wide = isWide()
        const tops = (this.at = layout())
        if (!wide) this.addTrophy()

        this.cards = PLAYABLE_MODES.map((mode, i) => this.addModeCard(mode, tops.cards[i]))
        this.selectMode(this.mode)

        this.addLockedRow("Daily Challenge", tops.daily)
        this.addLockedRow("Puzzle", tops.puzzle)
        if (!wide) this.addHelpButton(CONTENT.right - 46, tops.puzzle + LOCKED_H / 2)
        this.showToast = addToast(this)

        this.sheet = new PreRunSheet(this, {
            crops: this.registry.get("crops") as CropTable,
            onStart: (mode, standard, seed, crops, powerUps) => {
                if (online !== null) this.showToast(STARTING_RUN_TEXT)
                void beginRun(this, { mode, standard, seed, crops, powerUps }, (data) =>
                    this.scene.start("Game", data)
                )
            },
            last: { standard: this.standard, crops: this.crops, powerUps: this.powerUps }
        })
        if (wide) this.sheet.open(this.mode)

        const cardsBottom = tops.cards[1] + CARD_H
        addTutorial(
            this,
            "hub",
            {
                modes: {
                    left: tops.cardX - 6,
                    top: tops.cards[0] - 8,
                    w: CARD_W + 12,
                    h: cardsBottom - tops.cards[0] + 16
                },
                trophy: wide ? MENU_BUTTONS.trophy : { left: 44, top: 102, w: 96, h: 96 },
                help: wide
                    ? MENU_BUTTONS.help
                    : { left: CONTENT.right - 98, top: tops.puzzle - 10, w: 104, h: LOCKED_H + 20 }
            },
            () => this.menuData()
        )
    }

    // The trophy button (leaderboards) beside the logo.
    private addTrophy(): void {
        const trophy = addIcon(this, "ui-icon-trophy", 92, 150, 76)
        trophy.setInteractive({ useHandCursor: true }).on("pointerdown", () => {
            if (!this.sheet?.opened) openLeaderboard(this, this.menuData(), this.showToast)
        })
        this.addPress(trophy)
    }

    // One playable mode: icon, name, description, saved best and a Play button. Tapping the
    // card or Play selects the mode and opens the pre-run sheet; in landscape, where that is open,
    // there is no Play button.
    private addModeCard(mode: GameMode, top: number): ModeCard {
        const x = this.at.cardX
        const cx = x + CARD_W / 2
        const cy = top + CARD_H / 2
        new Slice(this, "ui-card-parchment", cx, cy, CARD_W, CARD_H)
        this.add
            .zone(cx, cy, CARD_W, CARD_H)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => this.openSheet(mode))
        // The yellow ring shows only on the mode played last (or picked last).
        const ring = this.add
            .graphics()
            .lineStyle(7, ART.yellow, 1)
            .strokeRoundedRect(x - 2, top - 2, CARD_W + 4, CARD_H + 4, 22)

        addIcon(this, MODE_ICONS[mode], x + 96, cy, 136)
        this.add.rectangle(x + 182, cy, 3, CARD_H - 70, 0x8b5a2b).setAlpha(0.3)

        const textX = x + 204
        this.add.text(textX, top + 24, modeName(mode), ink(42))
        this.add.text(
            textX,
            top + 82,
            modeDescription(mode),
            body(21, { wordWrap: { width: isWide() ? 380 : 230 } })
        )

        const bestY = top + CARD_H - 44
        const scores = getSave(this).highScores
        const bestText = hubBestText(scores[mode], scores[boardFor(mode, true)])
        const best = this.add
            .text(textX + 18, bestY, bestText, ink(bestText.length > 16 ? 17 : 21))
            .setOrigin(0, 0.5)
            .setDepth(1)
        new Slice(
            this,
            "ui-pill-parchment",
            textX + (best.width + 36) / 2,
            bestY,
            best.width + 36,
            44
        ).setTint(0xf2dcae)

        if (!isWide()) {
            new Button(this, x + CARD_W - 86, cy, 140, 76, "Play", () => this.openSheet(mode), {
                style: "green",
                fontSize: 32
            })
        }
        return { mode, ring }
    }

    // A mode that isn't playable yet: greyed out with a "coming soon" plank.
    private addLockedRow(label: keyof typeof LOCKED_ICONS, top: number): void {
        const { cardX: x, lockedW: w } = this.at
        const cy = top + LOCKED_H / 2
        new Slice(this, "ui-card-parchment", x + w / 2, cy, w, LOCKED_H).setTint(0xd9d2c3)
        addIcon(this, LOCKED_ICONS[label], x + 50, cy, 62)
            .setAlpha(0.6)
            .setTint(0xb8b0a0)
        this.add.text(x + 90, cy, label, ink(24, { color: "#7a6a58" })).setOrigin(0, 0.5)
        const badgeX = x + w - 96
        new Slice(this, "ui-badge-locked", badgeX, cy, 172, 48)
        this.add.text(badgeX + 20, cy, COMING_SOON_TEXT, ink(15)).setOrigin(0.5)
        this.add
            .zone(x + w / 2, cy, w, LOCKED_H)
            .setInteractive()
            .on("pointerdown", () => this.showToast(COMING_SOON_TEXT))
    }

    // Round "?" button: opens How to play.
    private addHelpButton(x: number, y: number): void {
        const help = addIcon(this, "ui-icon-help", x, y, 92).setInteractive({ useHandCursor: true })
        help.on("pointerdown", () => this.scene.start("HowTo", this.menuData()))
        this.addPress(help)
    }

    // Shrinks an icon button a little while it is held down.
    private addPress(target: GameObjects.Image): void {
        const scale = target.scale
        target.on("pointerdown", () => target.setScale(scale * 0.92))
        target.on("pointerup", () => target.setScale(scale))
        target.on("pointerout", () => target.setScale(scale))
    }

    private openSheet(mode: GameMode): void {
        if (this.sheet === null || (this.sheet.opened && !isWide())) return
        this.selectMode(mode)
        this.sheet.open(mode)
    }

    // What the hub hands to the other hub pages, and gets back from them.
    private menuData(): MenuData {
        const { mode, standard, crops, powerUps } = this
        return { mode, standard, crops, powerUps, ...this.sheet?.picks }
    }

    // The selected mode gets the yellow ring.
    private selectMode(mode: GameMode): void {
        this.mode = mode
        for (const card of this.cards) {
            card.ring.setVisible(card.mode === mode)
        }
    }
}
