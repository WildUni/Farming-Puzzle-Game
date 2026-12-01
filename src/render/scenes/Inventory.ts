// The Inventory page, a hub tab (UI plan, section 3): what the player owns between runs, in
// three tabs: Crops, Skins and Power-ups. Each crop card shows the crop's level, its XP toward
// the next one and what the level does, with a Level up button that spends meta currency (the
// save's balance, shown in the top bar). Otherwise a page to browse, not to buy: each tab links
// to the Store when something is missing. Skin and power-up ownership is hard-coded
// (placeholders.ts) until saves track it. See specs/ui.md.
import { Scene, TintModes } from "phaser"
import type { GameObjects } from "phaser"
import type { Crop, CropTable } from "../../sim/types"
import { POWER_UPS } from "../../sim/powerups"
import {
    COMING_SOON_TEXT,
    INVENTORY_SECTIONS,
    LEVEL_UP_SHORT_TEXT,
    cropLevelText,
    cropName,
    cropStatsText,
    cropXpText,
    levelBonusText,
    levelUpText,
    powerUpButtonText
} from "../format"
import { cropProgress, levelUpCrop } from "../../app/saves"
import { xpToNext } from "../../sim/crop_levels"
import { getSave, putSave } from "../saves"
import { CROP_TRADEOFFS, LOCKED_CROPS, OWNED_POWER_UPS, SKINS } from "../placeholders"
import type { LockedCrop, SkinInfo } from "../placeholders"
import { Slice, addIcon, cropStage, hasCropArt, powerUpIcon } from "../art"
import { ART, body, ink } from "../theme"
import { Button } from "../views/Button"
import { addHubTabBar, addToast, addTopBar } from "../views/HubTabBar"

type Section = (typeof INVENTORY_SECTIONS)[number]

const W = 720
const TOGGLE_Y = 142
const TOGGLE_W = 214
const TOGGLE_H = 64
const CONTENT_TOP = 196
const MARGIN = 24
const GAP = 16

const CROP_CARD_H = 456
const SKIN_ROW_H = 196
const SKIN_CARD_W = 300
const POWER_ROW_H = 50
const SILHOUETTE = 0x2a1a0c

type MenuData = { mode?: unknown }

export class Inventory extends Scene {
    private menuData: MenuData
    private sections: Record<Section, GameObjects.Container>
    private toggles: { section: Section; button: Button }[]
    private buttons: Record<Section, Button[]> = { Crops: [], Skins: [], "Power-ups": [] }
    private building: Section = "Crops" // the tab being built, whose buttons are being made
    private showToast: (text: string) => void

    constructor() {
        super("Inventory")
    }

    // Keeps what the hub handed over (its selected mode) to hand back when leaving.
    init(data: MenuData) {
        this.menuData = data ?? {}
    }

    create() {
        this.add.rectangle(0, 0, W, this.scale.height, ART.page).setOrigin(0)
        addTopBar(this, () => this.menuData)
        this.showToast = addToast(this)

        const crops = this.registry.get("crops") as CropTable
        this.buttons = { Crops: [], Skins: [], "Power-ups": [] }
        this.building = "Crops"
        const cropTab = this.addCrops(Object.values(crops))
        this.building = "Skins"
        const skinTab = this.addSkins(crops)
        this.building = "Power-ups"
        this.sections = { Crops: cropTab, Skins: skinTab, "Power-ups": this.addPowerUps() }
        const step = TOGGLE_W + 12
        this.toggles = INVENTORY_SECTIONS.map((section, i) => {
            const x = W / 2 + (i - (INVENTORY_SECTIONS.length - 1) / 2) * step
            const button = new Button(
                this,
                x,
                TOGGLE_Y,
                TOGGLE_W,
                TOGGLE_H,
                section,
                () => this.show(section),
                { style: "neutral", fontSize: 26 }
            )
            return { section, button }
        })
        this.show("Crops")

        addHubTabBar(this, "inventory", () => this.menuData)
    }

    private show(section: Section): void {
        for (const [name, container] of Object.entries(this.sections)) {
            container.setVisible(name === section)
        }
        for (const [name, list] of Object.entries(this.buttons)) {
            for (const b of list) b.setVisible(name === section)
        }
        for (const t of this.toggles) t.button.setSelected(t.section === section)
    }

    // A button on the tab being built, shown and hidden with it.
    private tabButton(...args: ConstructorParameters<typeof Button>): Button {
        const b = new Button(...args)
        this.buttons[this.building].push(b)
        return b
    }

    // A link to the Store page, for when something is missing.
    private storeLink(y: number, label: string): void {
        this.tabButton(
            this,
            W / 2,
            y,
            380,
            64,
            label,
            () => this.scene.start("Store", this.menuData),
            { style: "yellow", fontSize: 22, icon: "ui-tab-store", iconSize: 44 }
        )
    }

    // ------------------------------------------------------------------------------------------
    // Crops: the unlocked crops first, then the locked ones as silhouettes.

    private addCrops(crops: Crop[]): GameObjects.Container {
        const container = this.add.container(0, 0)
        const cardW = (W - 2 * MARGIN - GAP) / 2
        const place = (i: number) => ({
            cx: MARGIN + cardW / 2 + (i % 2) * (cardW + GAP),
            top: CONTENT_TOP + Math.floor(i / 2) * (CROP_CARD_H + GAP)
        })
        crops.forEach((crop, i) => {
            const { cx, top } = place(i)
            container.add(this.cropCard(crop, cx, top, cardW))
        })
        LOCKED_CROPS.forEach((locked, j) => {
            const { cx, top } = place(crops.length + j)
            container.add(this.lockedCropCard(locked, cx, top, cardW))
        })
        return container
    }

    // The ripe crop on its garden bed, its name, its level with an XP bar, its stats, what its
    // level does, its tradeoff line and the Level up button.
    private cropCard(crop: Crop, cx: number, top: number, w: number): GameObjects.GameObject[] {
        const progress = cropProgress(getSave(this), crop.id)
        const objects: GameObjects.GameObject[] = [
            new Slice(this, "ui-card-parchment", cx, top + CROP_CARD_H / 2, w, CROP_CARD_H)
        ]
        objects.push(...this.cropPicture(crop.id, cx, top, false))
        objects.push(this.add.text(cx, top + 150, cropName(crop), ink(28)).setOrigin(0.5, 0))
        objects.push(
            this.add.text(cx, top + 186, cropLevelText(progress), ink(20)).setOrigin(0.5, 0),
            ...this.xpBar(progress, cx, top + 222, w - 60)
        )
        cropStatsText(crop).forEach((line, j) => {
            objects.push(this.add.text(cx, top + 244 + j * 21, line, body(16)).setOrigin(0.5, 0))
        })
        objects.push(
            this.add
                .text(cx, top + 334, levelBonusText(progress.level), body(16, { color: "#2f6b1f" }))
                .setOrigin(0.5, 0),
            this.tradeoff(crop.id, cx, top + 358, w)
        )
        this.tabButton(
            this,
            cx,
            top + CROP_CARD_H - 34,
            w - 40,
            50,
            levelUpText(progress),
            () => this.levelUp(crop.id),
            {
                style: xpToNext(progress.level) === null ? "neutral" : "yellow",
                fontSize: 18,
                icon: xpToNext(progress.level) === null ? undefined : "ui-icon-meta",
                iconSize: 30
            }
        )
        return objects
    }

    // XP toward the next level: a bar with the numbers on it, full at the max level.
    private xpBar(
        progress: { level: number; xp: number },
        cx: number,
        y: number,
        w: number
    ): GameObjects.GameObject[] {
        const need = xpToNext(progress.level)
        const share = need === null ? 1 : Math.min(1, progress.xp / need)
        const h = 22
        const g = this.add.graphics()
        g.fillStyle(0x6b3f1a, 0.25)
        g.fillRoundedRect(cx - w / 2, y - h / 2, w, h, h / 2)
        if (share > 0) {
            g.fillStyle(ART.green, 1)
            g.fillRoundedRect(cx - w / 2, y - h / 2, Math.max(h, w * share), h, h / 2)
        }
        g.lineStyle(2, 0x8b5a2b, 1)
        g.strokeRoundedRect(cx - w / 2, y - h / 2, w, h, h / 2)
        const text = this.add.text(cx, y, cropXpText(progress), ink(14)).setOrigin(0.5)
        return [g, text]
    }

    // Buys the crop's next level with meta currency, then redraws the page (and the balance).
    private levelUp(cropId: string): void {
        const save = getSave(this)
        if (xpToNext(cropProgress(save, cropId).level) === null) return
        const next = levelUpCrop(save, cropId)
        if (next === null) {
            this.showToast(LEVEL_UP_SHORT_TEXT)
            return
        }
        putSave(this, next)
        this.scene.restart(this.menuData)
    }

    // A dark silhouette, the name, the tradeoff line (so the player knows what they are
    // working toward) and the unlock button. Unlocking isn't built yet.
    private lockedCropCard(
        locked: LockedCrop,
        cx: number,
        top: number,
        w: number
    ): GameObjects.GameObject[] {
        const objects: GameObjects.GameObject[] = [
            new Slice(this, "ui-card-parchment", cx, top + CROP_CARD_H / 2, w, CROP_CARD_H)
        ]
        objects.push(...this.cropPicture(locked.id, cx, top, true))
        objects.push(this.add.text(cx, top + 150, locked.name, ink(28)).setOrigin(0.5, 0))
        objects.push(
            addIcon(this, "ui-icon-lock", cx, top + 236, 48),
            this.tradeoff(locked.id, cx, top + 278, w)
        )
        this.tabButton(
            this,
            cx,
            top + CROP_CARD_H - 44,
            w - 40,
            56,
            `Unlock for ${locked.points} points`,
            () => this.showToast(COMING_SOON_TEXT),
            { style: "yellow", fontSize: 18 }
        )
        return objects
    }

    private cropPicture(
        cropId: string,
        cx: number,
        top: number,
        silhouette: boolean
    ): GameObjects.Image[] {
        if (hasCropArt(cropId)) {
            const crop = this.add
                .image(cx, top + 122, cropStage(cropId, 4))
                .setOrigin(0.5, 200 / 224)
                .setScale(0.5)
            const soil = this.add.image(cx, top + 94, "plot-soil").setScale(0.62)
            if (silhouette) {
                crop.setTint(SILHOUETTE).setTintMode(TintModes.FILL).setAlpha(0.8)
                soil.setAlpha(0.5)
            }
            return [soil, crop]
        }
        // No field art for this crop yet: its round portrait in a wooden ring.
        return [
            addIcon(this, `portrait-${cropId}`, cx, top + 78, 116),
            addIcon(this, "ui-avatar-frame", cx, top + 78, 128)
        ]
    }

    private tradeoff(cropId: string, cx: number, y: number, w: number): GameObjects.Text {
        return this.add
            .text(
                cx,
                y,
                CROP_TRADEOFFS[cropId] ?? "",
                body(17, { align: "center", fontStyle: "italic", wordWrap: { width: w - 30 } })
            )
            .setOrigin(0.5, 0)
    }

    // ------------------------------------------------------------------------------------------
    // Skins: one row per crop, each skin on all three growth stages with its state.

    private addSkins(crops: CropTable): GameObjects.Container {
        const container = this.add.container(0, 0)
        const ids = [
            ...Object.keys(crops).sort(),
            ...LOCKED_CROPS.map((c) => c.id).filter((id) => SKINS[id] !== undefined)
        ]
        ids.forEach((id, row) => {
            const top = CONTENT_TOP + row * (SKIN_ROW_H + 8)
            const title = crops[id] !== undefined ? cropName(crops[id]) : id
            container.add(
                this.add
                    .text(
                        MARGIN + 4,
                        top + 4,
                        title.charAt(0).toUpperCase() + title.slice(1),
                        ink(22)
                    )
                    .setOrigin(0, 0)
            )
            ;(SKINS[id] ?? []).forEach((skin, i) => {
                const cx = MARGIN + SKIN_CARD_W / 2 + i * (SKIN_CARD_W + GAP)
                container.add(this.skinCard(id, skin, cx, top + 34))
            })
        })
        const bottom = CONTENT_TOP + ids.length * (SKIN_ROW_H + 8)
        this.storeLink(bottom + 30, "Get more in the store")
        return container
    }

    // The skin on its three growth stages (sprout, growing, ready), its name, and its state:
    // Equipped (a check), Owned (an Equip button) or Not owned (a lock and where to get it).
    private skinCard(
        cropId: string,
        skin: SkinInfo,
        cx: number,
        top: number
    ): GameObjects.GameObject[] {
        const h = SKIN_ROW_H - 40
        const objects: GameObjects.GameObject[] = [
            new Slice(this, "ui-card-parchment", cx, top + h / 2, SKIN_CARD_W, h)
        ]
        const stages = [2, 3, 4] as const
        stages.forEach((stage, i) => {
            const key = skin.art === null ? cropStage(cropId, stage) : `${skin.art}-stage${stage}`
            const x = cx + (i - 1) * 80
            const img = this.add.image(x, top + 88, key).setOrigin(0.5, 1)
            img.setScale(66 / Math.max(img.width, img.height))
            if (!skin.owned) img.setAlpha(0.55)
            objects.push(img)
        })
        objects.push(
            this.add
                .text(cx - SKIN_CARD_W / 2 + 16, top + 112, skin.name, ink(20))
                .setOrigin(0, 0.5)
        )
        const right = cx + SKIN_CARD_W / 2 - 16
        if (skin.equipped) {
            objects.push(
                addIcon(this, "ui-icon-check", right - 92, top + 112, 30),
                this.add.text(right, top + 112, "Equipped", body(17)).setOrigin(1, 0.5)
            )
        } else if (skin.owned) {
            this.tabButton(
                this,
                right - 50,
                top + 112,
                100,
                42,
                "Equip",
                () => this.showToast(COMING_SOON_TEXT),
                { style: "green", fontSize: 18 }
            )
        } else {
            const source = this.add.text(right, top + 112, skin.source, body(15)).setOrigin(1, 0.5)
            objects.push(
                addIcon(this, "ui-icon-lock", right - source.width - 18, top + 112, 26),
                source
            )
        }
        return objects
    }

    // ------------------------------------------------------------------------------------------
    // Power-ups: a list split into Lasting and Instant, each row with its badge, name, effect
    // and how many are owned.

    private addPowerUps(): GameObjects.Container {
        const container = this.add.container(0, 0)
        const defs = Object.values(POWER_UPS.powerUps)
        const owned = Object.values(OWNED_POWER_UPS).reduce((a, b) => a + b, 0)
        let y = CONTENT_TOP + 4
        if (owned === 0) {
            container.add(
                this.add
                    .text(W / 2, y + 14, "Power-ups drop from harvests during a run", body(18))
                    .setOrigin(0.5)
            )
            y += 38
        }
        const groups: [string, typeof defs][] = [
            ["Lasting", defs.filter((d) => d.durationTicks !== null)],
            ["Instant", defs.filter((d) => d.durationTicks === null)]
        ]
        for (const [title, list] of groups) {
            container.add(this.add.text(MARGIN + 4, y + 16, title, ink(22)).setOrigin(0, 0.5))
            y += 36
            for (const def of list) {
                const [name, text] = powerUpButtonText(def, []).split("\n")
                const cy = y + POWER_ROW_H / 2
                container.add([
                    new Slice(
                        this,
                        "ui-card-parchment",
                        W / 2,
                        cy,
                        W - 2 * MARGIN,
                        POWER_ROW_H - 4
                    ),
                    addIcon(this, powerUpIcon(def.id), MARGIN + 30, cy, 40),
                    this.add.text(MARGIN + 60, cy, name, ink(18)).setOrigin(0, 0.5),
                    this.add
                        .text(MARGIN + 230, cy, text, body(14, { wordWrap: { width: 340 } }))
                        .setOrigin(0, 0.5),
                    this.add
                        .text(W - MARGIN - 16, cy, `x${OWNED_POWER_UPS[def.id] ?? 0}`, ink(18))
                        .setOrigin(1, 0.5)
                ])
                y += POWER_ROW_H
            }
            y += 6
        }
        return container
    }
}
