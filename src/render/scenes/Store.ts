// The Store page, a hub tab in the shared hub page frame: on the board, the paid coins held
// (with a + that opens the Coins tab), a row of section tabs (Featured, Skins, Crops,
// Power-ups, Coins), a two-column grid of item cards (a preview, the name and a price pill, or
// Owned) that scrolls when a tab has more than fits, and the mystery box strip (boxes are never
// sold, only earned). In landscape the tabs and the coins share a row, and the grid is four wide.
// The stock and the balance are hard-coded in placeholders.ts and nothing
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
import { Slice, addIcon } from "../art"
import { body, ink } from "../theme"
import { BoardTabs } from "../views/BoardTabs"
import { Button } from "../views/Button"
import { addPageFrame, addToast, contentArea } from "../views/HubTabBar"
import { isWide } from "../wide"
import { ScrollList } from "../views/ScrollList"
import { slideIn } from "../views/slide"
import { addTutorial } from "../views/TutorialView"

const BALANCE_H = 60
const CARD_GAP = 16
const STRIP_H = 110

// Where each part sits, in the layout there is now.
function layout() {
    const { left, right, width, cx, top, bottom } = contentArea("store", "full")
    const stripTop = bottom - STRIP_H
    const shared = { left, width, cx, stripTop, gridBottom: stripTop - 14 }
    if (isWide()) {
        const y = top + 34
        const balanceW = 440
        return {
            ...shared,
            balance: { y, left: right - balanceW, w: balanceW },
            tabs: { y, left, w: width - balanceW - 30, font: 24 },
            gridTop: top + 86,
            cols: 4,
            card: { h: 380, previewH: 246, font: 26, pillH: 56 },
            soleCard: { h: 540, previewH: 396, font: 28, pillH: 60 }
        }
    }
    const balanceY = top + BALANCE_H / 2
    const tabsY = balanceY + BALANCE_H / 2 + 44
    return {
        ...shared,
        balance: { y: balanceY, left, w: width },
        tabs: { y: tabsY, left, w: width, font: 17 },
        gridTop: tabsY + 48,
        cols: 2,
        card: { h: 270, previewH: 146, font: 22, pillH: 50 },
        soleCard: null
    }
}

// The token on a price pill: meta currency, paid coins, or none for a real-money price.
const CURRENCY_ICONS: Record<StoreCurrency, string | null> = {
    meta: "ui-icon-meta",
    paid: "ui-icon-gem",
    money: null
}

type Card = {
    cx: number
    top: number
    w: number
    h: number
    previewH: number
    font: number // the name's
    pillH: number // the price's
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
        this.addBalance()
        const { left, width, tabs, gridTop, gridBottom } = layout()
        this.tabs = new BoardTabs(
            this,
            STORE_SECTIONS,
            tabs.left + tabs.w / 2,
            tabs.y,
            tabs.w,
            (section) => this.show(section),
            tabs.font
        )

        this.grid = new ScrollList(this, {
            left,
            top: gridTop,
            width,
            height: gridBottom - gridTop
        })
        this.addMysteryStrip()
        this.showToast = addToast(this)
        this.show(this.section)
        addTutorial(
            this,
            "store",
            { tabs: { left: tabs.left - 4, top: tabs.y - 38, w: tabs.w + 8, h: 76 } },
            () => this.menuData
        )
    }

    private show(section: StoreSection): void {
        this.section = section
        const direction = this.tabs.select(section)
        this.grid.clear().scrollTo(0)
        const { left, width, cols, card: usual, soleCard } = layout()
        const items = STORE_STOCK[section]
        // With only one row, landscape has room for taller cards.
        const card = items.length <= cols ? (soleCard ?? usual) : usual
        // Room on the right for the scroll bar.
        const cardW = (width - (cols - 1) * CARD_GAP - 14) / cols
        items.forEach((item, i) => {
            const cx = left + cardW / 2 + (i % cols) * (cardW + CARD_GAP)
            const top = Math.floor(i / cols) * (card.h + CARD_GAP)
            this.addCard(item, { cx, top, w: cardW, ...card })
        })
        this.grid.setContentHeight(Math.ceil(items.length / cols) * (card.h + CARD_GAP) - CARD_GAP)
        slideIn(this, [this.grid.content], direction)
    }

    // The paid coins held, on a cream strip at the top of the board; + opens the Coins tab.
    private addBalance(): void {
        const { y, left, w } = layout().balance
        const right = left + w
        new Slice(this, "ui-pill-parchment", left + w / 2, y, w, BALANCE_H).setTint(0xf2dcae)
        addIcon(this, "ui-icon-gem", left + 40, y, 42)
        this.add.text(left + 72, y, "Paid coins", body(20)).setOrigin(0, 0.5)
        this.add.text(right - 112, y, formatCount(PAID_COINS), ink(28)).setOrigin(1, 0.5)
        new Button(this, right - 56, y, 76, 46, "+", () => this.show("Coins"), {
            style: "green",
            fontSize: 30
        })
    }

    // One item: its preview on a cream inset, the name, and a price pill (or Owned).
    private addCard(item: StoreItem, { cx, top, w, h, previewH, font, pillH }: Card): void {
        const previewY = top + 16 + previewH / 2
        const priceY = top + h - 15 - pillH / 2
        const parts: GameObjects.GameObject[] = [
            new Slice(this, "ui-card-parchment", cx, top + h / 2, w, h),
            new Slice(this, "ui-card-parchment", cx, previewY, w - 28, previewH).setTint(0xf0dcb2),
            addIcon(this, item.art, cx, previewY + 4, Math.min(previewH, w - 28) - 24),
            this.add.text(cx, top + previewH + 20 + font, item.name, ink(font)).setOrigin(0.5)
        ]
        if (item.owned) {
            parts.push(
                new Slice(this, "ui-button-neutral", cx, priceY, 160, pillH),
                addIcon(this, "ui-icon-check", cx - 42, priceY, 34),
                this.add.text(cx + 14, priceY, "Owned", ink(20)).setOrigin(0.5)
            )
        } else {
            const icon = CURRENCY_ICONS[item.currency]
            parts.push(new Slice(this, "ui-button-yellow", cx, priceY, 160, pillH))
            if (icon !== null) parts.push(addIcon(this, icon, cx - 44, priceY, 32))
            parts.push(
                this.add
                    .text(icon === null ? cx : cx + 12, priceY, item.price, ink(22))
                    .setOrigin(0.5)
            )
            parts.push(
                this.add
                    .zone(cx, top + h / 2, w, h)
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
        const { left, width, cx, stripTop } = layout()
        const cy = stripTop + STRIP_H / 2
        new Slice(this, "ui-frame-wood", cx, cy, width, STRIP_H)
        addIcon(this, "ui-icon-mystery-box", left + 60, cy, 84)
        this.add.text(left + 118, cy - 18, "Mystery boxes", ink(28)).setOrigin(0, 0.5)
        this.add
            .text(left + 118, cy + 22, "Never sold · Earn them by finishing runs", body(18))
            .setOrigin(0, 0.5)
    }
}
