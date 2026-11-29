// The Store page, a hub tab: the wooden top bar, a row of section tabs (Featured, Skins, Crops,
// Power-ups, Coins), a two-column grid of item cards (a preview, the name and a price pill, or
// Owned), and the mystery box strip (boxes are never sold, only earned). The stock is hard-coded
// in placeholders.ts and nothing can be bought yet: tapping an item says so. See specs/ui.md.
import { Scene } from "phaser"
import type { GameObjects } from "phaser"
import { STORE_SECTIONS, STORE_STOCK, STORE_SOON_TEXT } from "../placeholders"
import type { StoreCurrency, StoreItem, StoreSection } from "../placeholders"
import { Slice, addIcon } from "../art"
import { ART, body, ink } from "../theme"
import { Button } from "../views/Button"
import { addHubTabBar, addToast, addTopBar } from "../views/HubTabBar"

const W = 720
const MARGIN = 24
const TABS_Y = 140
const TAB_GAP = 8
const GRID_TOP = 190
const CARD_GAP = 16
const CARD_H = 292
const PREVIEW_H = 162
const STRIP_TOP = 816
const STRIP_H = 118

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
    private tabs: { section: StoreSection; button: Button }[] = []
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
        this.add.rectangle(0, 0, W, this.scale.height, ART.page).setOrigin(0)
        addTopBar(this, () => this.menuData)

        const tabW =
            (W - 2 * MARGIN - (STORE_SECTIONS.length - 1) * TAB_GAP) / STORE_SECTIONS.length
        this.tabs = STORE_SECTIONS.map((section, i) => ({
            section,
            button: new Button(
                this,
                MARGIN + tabW / 2 + i * (tabW + TAB_GAP),
                TABS_Y,
                tabW,
                54,
                section,
                () => this.show(section),
                { style: "neutral", fontSize: 18 }
            )
        }))

        this.addMysteryStrip()
        this.showToast = addToast(this)
        addHubTabBar(this, "store", () => this.menuData)
        this.show(this.section)
    }

    private show(section: StoreSection): void {
        this.section = section
        for (const t of this.tabs) t.button.setSelected(t.section === section)
        for (const c of this.cards) c.destroy()
        this.cards = []
        const cardW = (W - 2 * MARGIN - CARD_GAP) / 2
        STORE_STOCK[section].forEach((item, i) => {
            const cx = MARGIN + cardW / 2 + (i % 2) * (cardW + CARD_GAP)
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
        new Slice(this, "ui-frame-wood", W / 2, cy, W - 2 * MARGIN, STRIP_H)
        addIcon(this, "ui-icon-mystery-box", MARGIN + 74, cy, 92)
        this.add.text(MARGIN + 140, cy - 18, "Mystery boxes", ink(30)).setOrigin(0, 0.5)
        this.add
            .text(MARGIN + 140, cy + 22, "Never sold · Earn them by finishing runs", body(19))
            .setOrigin(0, 0.5)
    }
}
