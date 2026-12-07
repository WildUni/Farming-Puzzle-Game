// The Inventory page, a hub tab (UI plan, section 3), in the shared hub page frame. Two tabs
// on the board: Crops and Power-ups. Each crop row shows the crop, its level and XP, and its
// skins as slots (the default first; equipping asks first). Tapping a crop's picture opens the
// crop pop-up: its stats in a Classic and a Standard run, what its level does, and the Level up
// button that spends meta currency. Power-ups are cards, 3 to a row, Lasting then Instant,
// owned ones only; tapping one opens its details. Skin and power-up ownership is hard-coded
// (placeholders.ts) until saves track it. See specs/ui.md.
import { Scene, TintModes } from "phaser"
import type { GameObjects } from "phaser"
import type { Crop, CropTable, PowerUpDef } from "../../sim/types"
import { POWER_UPS } from "../../sim/powerups"
import {
    COMING_SOON_TEXT,
    INVENTORY_SECTIONS,
    LEVEL_UP_SHORT_TEXT,
    NO_POWER_UPS_TEXT,
    cropLevelText,
    cropName,
    cropRunStats,
    cropXpText,
    equipSkinText,
    levelBonusText,
    levelUpText,
    powerUpButtonText
} from "../format"
import { cropProgress, levelUpCrop } from "../../app/saves"
import { xpToNext } from "../../sim/crop_levels"
import { getSave, putSave } from "../saves"
import { CROP_TRADEOFFS, LOCKED_CROPS, OWNED_POWER_UPS, SKINS } from "../placeholders"
import type { LockedCrop, SkinInfo } from "../placeholders"
import { Slice, addIcon, cropIcon, powerUpIcon } from "../art"
import { ART, body, ink } from "../theme"
import { Button } from "../views/Button"
import { BoardTabs } from "../views/BoardTabs"
import { CONTENT, addPageFrame, addToast } from "../views/HubTabBar"
import { Popup } from "../views/Popup"

type Section = (typeof INVENTORY_SECTIONS)[number]

const TABS_Y = CONTENT.top + 34
const LIST_TOP = CONTENT.top + 86
const ROW_H = 172
const ROW_GAP = 12
const INSET = 136 // the cream square behind a crop's picture
const SLOT = 58
const SLOT_GAP = 10
const CARD_GAP = 12
const CARD_H = 172
const SILHOUETTE = 0x2a1a0c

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
type InventoryData = MenuData & { cropPopup?: string }

export class Inventory extends Scene {
    private menuData: MenuData
    private reopen: string | undefined // a crop pop-up to open again after a level up
    private sections: Record<Section, GameObjects.Container>
    private tabs: BoardTabs<Section>
    private buttons: Record<Section, Button[]> = { Crops: [], "Power-ups": [] }
    private building: Section = "Crops" // the tab being built, whose buttons are being made
    private showToast: (text: string) => void
    private crops: CropTable

    constructor() {
        super("Inventory")
    }

    // Keeps what the hub handed over (its selected mode) to hand back when leaving.
    init(data: InventoryData) {
        const { cropPopup, ...menu } = data ?? {}
        this.menuData = menu
        this.reopen = cropPopup
    }

    create() {
        addPageFrame(this, "inventory", () => this.menuData)
        this.showToast = addToast(this)

        this.crops = this.registry.get("crops") as CropTable
        this.buttons = { Crops: [], "Power-ups": [] }
        this.building = "Crops"
        const cropTab = this.addCrops(Object.values(this.crops))
        this.building = "Power-ups"
        this.sections = { Crops: cropTab, "Power-ups": this.addPowerUps() }
        this.tabs = new BoardTabs(
            this,
            INVENTORY_SECTIONS,
            CONTENT.cx,
            TABS_Y,
            CONTENT.width,
            (section) => this.show(section)
        )
        this.show("Crops")

        const again = this.reopen === undefined ? undefined : this.crops[this.reopen]
        if (again !== undefined) this.openCropPopup(again)
    }

    private show(section: Section): void {
        for (const [name, container] of Object.entries(this.sections)) {
            container.setVisible(name === section)
        }
        for (const [name, list] of Object.entries(this.buttons)) {
            for (const b of list) b.setVisible(name === section)
        }
        this.tabs.select(section)
    }

    // A button on the tab being built, shown and hidden with it.
    private tabButton(...args: ConstructorParameters<typeof Button>): Button {
        const b = new Button(...args)
        this.buttons[this.building].push(b)
        return b
    }

    // ------------------------------------------------------------------------------------------
    // Crops: one row per crop, the unlocked crops first, then the locked ones as silhouettes.

    private addCrops(crops: Crop[]): GameObjects.Container {
        const container = this.add.container(0, 0)
        const top = (i: number) => LIST_TOP + i * (ROW_H + ROW_GAP)
        crops.forEach((crop, i) => container.add(this.cropRow(crop, top(i))))
        LOCKED_CROPS.forEach((locked, j) => {
            container.add(this.lockedCropRow(locked, top(crops.length + j)))
        })
        return container
    }

    // The crop on a cream square (tap it for the crop pop-up), its name, its level with an XP
    // bar, and its skins as slots.
    private cropRow(crop: Crop, top: number): GameObjects.GameObject[] {
        const progress = cropProgress(getSave(this), crop.id)
        const cy = top + ROW_H / 2
        const objects: GameObjects.GameObject[] = [
            new Slice(this, "ui-card-parchment", CONTENT.cx, cy, CONTENT.width, ROW_H),
            ...this.cropPicture(crop.id, cy, false)
        ]
        const picture = this.add
            .zone(CONTENT.left + 16 + INSET / 2, cy, INSET, INSET)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => this.openCropPopup(crop))
        objects.push(picture)

        const x = CONTENT.left + 32 + INSET
        const right = CONTENT.right - 20
        objects.push(
            this.add.text(x, top + 20, cropName(crop), ink(30)),
            this.add.text(x, top + 72, cropLevelText(progress), ink(20)).setOrigin(0, 0.5),
            ...this.xpBar(progress, x + 104, top + 72, right - x - 104)
        )
        objects.push(...this.skinSlots(crop, x, top + 100))
        return objects
    }

    // A dark silhouette, the name and the unlock button. Unlocking isn't built yet.
    private lockedCropRow(locked: LockedCrop, top: number): GameObjects.GameObject[] {
        const cy = top + ROW_H / 2
        const x = CONTENT.left + 32 + INSET
        const objects: GameObjects.GameObject[] = [
            new Slice(this, "ui-card-parchment", CONTENT.cx, cy, CONTENT.width, ROW_H),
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
        const cx = CONTENT.left + 16 + INSET / 2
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
    // with a padlock (tap to see where to get it). With only the default skin, a link to the
    // Store sits beside it.
    private skinSlots(crop: Crop, x: number, top: number): GameObjects.GameObject[] {
        const skins = SKINS[crop.id] ?? []
        const objects: GameObjects.GameObject[] = []
        skins.forEach((skin, i) => {
            const sx = x + i * (SLOT + SLOT_GAP)
            objects.push(...this.skinSlot(crop, skin, sx, top))
        })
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

    private skinSlot(crop: Crop, skin: SkinInfo, x: number, top: number): GameObjects.GameObject[] {
        const g = this.add.graphics()
        g.fillStyle(skin.owned ? COLORS.slot : COLORS.locked, 1)
        g.fillRoundedRect(x, top, SLOT, SLOT, 10)
        g.lineStyle(3, COLORS.slotLine, 1)
        g.strokeRoundedRect(x, top, SLOT, SLOT, 10)
        if (skin.equipped) {
            g.lineStyle(5, COLORS.equipped, 1)
            g.strokeRoundedRect(x - 3, top - 3, SLOT + 6, SLOT + 6, 12)
        }
        const key = skin.art === null ? cropIcon(crop.id) : `${skin.art}-icon`
        const picture = addIcon(this, key, x + SLOT / 2, top + SLOT / 2, SLOT - 14)
        const objects: GameObjects.GameObject[] = [g, picture]
        if (!skin.owned) {
            picture.setAlpha(0.45)
            objects.push(addIcon(this, "ui-icon-lock", x + SLOT - 12, top + SLOT - 12, 26))
        }
        const zone = this.add
            .zone(x + SLOT / 2, top + SLOT / 2, SLOT, SLOT)
            .setInteractive({ useHandCursor: !skin.equipped })
            .on("pointerdown", () => this.tapSkin(crop, skin))
        objects.push(zone)
        return objects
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
    // The crop pop-up: the crop, its level and XP, its stats in a Classic run (with its level
    // bonus) beside a Standard run (base values), what the level does, its tradeoff line and the
    // Level up button.

    private openCropPopup(crop: Crop): void {
        const progress = cropProgress(getSave(this), crop.id)
        const popup = new Popup(this, 640, 760)
        const { cx, left, top } = popup
        popup.add(addIcon(this, cropIcon(crop.id, true), cx, top + 100, 120))
        popup.add(this.add.text(cx, top + 186, cropName(crop), ink(36)).setOrigin(0.5))
        popup.add(
            this.add.text(left + 60, top + 240, cropLevelText(progress), ink(22)).setOrigin(0, 0.5)
        )
        for (const o of this.xpBar(progress, left + 180, top + 240, 400)) popup.add(o)

        // The stat table: a label column, then Classic and Standard.
        const tableTop = top + 290
        const cols = [left + 60, left + 330, left + 500]
        const head = (text: string, x: number) =>
            popup.add(this.add.text(x, tableTop, text, ink(22)).setOrigin(0.5, 0))
        head("Classic", cols[1])
        head("Standard", cols[2])
        cropRunStats(crop, progress.level).forEach((stat, i) => {
            const y = tableTop + 54 + i * 42
            popup.add(this.add.text(cols[0], y, stat.label, body(20)).setOrigin(0, 0.5))
            popup.add(this.add.text(cols[1], y, stat.classic, ink(22)).setOrigin(0.5))
            popup.add(this.add.text(cols[2], y, stat.standard, ink(22)).setOrigin(0.5))
        })
        const line = this.add.graphics()
        line.lineStyle(2, COLORS.line, 0.35)
        line.lineBetween(left + 50, tableTop + 34, left + 590, tableTop + 34)
        popup.add(line)

        popup.add(
            this.add
                .text(cx, top + 540, levelBonusText(progress.level), body(20, { color: "#2f6b1f" }))
                .setOrigin(0.5)
        )
        popup.add(
            this.add
                .text(
                    cx,
                    top + 580,
                    CROP_TRADEOFFS[crop.id] ?? "",
                    body(19, { fontStyle: "italic" })
                )
                .setOrigin(0.5)
        )
        const maxed = xpToNext(progress.level) === null
        popup.addButton(
            this,
            cx,
            top + 670,
            360,
            70,
            levelUpText(progress),
            () => this.levelUp(crop.id),
            {
                style: maxed ? "neutral" : "yellow",
                fontSize: 24,
                icon: maxed ? undefined : "ui-icon-meta",
                iconSize: 40
            }
        )
    }

    // Buys the crop's next level with meta currency, then redraws the page (and the balance)
    // with the crop pop-up open again.
    private levelUp(cropId: string): void {
        const save = getSave(this)
        if (xpToNext(cropProgress(save, cropId).level) === null) return
        const next = levelUpCrop(save, cropId)
        if (next === null) {
            this.showToast(LEVEL_UP_SHORT_TEXT)
            return
        }
        putSave(this, next)
        this.scene.restart({ ...this.menuData, cropPopup: cropId })
    }

    // ------------------------------------------------------------------------------------------
    // Power-ups: cards, 3 to a row, under Lasting and Instant headings. Only owned power-ups
    // show; with none, a line on how to get them.

    private addPowerUps(): GameObjects.Container {
        const container = this.add.container(0, 0)
        const owned = Object.values(POWER_UPS.powerUps).filter(
            (d) => (OWNED_POWER_UPS[d.id] ?? 0) > 0
        )
        if (owned.length === 0) {
            container.add(
                addIcon(this, "ui-icon-powerups", CONTENT.cx, LIST_TOP + 140, 120).setAlpha(0.7)
            )
            container.add(
                this.add
                    .text(
                        CONTENT.cx,
                        LIST_TOP + 280,
                        NO_POWER_UPS_TEXT,
                        body(22, { align: "center", lineSpacing: 6 })
                    )
                    .setOrigin(0.5)
            )
            this.tabButton(
                this,
                CONTENT.cx,
                LIST_TOP + 410,
                300,
                60,
                "Go to the Store",
                () => this.scene.start("Store", this.menuData),
                { style: "yellow", fontSize: 20, icon: "ui-tab-store", iconSize: 40 }
            )
            return container
        }
        const groups: [string, PowerUpDef[]][] = [
            ["Lasting", owned.filter((d) => d.durationTicks !== null)],
            ["Instant", owned.filter((d) => d.durationTicks === null)]
        ]
        const cardW = (CONTENT.width - 2 * CARD_GAP) / 3
        let y = LIST_TOP
        for (const [title, list] of groups) {
            if (list.length === 0) continue
            container.add(this.heading(title, y + 16))
            y += 40
            list.forEach((def, i) => {
                const cx = CONTENT.left + cardW / 2 + (i % 3) * (cardW + CARD_GAP)
                const top = y + Math.floor(i / 3) * (CARD_H + CARD_GAP)
                container.add(this.powerUpCard(def, cx, top, cardW))
            })
            y += Math.ceil(list.length / 3) * (CARD_H + CARD_GAP) + 8
        }
        return container
    }

    // A small heading between two thin brown lines.
    private heading(text: string, y: number): GameObjects.GameObject[] {
        const label = this.add.text(CONTENT.cx, y, text, ink(22)).setOrigin(0.5)
        const g = this.add.graphics()
        g.lineStyle(3, COLORS.line, 0.6)
        const half = label.width / 2 + 16
        g.lineBetween(CONTENT.left + 10, y, CONTENT.cx - half, y)
        g.lineBetween(CONTENT.cx + half, y, CONTENT.right - 10, y)
        return [g, label]
    }

    // The badge, the name and how many are owned. Tapping it opens its details.
    private powerUpCard(
        def: PowerUpDef,
        cx: number,
        top: number,
        w: number
    ): GameObjects.GameObject[] {
        return [
            new Slice(this, "ui-card-parchment", cx, top + CARD_H / 2, w, CARD_H),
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
            this.add
                .zone(cx, top + CARD_H / 2, w, CARD_H)
                .setInteractive({ useHandCursor: true })
                .on("pointerdown", () => this.openPowerUpPopup(def))
        ]
    }

    // What a power-up does, how long it lasts (a lasting one), and how many are owned.
    private openPowerUpPopup(def: PowerUpDef): void {
        const popup = new Popup(this, 560, 460)
        const { cx, top } = popup
        const [, text] = powerUpButtonText(def, []).split("\n")
        popup.add(addIcon(this, powerUpIcon(def.id), cx, top + 100, 110))
        popup.add(this.add.text(cx, top + 190, def.name, ink(32)).setOrigin(0.5))
        popup.add(
            this.add
                .text(cx, top + 260, text, body(21, { align: "center", wordWrap: { width: 460 } }))
                .setOrigin(0.5)
        )
        popup.add(
            this.add
                .text(cx, top + 330, def.durationTicks === null ? "Instant" : "Lasting", ink(20))
                .setOrigin(0.5)
        )
        popup.add(
            this.add
                .text(cx, top + 380, `Owned ×${OWNED_POWER_UPS[def.id] ?? 0}`, ink(22))
                .setOrigin(0.5)
        )
    }
}
