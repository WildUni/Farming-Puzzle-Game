// The game hub (UI plan, section 2): the top bar (the player's name, the meta currency and the
// settings gear), the farm banner with the logo and the trophy button, the mode cards stacked
// top to bottom (Daily Challenge, Survival, Timed, Puzzle; the ones not built yet are locked),
// a How to play button, and the bottom tab bar. Tapping a playable mode opens the pre-run sheet,
// which starts the run, Classic or Standard. Each card's best line shows the Classic best and,
// once there is one, the Standard best. See specs/ui.md.
import { Scene, GameObjects } from "phaser"
import type { CropTable, GameMode } from "../../sim/types"
import {
    PLAYABLE_MODES,
    modeName,
    modeDescription,
    hubBestText,
    LOCKED_HUB_ROWS,
    COMING_SOON_TEXT,
    LEADERBOARD_SOON_TEXT
} from "../format"
import { getSave } from "../saves"
import { boardFor } from "../../app/saves"
import { Slice, addIcon } from "../art"
import { ART, body, ink } from "../theme"
import { Button } from "../views/Button"
import { addHubTabBar, addToast, addTopBar } from "../views/HubTabBar"
import { PreRunSheet } from "../views/PreRunSheet"

const W = 720

const BANNER_TOP = 104
const BANNER_W = 684
const CARD_X = 24
const CARD_W = W - 2 * CARD_X
const CARD_H = 206
const LOCKED_W = 560
const LOCKED_H = 84
// Tops of the rows, in the UI plan's order: the Daily Challenge (locked), Survival, Timed, then
// Puzzle (locked).
const DAILY_TOP = 364
const CARD_TOP = [462, 680]
const PUZZLE_TOP = 900

const MODE_ICONS: Record<GameMode, string> = {
    survival: "mode-icon-survival",
    timed: "mode-icon-timed",
    puzzle: "mode-icon-puzzle"
}
const LOCKED_ROWS: { label: (typeof LOCKED_HUB_ROWS)[number]; icon: string; top: number }[] = [
    { label: "Daily Challenge", icon: "mode-icon-daily", top: DAILY_TOP },
    { label: "Puzzle", icon: "mode-icon-puzzle", top: PUZZLE_TOP }
]

// Garden beds in the banner art (file pixels), where the crops are drawn.
const BEDS = [398, 636, 873]
const BED_Y = 236
const BANNER_CROPS = ["wheat", "carrot", "pumpkin"]

type MenuData = { mode: GameMode; standard: boolean }
type ModeCard = { mode: GameMode; ring: GameObjects.Graphics }

export class MainMenu extends Scene {
    private showToast: (text: string) => void
    private mode: GameMode
    private standard: boolean // the pre-run sheet's last choice
    private cards: ModeCard[]
    private sheet: PreRunSheet

    constructor() {
        super("MainMenu")
    }

    // Coming back from a run selects the mode that was just played, Classic or Standard.
    init(data: Partial<MenuData>) {
        this.mode = data.mode ?? "survival"
        this.standard = data.standard ?? false
    }

    create() {
        this.add.rectangle(0, 0, W, this.scale.height, ART.page).setOrigin(0)

        this.addBanner()
        addTopBar(this, () => this.menuData())

        this.cards = PLAYABLE_MODES.map((mode, i) => this.addModeCard(mode, CARD_TOP[i]))
        this.selectMode(this.mode)

        for (const row of LOCKED_ROWS) this.addLockedRow(row.label, row.icon, row.top)
        this.addHelpButton(W - 70, PUZZLE_TOP + LOCKED_H / 2)
        this.showToast = addToast(this)
        addHubTabBar(this, "hub", () => this.menuData())

        this.sheet = new PreRunSheet(
            this,
            this.registry.get("crops") as CropTable,
            (mode, standard, seed, crops) =>
                this.scene.start("Game", { seed, mode, standard, crops }),
            (text) => this.showToast(text)
        )
    }

    // The farm scene in a wooden frame, crops growing in its beds, the logo over the barn and
    // the trophy button (leaderboards) in its top-left corner.
    private addBanner(): void {
        const s = BANNER_W / this.textures.get("hub-banner-bg").getSourceImage().width
        const h = this.textures.get("hub-banner-bg").getSourceImage().height * s
        const left = W / 2 - BANNER_W / 2
        // The wooden frame goes first; the scene covers its cream middle.
        new Slice(this, "ui-frame-wood", W / 2, BANNER_TOP + h / 2, BANNER_W + 20, h + 20)
        this.add
            .image(W / 2, BANNER_TOP, "hub-banner-bg")
            .setOrigin(0.5, 0)
            .setScale(s)
        BEDS.forEach((bx, i) => {
            const key = `crop-${BANNER_CROPS[i]}-stage4`
            this.add
                .image(left + bx * s, BANNER_TOP + BED_Y * s, key)
                .setOrigin(0.5, 200 / 224)
                .setScale(0.5)
        })
        const logoX = left + 124
        const logoY = BANNER_TOP + h * 0.6
        const emblem = this.add.image(logoX, logoY, "logo-emblem").setScale(0.34)
        const title = this.add.image(logoX, logoY, "logo-title").setScale(0.34)
        this.tweens.add({
            targets: [emblem, title],
            y: logoY + 4,
            duration: 1400,
            yoyo: true,
            repeat: -1,
            ease: "Sine.easeInOut"
        })

        // Leaderboards need the server; until then the trophy says so.
        const trophy = addIcon(this, "ui-icon-trophy", left + 44, BANNER_TOP + 40, 64)
        trophy
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => this.showToast(LEADERBOARD_SOON_TEXT))
        this.addPress(trophy)
    }

    // One playable mode: icon, name, description, saved best and a Play button. Tapping the
    // card or Play selects the mode and opens the pre-run sheet.
    private addModeCard(mode: GameMode, top: number): ModeCard {
        const cy = top + CARD_H / 2
        new Slice(this, "ui-card-parchment", W / 2, cy, CARD_W, CARD_H)
        this.add
            .zone(W / 2, cy, CARD_W, CARD_H)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => this.openSheet(mode))
        // The yellow ring shows only on the mode played last (or picked last).
        const ring = this.add
            .graphics()
            .lineStyle(7, ART.yellow, 1)
            .strokeRoundedRect(CARD_X - 2, top - 2, CARD_W + 4, CARD_H + 4, 22)

        addIcon(this, MODE_ICONS[mode], CARD_X + 96, cy, 136)
        this.add.rectangle(CARD_X + 182, cy, 3, CARD_H - 70, 0x8b5a2b).setAlpha(0.3)

        const textX = CARD_X + 204
        this.add.text(textX, top + 24, modeName(mode), ink(42))
        this.add.text(
            textX,
            top + 82,
            modeDescription(mode),
            body(22, { wordWrap: { width: 270 } })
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

        new Button(this, CARD_X + CARD_W - 100, cy, 164, 82, "Play", () => this.openSheet(mode), {
            style: "green",
            fontSize: 36
        })
        return { mode, ring }
    }

    // A mode that isn't playable yet: greyed out with a "coming soon" plank.
    private addLockedRow(label: string, icon: string, top: number): void {
        const cy = top + LOCKED_H / 2
        new Slice(this, "ui-card-parchment", CARD_X + LOCKED_W / 2, cy, LOCKED_W, LOCKED_H).setTint(
            0xd9d2c3
        )
        addIcon(this, icon, CARD_X + 50, cy, 62)
            .setAlpha(0.6)
            .setTint(0xb8b0a0)
        this.add.text(CARD_X + 96, cy, label, ink(28, { color: "#7a6a58" })).setOrigin(0, 0.5)
        const badgeX = CARD_X + LOCKED_W - 112
        new Slice(this, "ui-badge-locked", badgeX, cy, 196, 52)
        this.add.text(badgeX + 22, cy, COMING_SOON_TEXT, ink(16)).setOrigin(0.5)
        this.add
            .zone(CARD_X + LOCKED_W / 2, cy, LOCKED_W, LOCKED_H)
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
        if (this.sheet.opened) return
        this.selectMode(mode)
        this.sheet.open(mode, this.standard)
    }

    // What the hub hands to the other hub pages, and gets back from them.
    private menuData(): MenuData {
        return { mode: this.mode, standard: this.standard }
    }

    // The selected mode gets the yellow ring.
    private selectMode(mode: GameMode): void {
        this.mode = mode
        for (const card of this.cards) {
            card.ring.setVisible(card.mode === mode)
        }
    }
}
