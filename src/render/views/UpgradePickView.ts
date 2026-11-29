// Upgrade pick screen: a shade over the board, a wooden title and one parchment card per offered
// card: a ribbon in its tier's colour with the tier name, the upgrade's picture, its name, what
// it does at that tier and the copy count after picking.
// Shown while state.upgradeOffer is set; the shade swallows clicks so the board can't be used.
// A targeted card opens a second step with one button per valid target and a Back button.
// Under the cards, a Reroll button pays coins to redraw them; its price rises with each reroll
// of the same offer.
import { GameObjects, Scene } from "phaser"
import type { CropTable, GameState, OfferCard, UpgradeTarget } from "../../sim/types"
import { UPGRADES, validTargets } from "../../sim/upgrades"
import { canReroll } from "../../sim/main"
import { rerollText, targetText, targetTitle, upgradeCardText } from "../format"
import { ART, COLORS, body, ink, light } from "../theme"
import { Slice, addIcon, upgradeIcon } from "../art"
import { Button } from "./Button"

const CARD_W = 212
const CARD_H = 350
const CARD_GAP = 14
const BUTTON_W = 180
const BUTTON_H = 70
const BUTTON_GAP = 14
const DEPTH = 150 // above the board, below the pause shade and game over

type OnPick = (upgradeId: string, target: UpgradeTarget) => void
type Part = { destroy(): void }

export class UpgradePickView {
    private scene: Scene
    private crops: CropTable
    private onPick: OnPick
    private onReroll: () => void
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
        const { width, height } = scene.scale

        this.shade = scene.add
            .rectangle(0, 0, width, height, COLORS.shade, 0.55)
            .setOrigin(0)
            .setDepth(DEPTH)
            .setInteractive()
        const titleY = height / 2 - CARD_H / 2 - 70
        this.plank = new Slice(scene, "ui-frame-wood", width / 2, titleY, 500, 84).setDepth(
            DEPTH + 1
        )
        this.title = scene.add
            .text(width / 2, titleY, "Choose an upgrade", light(36, "#4a2a10"))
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
        const { width, height } = this.scene.scale
        const step = CARD_W + CARD_GAP
        const x0 = width / 2 - ((offer.length - 1) * step) / 2
        const cy = height / 2
        const top = cy - CARD_H / 2
        offer.forEach((card, i) => {
            const def = UPGRADES.upgrades[card.id]
            const x = x0 + i * step
            const lines = upgradeCardText(def, card.tier, state.upgrades).split("\n")
            const [name, tier] = lines
            const copies = lines[lines.length - 1]
            const text = lines.slice(2, -1).join("\n")
            const d = DEPTH + 2
            const ring = this.scene.add
                .graphics()
                .lineStyle(6, ART.yellow, 1)
                .strokeRoundedRect(x - CARD_W / 2 - 3, top - 3, CARD_W + 6, CARD_H + 6, 18)
                .setDepth(d + 2)
                .setVisible(false)
            this.parts.push(
                new Slice(this.scene, "ui-card-parchment", x, cy, CARD_W, CARD_H).setDepth(d),
                new Slice(this.scene, "ui-card-band", x, top + 30, CARD_W - 20, 40)
                    .setTint(COLORS.tier[card.tier])
                    .setDepth(d),
                this.scene.add
                    .text(x, top + 30, tier, light(18, "#3b2410"))
                    .setOrigin(0.5)
                    .setDepth(d + 1),
                addIcon(this.scene, upgradeIcon(card.id), x, top + 112, 100).setDepth(d),
                this.scene.add
                    .text(
                        x,
                        top + 176,
                        name,
                        ink(22, { align: "center", wordWrap: { width: CARD_W - 24 } })
                    )
                    .setOrigin(0.5, 0)
                    .setDepth(d),
                this.scene.add
                    .text(
                        x,
                        top + 232,
                        text,
                        body(17, { align: "center", wordWrap: { width: CARD_W - 28 } })
                    )
                    .setOrigin(0.5, 0)
                    .setDepth(d),
                this.scene.add
                    .text(x, top + CARD_H - 26, copies, ink(18))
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
            cy + CARD_H / 2 + 30 + BUTTON_H / 2,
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
        const { width, height } = this.scene.scale
        const cols = Math.max(1, Math.min(3, targets.length))
        const step = BUTTON_W + BUTTON_GAP
        const x0 = width / 2 - ((cols - 1) * step) / 2
        targets.forEach((target, i) => {
            this.addButton(
                x0 + (i % cols) * step,
                height / 2 - 60 + Math.floor(i / cols) * (BUTTON_H + BUTTON_GAP),
                targetText(target),
                () => this.onPick(card.id, target),
                "neutral"
            )
        })
        const rows = Math.ceil(targets.length / cols)
        this.addButton(
            width / 2,
            height / 2 - 60 + rows * (BUTTON_H + BUTTON_GAP) + 40,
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
            icon === undefined ? BUTTON_W : 280,
            BUTTON_H,
            text,
            onClick,
            {
                style,
                icon,
                iconSize: 44,
                fontSize: text.includes("\n") ? 17 : 22,
                depth: DEPTH + 2
            }
        )
        this.parts.push(button)
        return button
    }
}
