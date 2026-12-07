// The Store page, a hub tab in the shared hub page frame: on the board, a row of section tabs
// (Featured, Skins, Crops, Power-ups, Coins), a two-column grid of item cards (a preview, the name and a price pill, or
// Owned), and the mystery box strip (boxes are never sold, only earned). The stock is hard-coded
// in placeholders.ts and nothing can be bought yet: tapping an item says so. See specs/ui.md.
import { Scene } from "phaser"
import type { GameObjects } from "phaser"
import { STORE_SECTIONS, STORE_STOCK, STORE_SOON_TEXT } from "../placeholders"
import type { StoreCurrency, StoreItem, StoreSection } from "../placeholders"
import { Slice, addIcon } from "../art"
import { body, ink } from "../theme"
import { BoardTabs } from "../views/BoardTabs"
import { CONTENT, addPageFrame, addToast } from "../views/HubTabBar"

const TABS_Y = CONTENT.top + 34
const GRID_TOP = CONTENT.top + 86
const CARD_GAP = 16
const CARD_H = 270
const PREVIEW_H = 146
const STRIP_H = 110
const STRIP_TOP = GRID_TOP + 2 * CARD_H + CARD_GAP + 20

// The token on a price pill: meta currency, paid coins, or none for a real-money price.
const CURRENCY_ICONS: Record<StoreCurrency, string | null> = {
    meta: "ui-icon-meta",
    paid: "ui-icon-gem",
    money: null
}

type MenuData = { mode?: unknown }

export class Store extends Scene {
    private menuData: MenuData
    private section: StoreSection = "Featured"
    private tabs: BoardTabs<StoreSection>
    private cards: GameObjects.GameObject[] = []
    private showToast: (text: string) => void

    constructor() {
        super("Store")
    }

    // Keeps what the hub handed over (its selected mode) to hand back when leaving.
    init(data: MenuData) {
        this.menuData = data ?? {}
        this.section = "Featured"
        this.cards = []
    }

    create() {
        addPageFrame(this, "store", () => this.menuData)
        this.tabs = new BoardTabs(
            this,
            STORE_SECTIONS,
            CONTENT.cx,
            TABS_Y,
            CONTENT.width,
            (section) => this.show(section),
            17
        )

        this.addMysteryStrip()
        this.showToast = addToast(this)
        this.show(this.section)
    }

    private show(section: StoreSection): void {
        this.section = section
        this.tabs.select(section)
        for (const c of this.cards) c.destroy()
        this.cards = []
        const cardW = (CONTENT.width - CARD_GAP) / 2
        STORE_STOCK[section].forEach((item, i) => {
            const cx = CONTENT.left + cardW / 2 + (i % 2) * (cardW + CARD_GAP)
            const top = GRID_TOP + Math.floor(i / 2) * (CARD_H + CARD_GAP)
            this.addCard(item, cx, top, cardW)
        })
    }

    // One item: its preview on a cream inset, the name, and a price pill (or Owned).
    private addCard(item: StoreItem, cx: number, top: number, w: number): void {
        const previewY = top + 16 + PREVIEW_H / 2
        const priceY = top + CARD_H - 40
        const parts: GameObjects.GameObject[] = [
            new Slice(this, "ui-card-parchment", cx, top + CARD_H / 2, w, CARD_H),
            new Slice(this, "ui-card-parchment", cx, previewY, w - 28, PREVIEW_H).setTint(0xf0dcb2),
            addIcon(this, item.art, cx, previewY + 4, PREVIEW_H - 24),
            this.add.text(cx, top + PREVIEW_H + 42, item.name, ink(22)).setOrigin(0.5)
        ]
        if (item.owned) {
            parts.push(
                new Slice(this, "ui-button-neutral", cx, priceY, 160, 50),
                addIcon(this, "ui-icon-check", cx - 42, priceY, 34),
                this.add.text(cx + 14, priceY, "Owned", ink(20)).setOrigin(0.5)
            )
        } else {
            const icon = CURRENCY_ICONS[item.currency]
            parts.push(new Slice(this, "ui-button-yellow", cx, priceY, 160, 50))
            if (icon !== null) parts.push(addIcon(this, icon, cx - 44, priceY, 32))
            parts.push(
                this.add
                    .text(icon === null ? cx : cx + 12, priceY, item.price, ink(22))
                    .setOrigin(0.5)
            )
            parts.push(
                this.add
                    .zone(cx, top + CARD_H / 2, w, CARD_H)
                    .setInteractive({ useHandCursor: true })
                    .on("pointerdown", () => this.showToast(STORE_SOON_TEXT))
            )
        }
        this.cards.push(...parts)
    }

    // A wooden strip under the grid: mystery boxes are earned by finishing runs, never sold.
    private addMysteryStrip(): void {
        const cy = STRIP_TOP + STRIP_H / 2
        new Slice(this, "ui-frame-wood", CONTENT.cx, cy, CONTENT.width, STRIP_H)
        addIcon(this, "ui-icon-mystery-box", CONTENT.left + 60, cy, 84)
        this.add.text(CONTENT.left + 118, cy - 18, "Mystery boxes", ink(28)).setOrigin(0, 0.5)
        this.add
            .text(CONTENT.left + 118, cy + 22, "Never sold · Earn them by finishing runs", body(18))
            .setOrigin(0, 0.5)
    }
}
