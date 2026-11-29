// The game hub (title screen): a top bar with the seed field and the sound toggle, the farm
// banner with the logo, one card per playable mode, the modes still to come shown locked, a
// How to play button, and the bottom tab bar. A blank seed picks one at random.
// See specs/ui.md.
import { Scene, GameObjects } from "phaser"
import type { GameMode } from "../../sim/types"
import {
    parseSeed,
    MAX_SEED,
    PLAYABLE_MODES,
    modeName,
    modeDescription,
    modeBestText,
    soundButtonText,
    LOCKED_HUB_ROWS,
    COMING_SOON_TEXT,
    SEED_PLACEHOLDER
} from "../format"
import { setSoundOn } from "../../app/saves"
import { getSave, putSave } from "../saves"
import { Slice, addIcon } from "../art"
import { ART, body, ink, light } from "../theme"
import { Button } from "../views/Button"
import { addHubTabBar, addToast, addTopBar } from "../views/HubTabBar"

const W = 720

const BANNER_TOP = 104
const BANNER_W = 684
const CARD_X = 24
const CARD_W = W - 2 * CARD_X
const CARD_H = 218
const CARD_TOP = [356, 590]
const LOCKED_TOP = [830, 936]
const LOCKED_W = 560
const LOCKED_H = 90

const MODE_ICONS: Record<GameMode, string> = {
    survival: "mode-icon-survival",
    timed: "mode-icon-timed",
    puzzle: "mode-icon-puzzle"
}
const LOCKED_ICONS = ["mode-icon-puzzle", "mode-icon-daily"]

// Garden beds in the banner art (file pixels), where the crops are drawn.
const BEDS = [398, 636, 873]
const BED_Y = 236
const BANNER_CROPS = ["wheat", "carrot", "pumpkin"]

type MenuData = { mode: GameMode }
type ModeCard = { mode: GameMode; ring: GameObjects.Graphics }

export class MainMenu extends Scene {
    private seedField: HTMLInputElement
    private error: GameObjects.Text
    private showToast: (text: string) => void
    private mode: GameMode
    private cards: ModeCard[]

    constructor() {
        super("MainMenu")
    }

    // Coming back from a run selects the mode that was just played.
    init(data: Partial<MenuData>) {
        this.mode = data.mode ?? "survival"
    }

    create() {
        this.add.rectangle(0, 0, W, this.scale.height, ART.page).setOrigin(0)

        const bannerBottom = this.addBanner()
        this.addTopBar()

        this.error = this.add
            .text(W / 2, bannerBottom + 6, "", light(20, "#a3140c"))
            .setOrigin(0.5, 0)
            .setDepth(5)

        this.cards = PLAYABLE_MODES.map((mode, i) => this.addModeCard(mode, CARD_TOP[i]))
        this.selectMode(this.mode)

        LOCKED_HUB_ROWS.forEach((label, i) =>
            this.addLockedRow(label, LOCKED_ICONS[i], LOCKED_TOP[i])
        )
        this.addHelpButton(W - 70, (LOCKED_TOP[0] + LOCKED_TOP[1] + LOCKED_H) / 2)
        this.showToast = addToast(this)
        addHubTabBar(
            this,
            "hub",
            () => this.showToast(COMING_SOON_TEXT),
            () => ({ mode: this.mode })
        )
    }

    // The farm scene in a wooden frame, crops growing in its beds and the logo over the barn.
    private addBanner(): number {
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
        return BANNER_TOP + h + 10
    }

    // Wooden plank across the top: the seed field on the left, the sound toggle on the right.
    private addTopBar(): void {
        const y = addTopBar(this)
        new Slice(this, "ui-pill-parchment", 190, y, 330, 56)

        // A real <input> so typing, pasting and mobile keyboards work as expected.
        this.seedField = document.createElement("input")
        this.seedField.type = "text"
        this.seedField.inputMode = "numeric"
        this.seedField.placeholder = SEED_PLACEHOLDER
        this.seedField.maxLength = String(MAX_SEED).length
        this.seedField.setAttribute("aria-label", "Seed")
        Object.assign(this.seedField.style, {
            width: "280px",
            height: "44px",
            boxSizing: "border-box",
            padding: "0 4px",
            fontSize: "24px",
            fontFamily: "Arial Black, Arial",
            border: "none",
            outline: "none",
            background: "transparent",
            color: ART.ink
        })
        this.seedField.addEventListener("keydown", (e) => {
            if (e.key === "Enter") this.play(this.mode)
        })
        this.add.dom(190, y, this.seedField)

        const toggle = () => {
            const save = setSoundOn(getSave(this), !getSave(this).soundOn)
            putSave(this, save)
            sound.setText(soundButtonText(save.soundOn))
        }
        const sound = new Button(
            this,
            532,
            y,
            188,
            54,
            soundButtonText(getSave(this).soundOn),
            toggle,
            {
                style: "neutral",
                fontSize: 21
            }
        )
        const gear = addIcon(this, "ui-icon-settings", 670, y, 58)
        gear.setInteractive({ useHandCursor: true }).on("pointerdown", toggle)
        this.addPress(gear)
    }

    // One playable mode: icon, name, description, saved best and a Play button.
    // Tapping the card selects it; Play starts it.
    private addModeCard(mode: GameMode, top: number): ModeCard {
        const cy = top + CARD_H / 2
        new Slice(this, "ui-card-parchment", W / 2, cy, CARD_W, CARD_H)
        this.add
            .zone(W / 2, cy, CARD_W, CARD_H)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => this.selectMode(mode))
        // The yellow ring shows only while this mode is selected.
        const ring = this.add
            .graphics()
            .lineStyle(7, ART.yellow, 1)
            .strokeRoundedRect(CARD_X - 2, top - 2, CARD_W + 4, CARD_H + 4, 22)

        addIcon(this, MODE_ICONS[mode], CARD_X + 96, cy, 140)
        this.add.rectangle(CARD_X + 182, cy, 3, CARD_H - 70, 0x8b5a2b).setAlpha(0.3)

        const textX = CARD_X + 204
        this.add.text(textX, top + 26, modeName(mode), ink(42))
        this.add.text(
            textX,
            top + 86,
            modeDescription(mode),
            body(22, { wordWrap: { width: 270 } })
        )

        const bestY = top + CARD_H - 46
        const best = this.add
            .text(textX + 18, bestY, modeBestText(getSave(this).highScores[mode]), ink(21))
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

        new Button(this, CARD_X + CARD_W - 100, cy, 164, 82, "Play", () => this.play(mode), {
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
        addIcon(this, icon, CARD_X + 50, cy, 66)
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
        const help = addIcon(this, "ui-icon-help", x, y, 96).setInteractive({ useHandCursor: true })
        help.on("pointerdown", () => this.scene.start("HowTo", { mode: this.mode }))
        this.addPress(help)
    }

    // Shrinks an icon button a little while it is held down.
    private addPress(target: GameObjects.Image): void {
        const scale = target.scale
        target.on("pointerdown", () => target.setScale(scale * 0.92))
        target.on("pointerup", () => target.setScale(scale))
        target.on("pointerout", () => target.setScale(scale))
    }

    // The selected mode gets the yellow ring; Enter in the seed field starts it.
    private selectMode(mode: GameMode): void {
        this.mode = mode
        for (const card of this.cards) {
            card.ring.setVisible(card.mode === mode)
        }
    }

    private play(mode: GameMode): void {
        const parsed = parseSeed(this.seedField.value)
        if (parsed === null) {
            this.error.setText(`Seed must be a whole number from 0 to ${MAX_SEED}`)
            return
        }
        const seed = parsed ?? Math.floor(Math.random() * (MAX_SEED + 1))
        this.scene.start("Game", { seed, mode })
    }
}
