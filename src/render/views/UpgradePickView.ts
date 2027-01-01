// Upgrade pick screen: a shade over the board, a wooden title and one parchment card per offered
// card: a ribbon in its tier's colour with the upgrade's name (the colour alone tells the tier),
// the upgrade's picture, what it does at that tier, what picking it changes ("Growth time
// 95% → 90%", in green) and the copy count after picking.
// Shown while state.upgradeOffer is set; the shade swallows clicks so the board can't be used.
// A targeted card opens a second step with one button per valid target and a Back button.
// Under the cards, a Reroll button pays coins to redraw them; its price rises with each reroll
// of the same offer.
import { GameObjects, Scene } from "phaser"
import type { CropTable, GameState, OfferCard, UpgradeTarget } from "../../sim/types"
import { UPGRADES, validTargets } from "../../sim/upgrades"
import { canReroll } from "../../sim/main"
import {
    rerollText,
    targetText,
    targetTitle,
    upgradeCardText,
    upgradeDescription,
    upgradeStatLines
} from "../format"
import { ART, COLORS, body, ink, light } from "../theme"
import { Slice, addIcon, upgradeIcon } from "../art"
import { largestFont } from "./fitText"
import { Button } from "./Button"
import { addShade } from "./shade"
import { H, W, isWide } from "../wide"

const WIDE_SCALE = 1.4 // how much bigger it all is in landscape
const CARD_GAP = 14
const BUTTON_GAP = 14
const DEPTH = 150 // above the board, below the pause shade and game over
const STAT_COLOR = "#2f6b1f" // the before → after line: dark green, readable on parchment

// Shrinks a text to fit `width` (a long upgrade name on the ribbon), never grows it.
function fitWidth(text: GameObjects.Text, width: number): GameObjects.Text {
    return text.setScale(Math.min(1, width / Math.max(1, text.width)))
}

type OnPick = (upgradeId: string, target: UpgradeTarget) => void
type Part = { destroy(): void }

export class UpgradePickView {
    private scene: Scene
    private crops: CropTable
    private onPick: OnPick
    private onReroll: () => void
    private scale = isWide() ? WIDE_SCALE : 1
    private cardW = 212 * this.scale
    private cardH = 350 * this.scale
    private buttonW = 180 * this.scale
    private buttonH = 70 * this.scale
    private shade: GameObjects.Rectangle
    private plank: Slice
    private title: GameObjects.Text
    private parts: Part[] = [] // everything below the title, rebuilt per screen
    private shown: readonly OfferCard[] | null = null // the offer the screen was built for

    constructor(scene: Scene, crops: CropTable, onPick: OnPick, onReroll: () => void) {
        this.scene = scene
        this.crops = crops
        this.onPick = onPick
        this.onReroll = onReroll
        const [width, height] = [W, H]

        this.shade = addShade(scene, DEPTH, 0.55)
        const k = this.scale
        const titleY = height / 2 - this.cardH / 2 - 70 * k
        this.plank = new Slice(scene, "ui-frame-wood", width / 2, titleY, 500 * k, 84 * k).setDepth(
            DEPTH + 1
        )
        this.title = scene.add
            .text(width / 2, titleY, "Choose an upgrade", light(36 * k, "#4a2a10"))
            .setOrigin(0.5)
            .setDepth(DEPTH + 2)

        this.update(null)
    }

    // Shows the cards for an open offer; hides everything otherwise.
    update(state: GameState | null): void {
        const offer = state?.status === "running" ? state.upgradeOffer : null
        const visible = offer !== null
        this.shade.setVisible(visible)
        this.shade.input!.enabled = visible
        this.plank.setVisible(visible)
        this.title.setVisible(visible)
        if (offer !== this.shown) {
            this.shown = offer
            if (state !== null && offer !== null) this.showCards(state, offer)
            else this.clear()
        }
    }

    private clear(): void {
        this.parts.forEach((p) => p.destroy())
        this.parts = []
    }

    // Step 1: one card per offered upgrade, its ribbon in its tier's colour.
    private showCards(state: GameState, offer: readonly OfferCard[]): void {
        this.clear()
        this.title.setText("Choose an upgrade")
        const [width, height] = [W, H]
        const { scale: k, cardW: CARD_W, cardH: CARD_H } = this
        const step = CARD_W + CARD_GAP * k
        const x0 = width / 2 - ((offer.length - 1) * step) / 2
        const cy = height / 2
        const top = cy - CARD_H / 2
        offer.forEach((card, i) => {
            const def = UPGRADES.upgrades[card.id]
            const x = x0 + i * step
            const lines = upgradeCardText(def, card.tier, state.upgrades).split("\n")
            const name = lines[0]
            const copies = lines[lines.length - 1]
            const stats = upgradeStatLines(def, card.tier, state.upgrades).join("\n")
            const d = DEPTH + 2
            const description = this.scene.add
                .text(
                    x,
                    top + 176 * k,
                    upgradeDescription(def, card.tier),
                    body(21 * k, { align: "center", wordWrap: { width: CARD_W - 28 * k } })
                )
                .setOrigin(0.5, 0)
                .setDepth(d + 1) // made before the parchment, so it needs to sit above it
            const statText = this.scene.add
                .text(
                    x,
                    description.y,
                    stats,
                    ink(19 * k, {
                        align: "center",
                        color: STAT_COLOR,
                        wordWrap: { width: CARD_W - 16 }
                    })
                )
                .setOrigin(0.5, 0)
                .setDepth(d + 1)
            // As big as fits above the copy count.
            largestFont(21 * k, 17 * k, (size) => {
                description.setFontSize(size)
                statText.setFontSize(size - 2 * k).setY(description.y + description.height + 10)
                return statText.y + statText.height <= top + CARD_H - 42 * k
            })
            const ring = this.scene.add
                .graphics()
                .lineStyle(6, ART.yellow, 1)
                .strokeRoundedRect(x - CARD_W / 2 - 3, top - 3, CARD_W + 6, CARD_H + 6, 18)
                .setDepth(d + 2)
                .setVisible(false)
            this.parts.push(
                new Slice(this.scene, "ui-card-parchment", x, cy, CARD_W, CARD_H).setDepth(d),
                new Slice(this.scene, "ui-card-band", x, top + 30 * k, CARD_W - 20 * k, 40 * k)
                    .setTint(COLORS.tier[card.tier])
                    .setDepth(d),
                fitWidth(
                    this.scene.add
                        .text(x, top + 30 * k, name, light(19 * k, "#3b2410"))
                        .setOrigin(0.5)
                        .setDepth(d + 1),
                    CARD_W - 40 * k
                ),
                addIcon(this.scene, upgradeIcon(card.id), x, top + 112 * k, 100 * k).setDepth(d),
                description,
                statText,
                this.scene.add
                    .text(x, top + CARD_H - 26 * k, copies, ink(18 * k))
                    .setOrigin(0.5)
                    .setDepth(d),
                ring,
                this.scene.add
                    .zone(x, cy, CARD_W, CARD_H)
                    .setDepth(d + 3)
                    .setInteractive({ useHandCursor: true })
                    .on("pointerover", () => ring.setVisible(true))
                    .on("pointerout", () => ring.setVisible(false))
                    .on("pointerdown", () => {
                        if (def.target === null) this.onPick(card.id, null)
                        else this.showTargets(state, offer, card)
                    })
            )
        })
        // The view is rebuilt whenever the offer changes, and coins only change here by
        // rerolling, so the button's state is fixed for this build.
        const reroll = this.addButton(
            width / 2,
            cy + CARD_H / 2 + 30 * k + this.buttonH / 2,
            rerollText(state).replace("\n", " · "),
            () => this.onReroll(),
            "yellow",
            "ui-icon-restock"
        )
        reroll.setEnabled(canReroll(state))
    }

    // Step 2 for a targeted card: one button per valid target, then Back.
    private showTargets(state: GameState, offer: readonly OfferCard[], card: OfferCard): void {
        this.clear()
        const def = UPGRADES.upgrades[card.id]
        this.title.setText(targetTitle(def))
        const targets = validTargets(state.upgrades, card.id, state.plots.length, this.crops)
        const [width, height] = [W, H]
        const cols = Math.max(1, Math.min(3, targets.length))
        const { scale: k, buttonH } = this
        const step = this.buttonW + BUTTON_GAP
        const x0 = width / 2 - ((cols - 1) * step) / 2
        targets.forEach((target, i) => {
            this.addButton(
                x0 + (i % cols) * step,
                height / 2 - 60 * k + Math.floor(i / cols) * (buttonH + BUTTON_GAP),
                targetText(target),
                () => this.onPick(card.id, target),
                "neutral"
            )
        })
        const rows = Math.ceil(targets.length / cols)
        this.addButton(
            width / 2,
            height / 2 - 60 * k + rows * (buttonH + BUTTON_GAP) + 40 * k,
            "Back",
            () => this.showCards(state, offer),
            "neutral",
            "ui-icon-back"
        )
    }

    private addButton(
        x: number,
        y: number,
        text: string,
        onClick: () => void,
        style: "yellow" | "neutral",
        icon?: string
    ): Button {
        const button = new Button(
            this.scene,
            x,
            y,
            icon === undefined ? this.buttonW : 280 * this.scale,
            this.buttonH,
            text,
            onClick,
            {
                style,
                icon,
                iconSize: 44 * this.scale,
                fontSize: (text.includes("\n") ? 17 : 22) * this.scale,
                depth: DEPTH + 2
            }
        )
        this.parts.push(button)
        return button
    }
}
