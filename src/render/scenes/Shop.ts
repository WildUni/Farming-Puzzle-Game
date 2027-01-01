// The shop page: a scene launched over the Game scene while the shop is open (the clock is
// stopped). Drawn from the art pack: a wooden header with the coins held and a close button,
// yellow section tabs, parchment stock cards with a ribbon in the item's colour, and a green
// Back to farm button. The Game scene keeps the GameState, the tick loop and the action log; it
// hands this page a way to read the state and its act() function, so every move made here is
// checked by the sim and logged. Two tabs (UI plan, section 6): Shop (the 6 stock cards in 2 rows
// of 3, Restock, then storage: selling crops and making fertilizer) and Your upgrades (selling
// copies back). The storage rows, a targeted buy's targets and Your upgrades are scrolling
// lists (ScrollList), so any number of crops or copies fits. Landscape has no tabs: the stock is on
// the left half of a wide page over the shaded farm, storage and the upgrades on the right.
// See specs/ui.md.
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
    upgradeStatLines,
    shopPriceText,
    storageFill,
    storageText,
    targetText,
    targetTitle,
    upgradeDescription
} from "../format"
import { ART, COLORS, MARGIN, body, ink, light } from "../theme"
import { Bar, Slice, addIcon, cropIcon, powerUpIcon, upgradeIcon } from "../art"
import { H, W, isWide, placeColumn } from "../wide"
import { addShade } from "../views/shade"
import { largestFont } from "../views/fitText"
import { Button } from "../views/Button"
import type { ButtonStyle } from "../views/Button"
import { ScrollList } from "../views/ScrollList"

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
const WIDE_W = 1500 // the page in landscape, in two halves
const CLOSE_Y = 1210
const BUTTON_W = 220
const BUTTON_H = 66
const COLS = 3 // stock cards per row
const CARD_W = 220
const CARD_GAP = 12
const BUY_H = 46
const CROP_H = 70
const CROP_GAP = 8
const ROW_H = 88 // one owned copy in Your upgrades
const ROW_GAP = 8
const LIST_BOTTOM = CLOSE_Y - 56 // lists end above Back to farm
const TARGETS_TOP = TOP + 110
const TARGETS_BOTTOM = LIST_BOTTOM - 84 // above the targets' Back button

// Where the two layouts differ. `stockX` and `sideX` move the stock, and storage and the
// upgrades, off the page's middle.
const PORTRAIT = {
    stockX: 0,
    sideX: 0,
    stockTop: TOP + 8,
    cardH: 262,
    picture: { y: 68, size: 58 }, // from the card's top
    textY: 102,
    text: 18, // at most
    restockY: 786,
    storageY: 850, // the storage bar's line
    cropTop: 890, // the storage list's top
    cropBottom: LIST_BOTTOM,
    upgradesTop: TOP
}
const WIDE: typeof PORTRAIT = {
    stockX: -WIDE_W / 4,
    sideX: WIDE_W / 4,
    stockTop: 128,
    cardH: 404,
    picture: { y: 102, size: 112 },
    textY: 172,
    text: 22,
    restockY: 1002,
    storageY: 160,
    cropTop: 206,
    cropBottom: 522,
    upgradesTop: 604
}

// Ribbon colour on a stock card: the tier for an upgrade, purple for a power-up, red for a life.
const POWER_UP_BAND = ART.purple
const LIFE_BAND = ART.red
const STAT_COLOR = "#2f6b1f" // an upgrade's before → after line: dark green on parchment

export class Shop extends Scene {
    private data_!: ShopData
    private section: Section = "shop"
    private choosing: number | null = null // stock slot whose target is being chosen
    private wide = false
    private at = PORTRAIT
    private coins!: GameObjects.Text
    private cropList!: ScrollList // storage: a row per crop
    private targetList!: ScrollList // a targeted buy's targets
    private upgradeList!: ScrollList // Your upgrades: a row per owned copy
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
        this.parts = []
        this.built = null
    }

    create() {
        placeColumn(this, "run", () => this.scene.restart(this.data_))
        this.wide = isWide()
        this.at = this.wide ? WIDE : PORTRAIT
        const width = W
        // Covers the play screen and swallows its clicks.
        if (this.wide) addShade(this, 0, 0.55)
        const pageW = this.wide ? WIDE_W : W
        const [left, right] = [(W - pageW) / 2, (W + pageW) / 2]
        this.add.rectangle(left, 0, pageW, H, ART.page).setOrigin(0).setInteractive()

        // Header: Shop and the paused sign, the coins held, and a close button.
        new Slice(this, "ui-frame-wood", width / 2, HEADER_H / 2 - 8, pageW + 24, HEADER_H + 16)
        this.add.text(left + MARGIN + 4, TITLE_Y, "Shop", light(42, "#4a2a10")).setOrigin(0, 0.5)
        addIcon(this, "ui-icon-paused", left + MARGIN + 160, TITLE_Y - 2, 50)
        new Slice(this, "ui-button-yellow", right - 232, TITLE_Y, 190, 58)
        addIcon(this, "ui-icon-coin", right - 302, TITLE_Y, 42)
        this.coins = this.add.text(right - 216, TITLE_Y, "", ink(28)).setOrigin(0.5)
        const closeIcon = addIcon(this, "ui-icon-close", right - 52, TITLE_Y, 64)
        closeIcon.setInteractive({ useHandCursor: true }).on("pointerdown", () => this.close())

        const step = TAB_W + 12
        this.tabs = (this.wide ? [] : SECTIONS).map(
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
        const listW = width - 2 * MARGIN
        const { stockX, sideX, cropTop, cropBottom, upgradesTop } = this.at
        const area = (x: number, top: number, bottom: number) => ({
            left: MARGIN + x,
            top,
            width: listW,
            height: bottom - top
        })
        this.cropList = new ScrollList(this, area(sideX, cropTop, cropBottom))
        this.targetList = new ScrollList(this, area(stockX, TARGETS_TOP, TARGETS_BOTTOM))
        this.upgradeList = new ScrollList(this, area(sideX, upgradesTop, LIST_BOTTOM))
        if (this.wide) {
            this.add
                .text(sideX + MARGIN, upgradesTop - 32, "Your upgrades", ink(25))
                .setOrigin(0, 0.5)
        }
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
        this.upgradeList.scrollTo(0)
        this.refresh()
    }

    private back(): void {
        this.choosing = null
        this.refresh()
    }

    // Rebuilds the open section when anything it shows has changed.
    private refresh(): void {
        const state = this.state
        this.coins.setText(String(state.coins))
        this.tabs.forEach((b, i) => b.setSelected(SECTIONS[i][0] === this.section))
        const key = JSON.stringify([
            this.section,
            this.choosing,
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
        for (const list of [this.cropList, this.targetList, this.upgradeList]) list.clear()
        const shop = this.section === "shop" // always, in landscape
        if (shop) {
            if (this.choosing !== null) this.showTargets(state, this.choosing)
            else this.showStock(state)
        }
        // A target pick can fall back to the stock, so this follows what was drawn.
        const stock = shop && this.choosing === null
        const storage = this.wide || stock
        const upgrades = this.wide || !shop
        if (storage) this.showStorage(state)
        if (upgrades) this.showUpgrades(state)
        this.cropList.setVisible(storage)
        this.targetList.setVisible(shop && this.choosing !== null)
        this.upgradeList.setVisible(upgrades)
    }

    // ------------------------------------------------------------------------------------------
    // Shop section

    // The stock cards, COLS to a row in slot order (upgrades, then power-ups, then the life),
    // then Restock and the progress to the next free restock.
    private showStock(state: GameState): void {
        const { stockX, stockTop, cardH, restockY } = this.at
        const stock = state.shop.stock ?? []
        const step = CARD_W + CARD_GAP
        stock.forEach((_, slot) => {
            const row = Math.floor(slot / COLS)
            const inRow = Math.min(COLS, stock.length - row * COLS)
            const x = stockX + W / 2 + ((slot % COLS) - (inRow - 1) / 2) * step
            const y = stockTop + cardH / 2 + row * (cardH + CARD_GAP)
            this.card(state, slot, x, y)
        })

        this.addButton(
            stockX + MARGIN + 160,
            restockY,
            300,
            64,
            restockText(state).replace("\n", " · "),
            canRestock(state),
            () => this.act({ type: "restockShop" }),
            20,
            "green",
            "ui-icon-restock"
        )
        this.addText(stockX + W - MARGIN - 170, restockY, freeRestockText(state), 19)
    }

    // One stock card centred at (x, y): the ribbon, the picture, the text and its Buy button.
    private card(state: GameState, slot: number, x: number, y: number): void {
        const item = state.shop.stock![slot]
        const { cardH: h, picture: pic, textY, text: textSize } = this.at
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
        // The ribbon carries the item's name (its colour already tells the tier); the rest of the
        // text goes under the picture, an upgrade's before → after line in green.
        const [name, ...rest] = shopItemText(state, slot).split("\n")
        const statLines =
            item.kind === "upgrade"
                ? upgradeStatLines(UPGRADES.upgrades[item.id], item.tier, state.upgrades)
                : []
        const title = this.add
            .text(x, top + 22, name, light(16, "#3b2410"))
            .setOrigin(0.5)
            .setAlpha(faded)
        title.setScale(Math.min(1, (CARD_W - 40) / Math.max(1, title.width)))
        const icon = addIcon(this, picture, x, top + pic.y, pic.size).setAlpha(faded)
        // Description first, then the stat line, then the rest (copy count, FAKE, Power-up).
        const style = body(14, {
            align: "center",
            lineSpacing: 1,
            wordWrap: { width: CARD_W - 20 }
        })
        const label = this.add
            .text(x, top + textY, rest[0] ?? "", style)
            .setOrigin(0.5, 0)
            .setAlpha(faded)
        const stats = this.add
            .text(
                x,
                label.y, // placed with its size, below
                statLines.join("\n"),
                ink(14, { align: "center", color: STAT_COLOR, wordWrap: { width: CARD_W - 16 } })
            )
            .setOrigin(0.5, 0)
            .setAlpha(faded)
        const tail = this.add
            .text(
                x,
                label.y,
                rest
                    .slice(1)
                    .filter((l) => !statLines.includes(l))
                    .join("\n"),
                style
            )
            .setOrigin(0.5, 0)
            .setAlpha(faded)
        // As big as fits between the picture and the button.
        largestFont(textSize, 14, (size) => {
            for (const text of [label, stats, tail]) text.setFontSize(size)
            stats.setY(label.y + label.height + 2)
            tail.setY(stats.y + (statLines.length > 0 ? stats.height + 2 : 0))
            const used = tail.text === "" ? tail.y : tail.y + tail.height
            return used <= y + h / 2 - BUY_H - 14
        })
        this.parts.push(card, ribbon, title, icon, label, stats, tail)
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
        const cx = this.at.stockX + W / 2
        const item = state.shop.stock![slot]
        if (item.kind !== "upgrade" || item.sold) {
            this.choosing = null
            this.showStock(state)
            return
        }
        const def = UPGRADES.upgrades[item.id]
        const promote = def.kind === "instant"
        this.addText(cx, TOP + 60, promote ? "Choose an upgrade to promote" : targetTitle(def), 30)
        const crops = this.data_.crops
        const targets = buyTargets(state, slot, crops).filter((t) => canBuy(state, slot, t, crops))
        const cols = 3
        const w = promote ? 210 : 160
        const stepX = w + 14
        const rowStep = BUTTON_H + 14
        const list = this.targetList
        targets.forEach((target: UpgradeTarget, i) => {
            const n = Math.min(cols, targets.length)
            const x = cx - ((n - 1) * stepX) / 2 + (i % cols) * stepX
            const y = 10 + BUTTON_H / 2 + Math.floor(i / cols) * rowStep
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
                "neutral",
                undefined,
                list
            )
        })
        list.setContentHeight(20 + Math.ceil(targets.length / cols) * rowStep)
        this.addButton(
            cx,
            TARGETS_BOTTOM + 44,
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
        const left = this.at.sideX + MARGIN
        const end = this.at.sideX + W - MARGIN
        const { storageY } = this.at
        const crops = this.data_.crops
        const full = isStorageFull(state)
        const crate = addIcon(this, "ui-icon-storage-crate", left + 30, storageY, 60)
        const storage = full ? `${storageText(state)}  FULL` : storageText(state)
        const label = this.add.text(left + 70, storageY - 14, storage, ink(21)).setOrigin(0, 0.5)
        const bar = new Bar(this, left + 70, storageY + 14, 330, 16).set(
            storageFill(state),
            full ? ART.red : ART.green
        )
        const fertIcon = addIcon(this, "ui-icon-fertilizer", end - 200, storageY, 44)
        const fert = this.add
            .text(end - 170, storageY, `Fertilizer ${state.fertilizer}`, ink(21))
            .setOrigin(0, 0.5)
        this.parts.push(crate, label, bar, fertIcon, fert)

        const allowed = fertilizerAllowed(state)
        const list = this.cropList
        // Room on the right for the list's scroll bar.
        const listW = end - left - 14
        const right = left + listW - 12
        const ids = Object.keys(crops).sort()
        ids.forEach((id, i) => {
            const crop = crops[id]
            const held = state.inventory[id] ?? 0
            const y = CROP_H / 2 + i * (CROP_H + CROP_GAP)
            const box = new Slice(this, "ui-card-parchment", left + listW / 2, y, listW, CROP_H)
            const icon = addIcon(this, cropIcon(id), left + 38, y, 52)
            const name = this.add
                .text(left + 74, y, `${cropName(crop)}\n${held} held`, body(17))
                .setOrigin(0, 0.5)
            list.add(box, icon, name)
            this.addButton(
                right - 418,
                y,
                126,
                54,
                sellButtonText(state, crop, 1),
                held > 0,
                () => this.act({ type: "sellCrop", cropId: id, amount: 1 }),
                14,
                "yellow",
                undefined,
                list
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
                "yellow",
                undefined,
                list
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
                "blue",
                undefined,
                list
            )
        })
        list.setContentHeight(ids.length * (CROP_H + CROP_GAP) - CROP_GAP)
    }

    // ------------------------------------------------------------------------------------------
    // Your upgrades section

    private showUpgrades(state: GameState): void {
        const left = this.at.sideX + MARGIN
        if (state.upgrades.length === 0) {
            this.addText(this.at.sideX + W / 2, this.at.upgradesTop + 60, "No upgrades yet", 24)
            return
        }
        const list = this.upgradeList
        // Room on the right for the list's scroll bar.
        const listW = W - 2 * MARGIN - 14
        const sellW = 220
        state.upgrades.forEach((copy, index) => {
            const y = ROW_H / 2 + index * (ROW_H + ROW_GAP)
            const box = new Slice(this, "ui-card-parchment", left + listW / 2, y, listW, ROW_H)
            const strip = this.add
                .rectangle(left + 6, y, 10, ROW_H - 18, COLORS.tier[copy.tier])
                .setOrigin(0, 0.5)
            const icon = addIcon(this, upgradeIcon(copy.id), left + 52, y, 56)
            const def = UPGRADES.upgrades[copy.id]
            const name = this.add
                .text(
                    left + 92,
                    y,
                    `${ownedUpgradeText(copy)}\n${upgradeDescription(def, copy.tier)}`,
                    body(17, { lineSpacing: 2, wordWrap: { width: listW - sellW - 110 } })
                )
                .setOrigin(0, 0.5)
            list.add(box, strip, icon, name)
            this.addButton(
                left + listW - sellW / 2 - 10,
                y,
                sellW,
                ROW_H - 20,
                sellRefundText(state, index),
                canSell(state, index),
                () => this.act({ type: "sellUpgrade", index }),
                17,
                "yellow",
                undefined,
                list
            )
        })
        list.setContentHeight(state.upgrades.length * (ROW_H + ROW_GAP) - ROW_GAP)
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
        icon?: string,
        list?: ScrollList // a button in a list: y is from the list's top, and it is the list's
    ): Button {
        const click = list === undefined ? onClick : list.tap(onClick)
        const b = new Button(this, x, y, w, h, text, click, {
            fontSize,
            style,
            icon,
            iconSize: Math.min(52, Math.round(h * 0.66))
        }).setEnabled(enabled)
        if (list === undefined) this.parts.push(b)
        else list.addButton(b)
        return b
    }
}

export type { ShopData }
