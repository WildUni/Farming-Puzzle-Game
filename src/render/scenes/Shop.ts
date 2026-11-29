// The shop page: a scene launched over the Game scene while the shop is open (the clock is
// stopped). Drawn from the art pack: a wooden header with the coins held and a close button,
// yellow section tabs, parchment stock cards with a ribbon in the item's colour, and a green
// Back to farm button. The Game scene keeps the GameState, the tick loop and the action log; it
// hands this page a way to read the state and its act() function, so every move made here is
// checked by the sim and logged. Two tabs (UI plan, section 6): Shop (the 6 stock cards in 2 rows
// of 3, Restock, then storage: selling crops and making fertilizer) and Your upgrades (selling
// copies back). See specs/ui.md.
import { GameObjects, Scene } from "phaser"
import type { Action, CropTable, GameState, UpgradeTarget } from "../../sim/types"
import {
    buyTargets,
    canBuy,
    canBuyAny,
    canRestock,
    canSell,
    isMaxed,
    needsTarget
} from "../../sim/shop"
import { fertilizerAllowed } from "../../sim/economy"
import { UPGRADES } from "../../sim/upgrades"
import {
    compostText,
    cropName,
    freeRestockText,
    isStorageFull,
    ownedUpgradeText,
    promotionTargetText,
    restockText,
    sellAllText,
    sellButtonText,
    sellRefundText,
    shopItemText,
    shopPriceText,
    storageFill,
    storageText,
    targetText,
    targetTitle,
    upgradeDescription
} from "../format"
import { ART, COLORS, MARGIN, body, ink, light } from "../theme"
import { Bar, Slice, addIcon, cropIcon, powerUpIcon, upgradeIcon } from "../art"
import { Button } from "../views/Button"
import type { ButtonStyle } from "../views/Button"

type Section = "shop" | "upgrades"

const SECTIONS: [Section, string][] = [
    ["shop", "Shop"],
    ["upgrades", "Your upgrades"]
]

// What the Game scene hands the shop page.
type ShopData = {
    crops: CropTable
    state: () => GameState
    act: (action: Action) => boolean
    close: () => void
}

const HEADER_H = 104
const TITLE_Y = 50
const TABS_Y = 146
const TAB_W = 320
const TAB_H = 62
const TOP = 192 // where a tab's content starts
const CLOSE_Y = 1210
const BUTTON_W = 220
const BUTTON_H = 66
const COLS = 3 // stock cards per row
const CARD_W = 220
const CARD_H = 262
const CARD_GAP = 12
const BUY_H = 46
const RESTOCK_Y = 786
const STORAGE_Y = 850 // the storage bar's line
const CROP_TOP = 890 // the first crop row's top
const CROP_H = 70
const CROP_GAP = 8
const ROW_H = 88 // one owned copy in Your upgrades
const ROW_GAP = 8
const LIST_BOTTOM = 1110 // Your upgrades scrolls past this

// Ribbon colour on a stock card: the tier for an upgrade, purple for a power-up, red for a life.
const POWER_UP_BAND = ART.purple
const LIFE_BAND = ART.red

export class Shop extends Scene {
    private data_!: ShopData
    private section: Section = "shop"
    private choosing: number | null = null // stock slot whose target is being chosen
    private scroll = 0 // first row shown in Your upgrades
    private coins!: GameObjects.Text
    private tabs: Button[] = []
    private parts: { destroy(): void }[] = [] // the open section, rebuilt when it changes
    private built: string | null = null // key of what the section was built for

    constructor() {
        super("Shop")
    }

    init(data: ShopData) {
        this.data_ = data
        this.section = "shop"
        this.choosing = null
        this.scroll = 0
        this.parts = []
        this.built = null
    }

    create() {
        const { width, height } = this.scale
        // Covers the play screen and swallows its clicks.
        this.add.rectangle(0, 0, width, height, ART.page).setOrigin(0).setInteractive()

        // Header: Shop and the paused sign, the coins held, and a close button.
        new Slice(this, "ui-frame-wood", width / 2, HEADER_H / 2 - 8, width + 24, HEADER_H + 16)
        this.add.text(MARGIN + 4, TITLE_Y, "Shop", light(42, "#4a2a10")).setOrigin(0, 0.5)
        addIcon(this, "ui-icon-paused", MARGIN + 160, TITLE_Y - 2, 50)
        new Slice(this, "ui-button-yellow", 488, TITLE_Y, 190, 58)
        addIcon(this, "ui-icon-coin", 418, TITLE_Y, 42)
        this.coins = this.add.text(504, TITLE_Y, "", ink(28)).setOrigin(0.5)
        const closeIcon = addIcon(this, "ui-icon-close", width - 52, TITLE_Y, 64)
        closeIcon.setInteractive({ useHandCursor: true }).on("pointerdown", () => this.close())

        const step = TAB_W + 12
        this.tabs = SECTIONS.map(
            ([section, name], i) =>
                new Button(
                    this,
                    width / 2 + (i - (SECTIONS.length - 1) / 2) * step,
                    TABS_Y,
                    TAB_W,
                    TAB_H,
                    name,
                    () => this.show(section),
                    { style: "neutral", fontSize: 22 }
                )
        )
        new Button(this, width / 2, CLOSE_Y, 380, 86, "Back to farm", () => this.close(), {
            style: "green",
            fontSize: 32
        })
        this.input.on("wheel", (_p: unknown, _o: unknown, _dx: number, dy: number) => {
            if (this.section === "upgrades") this.scrollBy(Math.sign(dy))
        })
        this.input.keyboard!.on("keydown-ESC", () => {
            if (this.choosing !== null) this.back()
            else this.close()
        })
        this.refresh()
    }

    update() {
        this.refresh()
    }

    // ------------------------------------------------------------------------------------------

    private get state(): GameState {
        return this.data_.state()
    }

    private act(action: Action): void {
        if (this.data_.act(action)) this.refresh()
    }

    private close(): void {
        this.data_.close()
    }

    private show(section: Section): void {
        this.section = section
        this.choosing = null
        this.scroll = 0
        this.refresh()
    }

    private back(): void {
        this.choosing = null
        this.refresh()
    }

    private scrollBy(rows: number): void {
        const max = Math.max(0, this.state.upgrades.length - this.rowsShown())
        const next = Math.min(max, Math.max(0, this.scroll + rows))
        if (next === this.scroll) return
        this.scroll = next
        this.refresh()
    }

    private rowsShown(): number {
        return Math.floor((LIST_BOTTOM - TOP) / (ROW_H + ROW_GAP))
    }

    // Rebuilds the open section when anything it shows has changed.
    private refresh(): void {
        const state = this.state
        this.coins.setText(String(state.coins))
        this.tabs.forEach((b, i) => b.setSelected(SECTIONS[i][0] === this.section))
        const key = JSON.stringify([
            this.section,
            this.choosing,
            this.scroll,
            state.shop,
            state.upgrades,
            state.coins,
            state.lives,
            state.powerUps,
            state.inventory,
            state.fertilizer,
            state.ordersCompleted
        ])
        if (key === this.built) return
        this.built = key
        this.parts.forEach((p) => p.destroy())
        this.parts = []
        if (this.section === "shop") {
            if (this.choosing !== null) this.showTargets(state, this.choosing)
            else {
                this.showStock(state)
                this.showStorage(state)
            }
        } else {
            this.showUpgrades(state)
        }
    }

    // ------------------------------------------------------------------------------------------
    // Shop section

    // The stock cards, COLS to a row in slot order (upgrades, then power-ups, then the life),
    // then Restock and the progress to the next free restock.
    private showStock(state: GameState): void {
        const { width } = this.scale
        const stock = state.shop.stock ?? []
        const step = CARD_W + CARD_GAP
        stock.forEach((_, slot) => {
            const row = Math.floor(slot / COLS)
            const inRow = Math.min(COLS, stock.length - row * COLS)
            const x = width / 2 + ((slot % COLS) - (inRow - 1) / 2) * step
            const y = TOP + 8 + CARD_H / 2 + row * (CARD_H + CARD_GAP)
            this.card(state, slot, x, y)
        })

        this.addButton(
            MARGIN + 160,
            RESTOCK_Y,
            300,
            64,
            restockText(state).replace("\n", " · "),
            canRestock(state),
            () => this.act({ type: "restockShop" }),
            20,
            "green",
            "ui-icon-restock"
        )
        this.addText(width - MARGIN - 170, RESTOCK_Y, freeRestockText(state), 19)
    }

    // One stock card centred at (x, y): the ribbon, the picture, the text and its Buy button.
    private card(state: GameState, slot: number, x: number, y: number): void {
        const item = state.shop.stock![slot]
        const h = CARD_H
        const top = y - h / 2
        const band =
            item.kind === "upgrade"
                ? COLORS.tier[item.tier]
                : item.kind === "powerUp"
                  ? POWER_UP_BAND
                  : LIFE_BAND
        const picture =
            item.kind === "upgrade"
                ? upgradeIcon(item.id)
                : item.kind === "powerUp"
                  ? powerUpIcon(item.id)
                  : "shop-life"
        const maxed = isMaxed(state, slot, this.data_.crops)
        const faded = item.sold || maxed ? 0.5 : 1
        const card = new Slice(this, "ui-card-parchment", x, y, CARD_W, h).setAlpha(faded)
        const ribbon = new Slice(this, "ui-card-band", x, top + 22, CARD_W - 20, 28)
            .setTint(band)
            .setAlpha(faded)
        const icon = addIcon(this, picture, x, top + 72, 66).setAlpha(faded)
        const label = this.add
            .text(
                x,
                top + 110,
                shopItemText(state, slot),
                body(15, { align: "center", lineSpacing: 1, wordWrap: { width: CARD_W - 20 } })
            )
            .setOrigin(0.5, 0)
            .setAlpha(faded)
        this.parts.push(card, ribbon, icon, label)
        const buyY = y + h / 2 - BUY_H / 2 - 10
        const price = shopPriceText(state, slot, this.data_.crops)
        if (item.sold || maxed) {
            // SOLD or Maxed: a badge where the button was.
            if (maxed && !item.sold) {
                this.parts.push(this.add.image(x, buyY, "ui-badge-maxed").setScale(1.2))
            }
            this.addText(x, buyY, price, 19)
            return
        }
        this.addButton(
            x,
            buyY,
            CARD_W - 40,
            BUY_H,
            price,
            canBuyAny(state, slot, this.data_.crops),
            () => {
                if (!needsTarget(state, slot)) this.act({ type: "buyItem", slot })
                else {
                    this.choosing = slot
                    this.refresh()
                }
            },
            19,
            "yellow",
            "ui-icon-coin"
        )
    }

    // Second step for a targeted buy: one button per target, then Back.
    private showTargets(state: GameState, slot: number): void {
        const { width } = this.scale
        const item = state.shop.stock![slot]
        if (item.kind !== "upgrade" || item.sold) {
            this.choosing = null
            this.showStock(state)
            return
        }
        const def = UPGRADES.upgrades[item.id]
        const promote = def.kind === "instant"
        this.addText(
            width / 2,
            TOP + 60,
            promote ? "Choose an upgrade to promote" : targetTitle(def),
            30
        )
        const crops = this.data_.crops
        const targets = buyTargets(state, slot, crops).filter((t) => canBuy(state, slot, t, crops))
        const cols = 3
        const w = promote ? 210 : 160
        const stepX = w + 14
        targets.forEach((target: UpgradeTarget, i) => {
            const n = Math.min(cols, targets.length)
            const x = width / 2 - ((n - 1) * stepX) / 2 + (i % cols) * stepX
            const y = TOP + 160 + Math.floor(i / cols) * (BUTTON_H + 14)
            const text = promote
                ? promotionTargetText(state.upgrades[target as number])
                : targetText(target)
            this.addButton(
                x,
                y,
                w,
                BUTTON_H,
                text,
                true,
                () => {
                    this.choosing = null
                    this.act(
                        target === null
                            ? { type: "buyItem", slot }
                            : { type: "buyItem", slot, target }
                    )
                    this.refresh()
                },
                promote ? 16 : 20,
                "neutral"
            )
        })
        this.addButton(
            width / 2,
            LIST_BOTTOM - 40,
            BUTTON_W,
            BUTTON_H,
            "Back",
            true,
            () => this.back(),
            22,
            "neutral",
            "ui-icon-back"
        )
    }

    // ------------------------------------------------------------------------------------------
    // Storage, under the stock on the Shop tab

    // The storage bar and the fertilizer held, then a row per crop: how many are held, Sell 1,
    // Sell all and Compost (make one fertilizer).
    private showStorage(state: GameState): void {
        const { width } = this.scale
        const crops = this.data_.crops
        const full = isStorageFull(state)
        const crate = addIcon(this, "ui-icon-storage-crate", MARGIN + 30, STORAGE_Y, 60)
        const storage = full ? `${storageText(state)}  FULL` : storageText(state)
        const label = this.add.text(MARGIN + 70, STORAGE_Y - 14, storage, ink(21)).setOrigin(0, 0.5)
        const bar = new Bar(this, MARGIN + 70, STORAGE_Y + 14, 330, 16).set(
            storageFill(state),
            full ? ART.red : ART.green
        )
        const fertIcon = addIcon(this, "ui-icon-fertilizer", width - MARGIN - 200, STORAGE_Y, 44)
        const fert = this.add
            .text(width - MARGIN - 170, STORAGE_Y, `Fertilizer ${state.fertilizer}`, ink(21))
            .setOrigin(0, 0.5)
        this.parts.push(crate, label, bar, fertIcon, fert)

        const allowed = fertilizerAllowed(state)
        const listW = width - 2 * MARGIN
        const right = width - MARGIN - 12
        Object.keys(crops)
            .sort()
            .forEach((id, i) => {
                const crop = crops[id]
                const held = state.inventory[id] ?? 0
                const y = CROP_TOP + CROP_H / 2 + i * (CROP_H + CROP_GAP)
                const box = new Slice(this, "ui-card-parchment", width / 2, y, listW, CROP_H)
                const icon = addIcon(this, cropIcon(id), MARGIN + 38, y, 52)
                const name = this.add
                    .text(MARGIN + 74, y, `${cropName(crop)}\n${held} held`, body(17))
                    .setOrigin(0, 0.5)
                this.parts.push(box, icon, name)
                this.addButton(
                    right - 418,
                    y,
                    126,
                    54,
                    sellButtonText(state, crop, 1),
                    held > 0,
                    () => this.act({ type: "sellCrop", cropId: id, amount: 1 }),
                    14,
                    "yellow"
                )
                this.addButton(
                    right - 282,
                    y,
                    136,
                    54,
                    sellAllText(state, crop, held),
                    held > 0,
                    () => this.act({ type: "sellCrop", cropId: id, amount: held }),
                    14,
                    "yellow"
                )
                this.addButton(
                    right - 76,
                    y,
                    152,
                    54,
                    compostText(crop, allowed),
                    allowed && held >= crop.fertilizerCost,
                    () => this.act({ type: "makeFertilizer", cropId: id }),
                    14,
                    "blue"
                )
            })
    }

    // ------------------------------------------------------------------------------------------
    // Your upgrades section

    private showUpgrades(state: GameState): void {
        const { width } = this.scale
        if (state.upgrades.length === 0) {
            this.addText(width / 2, TOP + 60, "No upgrades yet", 24)
            return
        }
        const shown = this.rowsShown()
        const listW = width - 2 * MARGIN
        const sellW = 220
        state.upgrades.slice(this.scroll, this.scroll + shown).forEach((copy, row) => {
            const index = this.scroll + row
            const y = TOP + ROW_H / 2 + row * (ROW_H + ROW_GAP)
            const box = new Slice(this, "ui-card-parchment", MARGIN + listW / 2, y, listW, ROW_H)
            const strip = this.add
                .rectangle(MARGIN + 6, y, 10, ROW_H - 18, COLORS.tier[copy.tier])
                .setOrigin(0, 0.5)
            const icon = addIcon(this, upgradeIcon(copy.id), MARGIN + 52, y, 56)
            const def = UPGRADES.upgrades[copy.id]
            const name = this.add
                .text(
                    MARGIN + 92,
                    y,
                    `${ownedUpgradeText(copy)}\n${upgradeDescription(def, copy.tier)}`,
                    body(17, { lineSpacing: 2, wordWrap: { width: listW - sellW - 110 } })
                )
                .setOrigin(0, 0.5)
            this.parts.push(box, strip, icon, name)
            this.addButton(
                width - MARGIN - sellW / 2 - 10,
                y,
                sellW,
                ROW_H - 20,
                sellRefundText(state, index),
                canSell(state, index),
                () => this.act({ type: "sellUpgrade", index }),
                17,
                "yellow"
            )
        })
        // Scroll buttons, past what fits (the mouse wheel scrolls too).
        if (state.upgrades.length > shown) {
            const y = LIST_BOTTOM + 30
            this.addButton(
                width / 2 - 70,
                y,
                110,
                48,
                "▲",
                this.scroll > 0,
                () => this.scrollBy(-1),
                20,
                "neutral"
            )
            this.addButton(
                width / 2 + 70,
                y,
                110,
                44,
                "▼",
                this.scroll + shown < state.upgrades.length,
                () => this.scrollBy(1),
                20,
                "neutral"
            )
        }
    }

    // ------------------------------------------------------------------------------------------

    private addText(x: number, y: number, text: string, size: number): void {
        const t = this.add.text(x, y, text, ink(size, { align: "center" })).setOrigin(0.5)
        this.parts.push(t)
    }

    private addButton(
        x: number,
        y: number,
        w: number,
        h: number,
        text: string,
        enabled: boolean,
        onClick: () => void,
        fontSize = 20,
        style: ButtonStyle = "green",
        icon?: string
    ): Button {
        const b = new Button(this, x, y, w, h, text, onClick, {
            fontSize,
            style,
            icon,
            iconSize: Math.min(52, Math.round(h * 0.66))
        }).setEnabled(enabled)
        this.parts.push(b)
        return b
    }
}

export type { ShopData }
