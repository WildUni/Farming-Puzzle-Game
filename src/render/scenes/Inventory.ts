// The Inventory page, a hub tab (UI plan, section 3), in the shared hub page frame. Two tabs
// on the board: Crops and Power-ups. Each crop row shows the crop, its level and XP, and its
// skins as slots (the default first; equipping asks first). Tapping a crop's picture opens the
// crop's details: its stats in a Classic and a Standard run, what its level does, and the Level up
// button that spends meta currency. Power-ups are cards, 3 to a row, Lasting then Instant,
// owned ones only; tapping one opens its details. Both tabs are scrolling lists (ScrollList).
// In portrait the details are a pop-up. In landscape they are always open on a second board, for
// the row or card with the yellow ring, and the crop's skins are there instead of in its row.
// A crop with more skins than fit in a row shows a "+N" slot that opens all its skins in a
// pop-up. Skin and power-up ownership is hard-coded (placeholders.ts) until saves track it.
// See specs/ui.md.
import { Scene, TintModes } from "phaser"
import type { GameObjects } from "phaser"
import type { Crop, CropTable, PowerUpDef } from "../../sim/types"
import { POWER_UPS } from "../../sim/powerups"
import {
    COMING_SOON_TEXT,
    INVENTORY_SECTIONS,
    LEVEL_UP_SHORT_TEXT,
    OFFLINE_TEXT,
    NO_POWER_UPS_TEXT,
    cropLevelText,
    cropName,
    cropRunStats,
    cropXpText,
    equipSkinText,
    levelBonusText,
    levelUpText,
    powerUpButtonText,
    skinRow
} from "../format"
import { cropProgress, levelUpCrop } from "../../app/saves"
import type { Online } from "../../app/online"
import { online, watchOnline, watchScene } from "../online"
import { xpToNext } from "../../sim/crop_levels"
import { getSave, putSave } from "../saves"
import { CROP_TRADEOFFS, LOCKED_CROPS, OWNED_POWER_UPS, SKINS } from "../placeholders"
import type { LockedCrop, SkinInfo } from "../placeholders"
import { Slice, addIcon, cropIcon, powerUpIcon } from "../art"
import { ART, body, ink, light } from "../theme"
import { Button } from "../views/Button"
import { BoardTabs } from "../views/BoardTabs"
import { DetailPane } from "../views/DetailPane"
import type { DetailSurface } from "../views/DetailPane"
import { addPageFrame, addToast, contentArea } from "../views/HubTabBar"
import { isWide } from "../wide"
import { Popup } from "../views/Popup"
import { ScrollList } from "../views/ScrollList"
import { slideIn } from "../views/slide"
import { addTutorial } from "../views/TutorialView"

type Section = (typeof INVENTORY_SECTIONS)[number]

const TABS_H = 86 // the tabs at the top of the board, and the gap under them
const ROW_H = 172
const ROW_GAP = 12
const INSET = 136 // the cream square behind a crop's picture
const SLOT = 58
const SLOT_GAP = 10
const BAR_ROOM = 14 // the lists' scroll bar on the right
const POPUP_SLOT = 96 // a skin in the all-skins pop-up
const CARD_GAP = 12
const CARD_H = 172
const SILHOUETTE = 0x2a1a0c
const SPARKLES = 10 // on a level up

// Palette from the Art Specs (sampled from the hub reference).
const COLORS = {
    inset: 0xf0dcb2,
    slot: 0xfef0d3,
    slotLine: 0xb2774d,
    locked: 0xcfb0ab,
    equipped: 0xf9d028,
    line: 0x8b5a2b
}

type MenuData = { mode?: unknown; standard?: unknown }
type CropDetailParts = { picture: GameObjects.Image; pops: GameObjects.Text[] }

// Where a crop's details go: on a 640 x 760 pop-up, or the landscape page's right board.
type Line = { x: number; y: number; font: number; originX: number }
type DetailLayout = {
    picture: { x: number; y: number; size: number; inset: number } // inset 0: no cream square
    name: Line
    level: Line
    bar: { x: number; w: number }
    table: { top: number; cols: [number, number, number]; row: number; font: number }
    line: { left: number; right: number }
    bonus: Line
    tradeoff: Line
    skins: { x: number; top: number; size: number; gap: number } | null // null: in the crop's row
    button: { x: number; y: number; w: number; h: number; font: number }
}
const POPUP_LAYOUT: DetailLayout = {
    picture: { x: 360, y: 360, size: 120, inset: 0 },
    name: { x: 360, y: 446, font: 36, originX: 0.5 },
    level: { x: 100, y: 500, font: 22, originX: 0 },
    bar: { x: 220, w: 400 },
    table: { top: 550, cols: [100, 370, 540], row: 42, font: 22 },
    line: { left: 90, right: 630 },
    bonus: { x: 360, y: 800, font: 20, originX: 0.5 },
    tradeoff: { x: 360, y: 840, font: 19, originX: 0.5 },
    skins: null,
    button: { x: 360, y: 930, w: 360, h: 70, font: 24 }
}
const WIDE_LAYOUT: DetailLayout = {
    picture: { x: 450, y: 312, size: 176, inset: 220 },
    name: { x: 596, y: 236, font: 44, originX: 0 },
    level: { x: 596, y: 302, font: 24, originX: 0 },
    bar: { x: 720, w: 420 },
    table: { top: 462, cols: [350, 780, 1020], row: 50, font: 26 },
    line: { left: 340, right: 1140 },
    bonus: { x: 596, y: 354, font: 22, originX: 0 },
    tradeoff: { x: 596, y: 394, font: 21, originX: 0 },
    skins: { x: 340, top: 796, size: 110, gap: 26 },
    button: { x: 740, y: 1096, w: 420, h: 92, font: 32 }
}

// The lists' board: its content's edges, and the rows' inside it, clear of the scroll bar.
function listArea() {
    const area = contentArea("inventory", "left")
    const listRight = area.right - BAR_ROOM
    const listCx = (area.left + listRight) / 2
    return { ...area, listRight, listCx, listW: listRight - area.left }
}

export class Inventory extends Scene {
    private menuData: MenuData
    private levelling = false // waiting for a connection to level a crop up
    private at: ReturnType<typeof listArea>
    private pane: DetailPane | null = null // landscape: the right board
    private section: Section
    private pickedCrop: string // the ones on the right board
    private pickedPowerUp: string | null
    private cropDetail: {
        surface: DetailSurface
        crop: Crop
        redraw: () => CropDetailParts
    } | null
    private shownProgress: string // the crops' levels and XP as drawn
    private refreshFrame: () => void
    private sections: Record<Section, ScrollList>
    private tabs: BoardTabs<Section>
    private list: ScrollList // the tab being built
    private rowButtons: Button[] = [] // made while building a row, added on top of it
    private showToast: (text: string) => void
    private crops: CropTable

    constructor() {
        super("Inventory")
    }

    // Keeps what the hub handed over (its selected mode) to hand back when leaving.
    init(data: MenuData) {
        this.menuData = data ?? {}
        this.levelling = false
        this.cropDetail = null
    }

    create() {
        this.refreshFrame = addPageFrame(this, "inventory", () => this.menuData).refresh
        this.showToast = addToast(this)

        this.crops = this.registry.get("crops") as CropTable
        this.at = listArea()
        this.pane = isWide() ? new DetailPane(this) : null
        this.pickedCrop = Object.keys(this.crops)[0]
        this.pickedPowerUp = this.ownedPowerUps()[0]?.id ?? null
        const { left, width, cx, top, bottom } = this.at
        const tabsY = top + 34
        const listTop = top + TABS_H
        const area = {
            left,
            top: listTop,
            width,
            height: bottom - listTop
        }
        this.sections = {
            Crops: new ScrollList(this, area),
            "Power-ups": new ScrollList(this, area)
        }
        this.addCrops(Object.values(this.crops))
        this.addPowerUps()
        this.tabs = new BoardTabs(this, INVENTORY_SECTIONS, cx, tabsY, width, (section) =>
            this.show(section)
        )
        this.show("Crops")

        // Also when the server refuses a level-up, or adds a finished run's XP.
        watchOnline(this, () => this.refreshCrops())

        addTutorial(
            this,
            "inventory",
            {
                crop: { left: left - 4, top: listTop - 4, w: this.at.listW + 8, h: ROW_H + 8 },
                tabs: { left: left - 4, top: tabsY - 38, w: width + 8, h: 76 }
            },
            () => this.menuData
        )
    }

    private show(section: Section): void {
        for (const [name, list] of Object.entries(this.sections)) list.setVisible(name === section)
        slideIn(this, [this.sections[section].content], this.tabs.select(section))
        this.section = section
        this.drawPane()
    }

    // Landscape: shows what is picked in the open tab on the right board.
    private drawPane(): void {
        const { pane } = this
        if (pane === null) return
        this.cropDetail = null
        pane.clear()
        if (this.section === "Crops") this.showCrop(pane, this.crops[this.pickedCrop], WIDE_LAYOUT)
        else if (this.pickedPowerUp !== null) {
            this.drawPowerUp(pane, POWER_UPS.powerUps[this.pickedPowerUp], 740, 300, 1.5)
        }
    }

    // A tap on a crop or a power-up: its pop-up, or in landscape the right board.
    private pickCrop(crop: Crop): void {
        if (this.pane === null) {
            this.showCrop(new Popup(this, 640, 760), crop, POPUP_LAYOUT)
            return
        }
        this.pickedCrop = crop.id
        this.addCrops(Object.values(this.crops))
        this.drawPane()
    }

    private pickPowerUp(def: PowerUpDef): void {
        if (this.pane === null) {
            this.drawPowerUp(new Popup(this, 560, 460), def, 360, 510, 1)
            return
        }
        this.pickedPowerUp = def.id
        this.addPowerUps()
        this.drawPane()
    }

    // The yellow ring around what the right board shows.
    private pickedRing(x: number, y: number, w: number, h: number): GameObjects.Graphics {
        const g = this.add.graphics()
        g.lineStyle(6, COLORS.equipped, 1)
        return g.strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, 16)
    }

    // A button in the tab being built; y is from the list's top. It clicks on release, unless
    // the press scrolled the list.
    private tabButton(...args: ConstructorParameters<typeof Button>): Button {
        const [scene, x, y, w, h, text, onClick, options] = args
        const b = new Button(scene, x, y, w, h, text, this.list.tap(onClick), options)
        this.rowButtons.push(b)
        return b
    }

    // Adds a row's objects to the tab being built, then the buttons made for it on top.
    private addRow(objects: GameObjects.GameObject[]): void {
        this.list.add(...objects)
        for (const b of this.rowButtons) this.list.addButton(b)
        this.rowButtons = []
    }

    // A tap zone in the tab being built (y from the list's top).
    private tapZone(x: number, y: number, w: number, h: number, onTap: () => void, hand = true) {
        return this.add
            .zone(x, y, w, h)
            .setInteractive({ useHandCursor: hand })
            .on("pointerdown", this.list.tap(onTap))
    }

    // ------------------------------------------------------------------------------------------
    // Crops: one row per crop, the unlocked crops first, then the locked ones as silhouettes.

    private addCrops(crops: Crop[]): void {
        this.list = this.sections.Crops
        this.list.clear()
        this.shownProgress = JSON.stringify(getSave(this).crops)
        const top = (i: number) => i * (ROW_H + ROW_GAP)
        crops.forEach((crop, i) => this.addRow(this.cropRow(crop, top(i))))
        LOCKED_CROPS.forEach((locked, j) => {
            this.addRow(this.lockedCropRow(locked, top(crops.length + j)))
        })
        this.list.setContentHeight(top(crops.length + LOCKED_CROPS.length) - ROW_GAP)
    }

    // The crop on a cream square (tap it for the crop pop-up), its name, its level with an XP
    // bar, and in portrait its skins as slots. In landscape the whole row can be tapped.
    private cropRow(crop: Crop, top: number): GameObjects.GameObject[] {
        const progress = cropProgress(getSave(this), crop.id)
        const cy = top + ROW_H / 2
        const objects: GameObjects.GameObject[] = [
            new Slice(this, "ui-card-parchment", this.at.listCx, cy, this.at.listW, ROW_H),
            ...this.cropPicture(crop.id, cy, false)
        ]
        const { left, listRight, listCx, listW } = this.at
        const x = left + 32 + INSET
        const wide = this.pane !== null
        const [nameY, levelY] = wide ? [top + 36, top + 108] : [top + 20, top + 72]
        objects.push(
            this.add.text(x, nameY, cropName(crop), ink(30)),
            this.add.text(x, levelY, cropLevelText(progress), ink(20)).setOrigin(0, 0.5),
            ...this.xpBar(progress, x + 104, levelY, listRight - 20 - x - 104)
        )
        const pick = () => this.pickCrop(crop)
        if (wide) {
            if (crop.id === this.pickedCrop) {
                objects.push(this.pickedRing(left, top, listW, ROW_H))
            }
            objects.push(this.tapZone(listCx, cy, listW, ROW_H, pick))
        } else {
            objects.push(this.tapZone(left + 16 + INSET / 2, cy, INSET, INSET, pick))
            objects.push(...this.skinSlots(crop, x, top + 100))
        }
        return objects
    }

    // A dark silhouette, the name and the unlock button. Unlocking isn't built yet.
    private lockedCropRow(locked: LockedCrop, top: number): GameObjects.GameObject[] {
        const cy = top + ROW_H / 2
        const x = this.at.left + 32 + INSET
        const objects: GameObjects.GameObject[] = [
            new Slice(this, "ui-card-parchment", this.at.listCx, cy, this.at.listW, ROW_H),
            ...this.cropPicture(locked.id, cy, true),
            this.add.text(x, top + 20, locked.name, ink(30)),
            addIcon(this, "ui-icon-lock", x + 20, top + 120, 40)
        ]
        this.tabButton(
            this,
            x + 200,
            top + 120,
            300,
            52,
            `Unlock for ${locked.points} points`,
            () => this.showToast(COMING_SOON_TEXT),
            { style: "yellow", fontSize: 18 }
        )
        return objects
    }

    // The crop out of the ground (its crop-bar picture) on a cream square, with a sparkle at
    // its top-left; a dark silhouette when locked.
    private cropPicture(cropId: string, cy: number, silhouette: boolean): GameObjects.GameObject[] {
        const cx = this.at.left + 16 + INSET / 2
        const inset = new Slice(this, "ui-card-parchment", cx, cy, INSET, INSET).setTint(
            COLORS.inset
        )
        const crop = addIcon(this, cropIcon(cropId, true), cx, cy, INSET - 24)
        if (silhouette) crop.setTint(SILHOUETTE).setTintMode(TintModes.FILL).setAlpha(0.8)
        const sparkle = this.add.graphics()
        sparkle.lineStyle(4, ART.yellow, 1)
        const sx = cx - INSET / 2 + 16
        const sy = cy - INSET / 2 + 16
        for (const [dx, dy] of [
            [-10, -2],
            [-6, -9],
            [2, -12]
        ]) {
            sparkle.lineBetween(sx, sy, sx + dx, sy + dy)
        }
        return [inset, crop, sparkle]
    }

    // XP toward the next level: a bar with the numbers on it, full at the max level.
    private xpBar(
        progress: { level: number; xp: number },
        x: number,
        y: number,
        w: number
    ): GameObjects.GameObject[] {
        const need = xpToNext(progress.level)
        const share = need === null ? 1 : Math.min(1, progress.xp / need)
        const h = 24
        const g = this.add.graphics()
        g.fillStyle(0x6b3f1a, 0.25)
        g.fillRoundedRect(x, y - h / 2, w, h, h / 2)
        if (share > 0) {
            g.fillStyle(ART.green, 1)
            g.fillRoundedRect(x, y - h / 2, Math.max(h, w * share), h, h / 2)
        }
        g.lineStyle(2, COLORS.line, 1)
        g.strokeRoundedRect(x, y - h / 2, w, h, h / 2)
        const text = this.add.text(x + w / 2, y, cropXpText(progress), ink(14)).setOrigin(0.5)
        return [g, text]
    }

    // The crop's skins as slots, the default first. The equipped one has a yellow border; an
    // owned one is a plain slot (tap to equip, after a confirm); one not owned is greyed out
    // with a padlock (tap to see where to get it). With more than fit, the last slot reads "+N"
    // and opens every skin in a pop-up. With only the default skin, a link to the Store sits
    // beside it.
    private skinSlots(crop: Crop, x: number, top: number): GameObjects.GameObject[] {
        const skins = SKINS[crop.id] ?? []
        const objects: GameObjects.GameObject[] = []
        const fit = Math.floor((this.at.listRight - 20 - x + SLOT_GAP) / (SLOT + SLOT_GAP))
        const { shown, more } = skinRow(skins.length, fit)
        skins.slice(0, shown).forEach((skin, i) => {
            const sx = x + i * (SLOT + SLOT_GAP)
            objects.push(...this.skinSlot(crop, skin, sx, top, SLOT))
        })
        if (more > 0)
            objects.push(...this.moreSkinsSlot(crop, x + shown * (SLOT + SLOT_GAP), top, more))
        if (skins.length <= 1) {
            this.tabButton(
                this,
                x + SLOT + SLOT_GAP + 150,
                top + SLOT / 2,
                290,
                50,
                "Get more in the store",
                () => this.scene.start("Store", this.menuData),
                { style: "yellow", fontSize: 17, icon: "ui-tab-store", iconSize: 34 }
            )
        }
        return objects
    }

    // One skin slot, size x size with its top-left at (x, top). `onTap` wraps the tap (the
    // list's tap() on the page). Returns its objects, the tap zone last.
    private skinSlot(
        crop: Crop,
        skin: SkinInfo,
        x: number,
        top: number,
        size: number,
        wrap: (fn: () => void) => () => void = (fn) => this.list.tap(fn)
    ): GameObjects.GameObject[] {
        const g = this.add.graphics()
        g.fillStyle(skin.owned ? COLORS.slot : COLORS.locked, 1)
        g.fillRoundedRect(x, top, size, size, 10)
        g.lineStyle(3, COLORS.slotLine, 1)
        g.strokeRoundedRect(x, top, size, size, 10)
        if (skin.equipped) {
            g.lineStyle(5, COLORS.equipped, 1)
            g.strokeRoundedRect(x - 3, top - 3, size + 6, size + 6, 12)
        }
        const key = skin.art === null ? cropIcon(crop.id) : `${skin.art}-icon`
        const picture = addIcon(this, key, x + size / 2, top + size / 2, size - 14)
        const objects: GameObjects.GameObject[] = [g, picture]
        if (!skin.owned) {
            picture.setAlpha(0.45)
            objects.push(addIcon(this, "ui-icon-lock", x + size - 12, top + size - 12, 26))
        }
        const zone = this.add
            .zone(x + size / 2, top + size / 2, size, size)
            .setInteractive({ useHandCursor: !skin.equipped })
            .on(
                "pointerdown",
                wrap(() => this.tapSkin(crop, skin))
            )
        objects.push(zone)
        return objects
    }

    // The last slot of a full row: "+N" more skins; tapping it opens them all.
    private moreSkinsSlot(
        crop: Crop,
        x: number,
        top: number,
        more: number,
        size = SLOT,
        wrap: (fn: () => void) => () => void = (fn) => this.list.tap(fn)
    ): GameObjects.GameObject[] {
        const g = this.add.graphics()
        g.fillStyle(COLORS.slot, 1)
        g.fillRoundedRect(x, top, size, size, 10)
        g.lineStyle(3, COLORS.slotLine, 1)
        g.strokeRoundedRect(x, top, size, size, 10)
        const [cx, cy] = [x + size / 2, top + size / 2]
        const label = this.add.text(cx, cy, `+${more}`, ink(size * 0.38)).setOrigin(0.5)
        const zone = this.add
            .zone(cx, cy, size, size)
            .setInteractive({ useHandCursor: true })
            .on(
                "pointerdown",
                wrap(() => this.openSkinsPopup(crop))
            )
        return [g, label, zone]
    }

    // Every skin of a crop, 4 to a row with its name under it, in a list that scrolls.
    private openSkinsPopup(crop: Crop): void {
        const skins = SKINS[crop.id] ?? []
        const popup = new Popup(this, 620, 760)
        const { cx, left, top } = popup
        popup.add(this.add.text(cx, top + 60, `${cropName(crop)} skins`, ink(32)).setOrigin(0.5))
        const list = popup.addList({ left: left + 30, top: top + 110, width: 560, height: 610 })
        const cols = 4
        const cellW = (list.width - BAR_ROOM) / cols
        const cellH = POPUP_SLOT + 52
        skins.forEach((skin, i) => {
            const x = list.left + (i % cols) * cellW + (cellW - POPUP_SLOT) / 2
            const y = Math.floor(i / cols) * cellH + 8
            const slot = this.skinSlot(crop, skin, x, y, POPUP_SLOT, (fn) => list.tap(fn))
            const name = this.add
                .text(x + POPUP_SLOT / 2, y + POPUP_SLOT + 20, skin.name, ink(17))
                .setOrigin(0.5)
            list.add(...slot, name)
        })
        list.setContentHeight(Math.ceil(skins.length / cols) * cellH)
    }

    private tapSkin(crop: Crop, skin: SkinInfo): void {
        if (skin.equipped) return
        if (!skin.owned) {
            this.showToast(`${skin.name} ${crop.id}: ${skin.source}`)
            return
        }
        // Owned but not equipped: ask first, so a skin is never equipped by accident.
        const popup = new Popup(this, 520, 300)
        popup.add(
            this.add
                .text(popup.cx, popup.top + 90, equipSkinText(skin.name, crop), ink(28))
                .setOrigin(0.5)
        )
        popup.addButton(
            this,
            popup.cx - 110,
            popup.top + 200,
            180,
            64,
            "Cancel",
            () => popup.close(),
            { style: "neutral", fontSize: 24 }
        )
        popup.addButton(
            this,
            popup.cx + 110,
            popup.top + 200,
            180,
            64,
            "Equip",
            () => {
                popup.close()
                this.showToast(COMING_SOON_TEXT)
            },
            { style: "green", fontSize: 26 }
        )
    }

    // ------------------------------------------------------------------------------------------
    // A crop's details: the crop, its level and XP, its stats in a Classic run (with its level
    // bonus) beside a Standard run (base values), what the level does, its tradeoff line and the
    // Level up button.

    private showCrop(surface: DetailSurface, crop: Crop, at: DetailLayout): void {
        const redraw = () => {
            surface.clear()
            return this.drawCrop(surface, crop, at)
        }
        redraw()
        this.cropDetail = { surface, crop, redraw }
    }

    private drawCrop(surface: DetailSurface, crop: Crop, at: DetailLayout): CropDetailParts {
        const progress = cropProgress(getSave(this), crop.id)
        const text = ({ x, y, originX }: Line, words: string, style: ReturnType<typeof ink>) =>
            surface.add(this.add.text(x, y, words, style).setOrigin(originX, 0.5))
        const { x, y, size, inset } = at.picture
        if (inset > 0) {
            surface.add(
                new Slice(this, "ui-card-parchment", x, y, inset, inset).setTint(COLORS.inset)
            )
        }
        const picture = surface.add(addIcon(this, cropIcon(crop.id, true), x, y, size))
        text(at.name, cropName(crop), ink(at.name.font))
        const level = text(at.level, cropLevelText(progress), ink(at.level.font))
        const pops: GameObjects.Text[] = [level] // what a level up changes
        for (const o of this.xpBar(progress, at.bar.x, at.level.y, at.bar.w)) surface.add(o)

        // The stat table: a label column, then Classic and Standard.
        const { top, cols, row, font } = at.table
        const cell = (x: number, y: number, words: string) =>
            surface.add(this.add.text(x, y, words, ink(font)).setOrigin(0.5))
        cell(cols[1], top + font * 0.7, "Classic")
        cell(cols[2], top + font * 0.7, "Standard")
        cropRunStats(crop, progress.level).forEach((stat, i) => {
            const y = top + font + row * (i + 0.8)
            surface.add(this.add.text(cols[0], y, stat.label, body(font - 2)).setOrigin(0, 0.5))
            pops.push(cell(cols[1], y, stat.classic))
            cell(cols[2], y, stat.standard)
        })
        const line = this.add.graphics()
        line.lineStyle(2, COLORS.line, 0.35)
        line.lineBetween(at.line.left, top + font + 12, at.line.right, top + font + 12)
        surface.add(line)

        const { bonus, tradeoff, button } = at
        text(bonus, levelBonusText(progress.level), body(bonus.font, { color: "#2f6b1f" }))
        text(tradeoff, CROP_TRADEOFFS[crop.id] ?? "", body(tradeoff.font, { fontStyle: "italic" }))
        if (at.skins !== null) this.drawSkins(surface, crop, at.skins)
        const maxed = xpToNext(progress.level) === null
        surface.addButton(
            this,
            button.x,
            button.y,
            button.w,
            button.h,
            levelUpText(progress),
            () => this.levelUp(crop.id),
            {
                style: maxed ? "neutral" : "yellow",
                fontSize: button.font,
                icon: maxed ? undefined : "ui-icon-meta",
                iconSize: 40
            }
        )
        return { picture, pops }
    }

    // Landscape: the crop's skins with their names under them, the same slots as in a portrait row.
    private drawSkins(
        surface: DetailSurface,
        crop: Crop,
        { x, top, size, gap }: NonNullable<DetailLayout["skins"]>
    ): void {
        const skins = SKINS[crop.id] ?? []
        const tap = (fn: () => void) => fn
        surface.add(this.add.text(x, top - 36, "Skins", ink(26)).setOrigin(0, 0.5))
        const { shown, more } = skinRow(skins.length, 6)
        skins.slice(0, shown).forEach((skin, i) => {
            const sx = x + i * (size + gap)
            for (const o of this.skinSlot(crop, skin, sx, top, size, tap)) surface.add(o)
            const wrap = { align: "center", wordWrap: { width: size + gap - 6 } }
            surface.add(
                this.add
                    .text(sx + size / 2, top + size + 10, skin.name, ink(17, wrap))
                    .setOrigin(0.5, 0)
            )
        })
        if (more > 0) {
            const sx = x + shown * (size + gap)
            for (const o of this.moreSkinsSlot(crop, sx, top, more, size, tap)) surface.add(o)
        }
        if (skins.length <= 1) {
            surface.addButton(
                this,
                x + size + gap + 180,
                top + size / 2,
                360,
                62,
                "Get more in the store",
                () => this.scene.start("Store", this.menuData),
                { style: "yellow", fontSize: 21, icon: "ui-tab-store", iconSize: 42 }
            )
        }
    }

    // Draws the crops' levels again, and the open crop's details, if they changed.
    private refreshCrops(): CropDetailParts | null {
        if (JSON.stringify(getSave(this).crops) === this.shownProgress) return null
        this.addCrops(Object.values(this.crops))
        return this.cropDetail?.surface.isOpen ? this.cropDetail.redraw() : null
    }

    // Buys the crop's next level with meta currency. It shows at once: an online player's is
    // confirmed by the server afterwards, and taken back with a message if that fails.
    private levelUp(cropId: string): void {
        const save = getSave(this)
        const { level } = cropProgress(save, cropId)
        if (xpToNext(level) === null) return
        if (online !== null && online.linked) void this.levelUpOnline(online, cropId, level)
        else {
            const next = levelUpCrop(save, cropId)
            if (next === null) {
                this.showToast(LEVEL_UP_SHORT_TEXT)
                return
            }
            putSave(this, next)
            this.refreshFrame()
            this.refreshCrops()
            this.celebrate(cropId, level)
        }
    }

    private async levelUpOnline(server: Online, cropId: string, level: number): Promise<void> {
        // Without a connection yet, one tap waits for it.
        if (this.levelling) return
        this.levelling = server.profile === null
        const shown = watchScene(this)
        const answer = server.levelUp(cropId)
        this.celebrate(cropId, level) // the profile, and so the page, has changed already
        const result = await answer
        if (!shown()) return
        this.levelling = false
        if (result !== "ok") {
            this.showToast(result === "short" ? LEVEL_UP_SHORT_TEXT : OFFLINE_TEXT)
        }
    }

    // The level-up animation on the crop's open details, if the crop is past level `before`: the crop
    // and its new numbers pop, sparkles burst out and "Level 4!" floats up.
    private celebrate(cropId: string, before: number): void {
        const { level } = cropProgress(getSave(this), cropId)
        const open = this.cropDetail
        if (level <= before || !open?.surface.isOpen || open.crop.id !== cropId) return
        const { surface } = open
        const { picture, pops } = open.redraw()
        const scale = picture.scale
        this.tweens.add({
            targets: picture,
            scale: { from: scale * 1.35, to: scale },
            duration: 420,
            ease: "Back.easeOut"
        })
        this.tweens.add({
            targets: pops,
            scale: { from: 1.4, to: 1 },
            duration: 320,
            delay: this.tweens.stagger(40, {}),
            ease: "Back.easeOut"
        })
        const { x, y } = picture
        for (let i = 0; i < SPARKLES; i++) {
            const angle = (i / SPARKLES) * Math.PI * 2
            const far = i % 2 === 0 ? 130 : 95
            const sparkle = surface.add(addIcon(this, "fx-sparkle", x, y, i % 2 === 0 ? 56 : 40))
            this.tweens.add({
                targets: sparkle,
                x: x + Math.cos(angle) * far,
                y: y + Math.sin(angle) * far * 0.7,
                angle: 90,
                alpha: { from: 1, to: 0, ease: "Cubic.easeIn" },
                duration: 650,
                ease: "Cubic.easeOut",
                onComplete: () => sparkle.destroy()
            })
        }
        const label = surface.add(
            this.add.text(x, y - 6, `Level ${level}!`, light(40, "#214903")).setOrigin(0.5)
        )
        this.tweens.add({ targets: label, y: y - 58, duration: 900, ease: "Cubic.easeOut" })
        this.tweens.add({
            targets: label,
            alpha: 0,
            delay: 600,
            duration: 300,
            onComplete: () => label.destroy()
        })
    }

    // ------------------------------------------------------------------------------------------
    // Power-ups: cards, 3 to a row, under Lasting and Instant headings. Only owned power-ups
    // show; with none, a line on how to get them.

    private ownedPowerUps(): PowerUpDef[] {
        return Object.values(POWER_UPS.powerUps).filter((d) => (OWNED_POWER_UPS[d.id] ?? 0) > 0)
    }

    private addPowerUps(): void {
        const list = (this.list = this.sections["Power-ups"]).clear()
        const owned = this.ownedPowerUps()
        if (owned.length === 0) {
            list.add(addIcon(this, "ui-icon-powerups", this.at.cx, 140, 120).setAlpha(0.7))
            list.add(
                this.add
                    .text(
                        this.at.cx,
                        280,
                        NO_POWER_UPS_TEXT,
                        body(22, { align: "center", lineSpacing: 6 })
                    )
                    .setOrigin(0.5)
            )
            this.tabButton(
                this,
                this.at.cx,
                410,
                300,
                60,
                "Go to the Store",
                () => this.scene.start("Store", this.menuData),
                { style: "yellow", fontSize: 20, icon: "ui-tab-store", iconSize: 40 }
            )
            this.addRow([])
            list.setContentHeight(450)
            return
        }
        const groups: [string, PowerUpDef[]][] = [
            ["Lasting", owned.filter((d) => d.durationTicks !== null)],
            ["Instant", owned.filter((d) => d.durationTicks === null)]
        ]
        const cardW = (this.at.listW - 2 * CARD_GAP) / 3
        let y = 0
        for (const [title, defs] of groups) {
            if (defs.length === 0) continue
            list.add(...this.heading(title, y + 16))
            y += 40
            defs.forEach((def, i) => {
                const cx = this.at.left + cardW / 2 + (i % 3) * (cardW + CARD_GAP)
                const top = y + Math.floor(i / 3) * (CARD_H + CARD_GAP)
                list.add(...this.powerUpCard(def, cx, top, cardW))
            })
            y += Math.ceil(defs.length / 3) * (CARD_H + CARD_GAP) + 8
        }
        list.setContentHeight(y)
    }

    // A small heading between two thin brown lines.
    private heading(text: string, y: number): GameObjects.GameObject[] {
        const label = this.add.text(this.at.cx, y, text, ink(22)).setOrigin(0.5)
        const g = this.add.graphics()
        g.lineStyle(3, COLORS.line, 0.6)
        const half = label.width / 2 + 16
        label.setX(this.at.listCx)
        g.lineBetween(this.at.left + 10, y, this.at.listCx - half, y)
        g.lineBetween(this.at.listCx + half, y, this.at.listRight - 10, y)
        return [g, label]
    }

    // The badge, the name and how many are owned. Tapping it opens its details.
    private powerUpCard(
        def: PowerUpDef,
        cx: number,
        top: number,
        w: number
    ): GameObjects.GameObject[] {
        const picked = this.pane !== null && def.id === this.pickedPowerUp
        return [
            new Slice(this, "ui-card-parchment", cx, top + CARD_H / 2, w, CARD_H),
            ...(picked ? [this.pickedRing(cx - w / 2, top, w, CARD_H)] : []),
            addIcon(this, powerUpIcon(def.id), cx, top + 62, 84),
            this.add
                .text(
                    cx,
                    top + 122,
                    def.name,
                    ink(18, { align: "center", wordWrap: { width: w - 20 } })
                )
                .setOrigin(0.5),
            this.add
                .text(cx, top + 152, `×${OWNED_POWER_UPS[def.id] ?? 0}`, ink(20))
                .setOrigin(0.5),
            this.tapZone(cx, top + CARD_H / 2, w, CARD_H, () => this.pickPowerUp(def))
        ]
    }

    // What a power-up does, how long it lasts (a lasting one), and how many are owned.
    // Its picture is centred on (cx, y), the rest under it, all `scale` times the pop-up's size.
    private drawPowerUp(
        surface: DetailSurface,
        def: PowerUpDef,
        cx: number,
        y: number,
        scale: number
    ): void {
        const [, text] = powerUpButtonText(def, []).split("\n")
        const size = (px: number) => Math.round(px * scale)
        const line = (down: number, words: string, style: ReturnType<typeof ink>) =>
            surface.add(this.add.text(cx, y + down * scale, words, style).setOrigin(0.5))
        surface.add(addIcon(this, powerUpIcon(def.id), cx, y, size(110)))
        line(90, def.name, ink(size(32)))
        line(160, text, body(size(21), { align: "center", wordWrap: { width: 460 * scale } }))
        line(230, def.durationTicks === null ? "Instant" : "Lasting", ink(size(20)))
        line(280, `Owned ×${OWNED_POWER_UPS[def.id] ?? 0}`, ink(size(22)))
    }
}
