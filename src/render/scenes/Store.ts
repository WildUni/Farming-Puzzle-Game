// The Store page, a hub tab in the shared hub page frame: on the board, the paid coins held
// (with a + that opens the Coins tab), a row of section tabs (Featured, Skins, Crops,
// Power-ups, Coins), a two-column grid of item cards (a preview, the name and a price pill, or
// Owned) that scrolls when a tab has more than fits, and the mystery box strip (boxes are never
// sold, only earned). The stock and the balance are hard-coded in placeholders.ts and nothing
// can be bought yet: tapping an item says so. See specs/ui.md.
import { Scene } from "phaser"
import type { GameObjects } from "phaser"
import {
    PAID_COINS,
    STORE_SECTIONS,
    STORE_STOCK,
    STORE_SOON_TEXT,
    formatCount
} from "../placeholders"
import type { StoreCurrency, StoreItem, StoreSection } from "../placeholders"
import { WIDE_INVENTORY_SECTIONS } from "../format"
import { Slice, addIcon } from "../art"
import { isWide } from "../wide"
import { body, ink } from "../theme"
import { BoardTabs } from "../views/BoardTabs"
import { Button } from "../views/Button"
import { CONTENT, addPageFrame, addToast } from "../views/HubTabBar"
import { ScrollList } from "../views/ScrollList"
import { slideIn } from "../views/slide"
import { addTutorial } from "../views/TutorialView"

const BALANCE_H = 60
const PAGE_TABS_Y = CONTENT.top + 34 // where the Inventory has them
const PAGE_TABS_H = 86
const CARD_GAP = 16
const CARD_H = 270
const PREVIEW_H = 146
const STRIP_H = 110

// Where each part sits. In landscape the Inventory's tabs come first and the board is taller.
function layout() {
    const balanceY = CONTENT.top + (isWide() ? PAGE_TABS_H : 0) + BALANCE_H / 2
    const tabsY = balanceY + BALANCE_H / 2 + 44
    const stripTop = CONTENT.bottom - STRIP_H
    return { balanceY, tabsY, gridTop: tabsY + 48, gridBottom: stripTop - 14, stripTop }
}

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
    private grid: ScrollList
    private showToast: (text: string) => void

    constructor() {
        super("Store")
    }

    // Keeps what the hub handed over (its selected mode) to hand back when leaving.
    init(data: MenuData) {
        this.menuData = data ?? {}
        this.section = "Featured"
    }

    create() {
        addPageFrame(this, "store", () => this.menuData)
        this.addPageTabs()
        this.addBalance()
        const { tabsY, gridTop, gridBottom } = layout()
        this.tabs = new BoardTabs(
            this,
            STORE_SECTIONS,
            CONTENT.cx,
            tabsY,
            CONTENT.width,
            (section) => this.show(section),
            17
        )

        this.grid = new ScrollList(this, {
            left: CONTENT.left,
            top: gridTop,
            width: CONTENT.width,
            height: gridBottom - gridTop
        })
        this.addMysteryStrip()
        this.showToast = addToast(this)
        this.show(this.section)
        const { left, width } = CONTENT
        addTutorial(
            this,
            "store",
            { tabs: { left: left - 4, top: tabsY - 38, w: width + 8, h: 76 } },
            () => this.menuData
        )
    }

    private show(section: StoreSection): void {
        this.section = section
        const direction = this.tabs.select(section)
        this.grid.clear().scrollTo(0)
        // Room on the right for the scroll bar.
        const cardW = (CONTENT.width - CARD_GAP - 14) / 2
        const items = STORE_STOCK[section]
        items.forEach((item, i) => {
            const cx = CONTENT.left + cardW / 2 + (i % 2) * (cardW + CARD_GAP)
            const top = Math.floor(i / 2) * (CARD_H + CARD_GAP)
            this.addCard(item, cx, top, cardW)
        })
        this.grid.setContentHeight(Math.ceil(items.length / 2) * (CARD_H + CARD_GAP) - CARD_GAP)
        slideIn(this, [this.grid.content], direction)
    }

    // In landscape the Store is a tab beside the Inventory's, which open that page again.
    private addPageTabs(): void {
        if (!isWide()) return
        const tabs = new BoardTabs(
            this,
            WIDE_INVENTORY_SECTIONS,
            CONTENT.cx,
            PAGE_TABS_Y,
            CONTENT.width,
            (section) => {
                if (section !== "Store")
                    this.scene.start("Inventory", { ...this.menuData, section })
            }
        )
        tabs.select("Store")
    }

    // The paid coins held, on a cream strip at the top of the board; + opens the Coins tab.
    private addBalance(): void {
        const y = layout().balanceY
        new Slice(this, "ui-pill-parchment", CONTENT.cx, y, CONTENT.width, BALANCE_H).setTint(
            0xf2dcae
        )
        addIcon(this, "ui-icon-gem", CONTENT.left + 40, y, 42)
        this.add.text(CONTENT.left + 72, y, "Paid coins", body(20)).setOrigin(0, 0.5)
        this.add.text(CONTENT.right - 112, y, formatCount(PAID_COINS), ink(28)).setOrigin(1, 0.5)
        new Button(this, CONTENT.right - 56, y, 76, 46, "+", () => this.show("Coins"), {
            style: "green",
            fontSize: 30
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
                    .on(
                        "pointerdown",
                        this.grid.tap(() => this.showToast(STORE_SOON_TEXT))
                    )
            )
        }
        this.grid.add(...parts)
    }

    // A wooden strip under the grid: mystery boxes are earned by finishing runs, never sold.
    private addMysteryStrip(): void {
        const cy = layout().stripTop + STRIP_H / 2
        new Slice(this, "ui-frame-wood", CONTENT.cx, cy, CONTENT.width, STRIP_H)
        addIcon(this, "ui-icon-mystery-box", CONTENT.left + 60, cy, 84)
        this.add.text(CONTENT.left + 118, cy - 18, "Mystery boxes", ink(28)).setOrigin(0, 0.5)
        this.add
            .text(CONTENT.left + 118, cy + 22, "Never sold · Earn them by finishing runs", body(18))
            .setOrigin(0, 0.5)
    }
}
