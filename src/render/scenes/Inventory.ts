// The Inventory page, a hub tab: the wooden top bar with the title, a toggle between Crops and
// Power-ups, and a card for each one with what it does. The game keeps no items between runs
// yet, so for now it is a guide to every crop and power-up. See specs/ui.md.
import { Scene } from "phaser"
import type { GameObjects } from "phaser"
import type { Crop, CropTable } from "../../sim/types"
import { POWER_UPS } from "../../sim/powerups"
import {
    COMING_SOON_TEXT,
    INVENTORY_SECTIONS,
    INVENTORY_TITLE,
    cropName,
    cropStatsText,
    powerUpButtonText
} from "../format"
import { Slice, addIcon, cropStage, hasCropArt, powerUpIcon } from "../art"
import { ART, body, ink, light } from "../theme"
import { Button } from "../views/Button"
import { addHubTabBar, addToast, addTopBar } from "../views/HubTabBar"

type Section = (typeof INVENTORY_SECTIONS)[number]

const W = 720
const TOGGLE_Y = 142
const TOGGLE_W = 290
const TOGGLE_H = 64
const CONTENT_TOP = 196
const CONTENT_BOTTOM = 1120
const MARGIN = 24
const GAP = 16

const CROP_CARD_H = 318
const POWER_GAP = 8

type MenuData = { mode?: unknown }

export class Inventory extends Scene {
    private menuData: MenuData
    private sections: Record<Section, GameObjects.Container>
    private toggles: { section: Section; button: Button }[]

    constructor() {
        super("Inventory")
    }

    // Keeps what the hub handed over (its selected mode) to hand back when leaving.
    init(data: MenuData) {
        this.menuData = data ?? {}
    }

    create() {
        this.add.rectangle(0, 0, W, this.scale.height, ART.page).setOrigin(0)
        const y = addTopBar(this)
        this.add.text(W / 2, y, INVENTORY_TITLE, light(40, "#4a2a10")).setOrigin(0.5)

        const crops = this.registry.get("crops") as CropTable
        this.sections = {
            Crops: this.addCrops(Object.values(crops)),
            "Power-ups": this.addPowerUps()
        }
        this.toggles = INVENTORY_SECTIONS.map((section, i) => {
            const x = W / 2 + (i === 0 ? -1 : 1) * (TOGGLE_W / 2 + 10)
            const button = new Button(
                this,
                x,
                TOGGLE_Y,
                TOGGLE_W,
                TOGGLE_H,
                section,
                () => this.show(section),
                { style: "neutral", fontSize: 28 }
            )
            return { section, button }
        })
        this.show("Crops")

        const showToast = addToast(this)
        addHubTabBar(
            this,
            "inventory",
            () => showToast(COMING_SOON_TEXT),
            () => this.menuData
        )
    }

    private show(section: Section): void {
        for (const [name, container] of Object.entries(this.sections)) {
            container.setVisible(name === section)
        }
        for (const t of this.toggles) t.button.setSelected(t.section === section)
    }

    // A two-column grid of crop cards: the ripe crop on its garden bed, the name and its stats.
    private addCrops(crops: Crop[]): GameObjects.Container {
        const container = this.add.container(0, 0)
        const cardW = (W - 2 * MARGIN - GAP) / 2
        crops.forEach((crop, i) => {
            const cx = MARGIN + cardW / 2 + (i % 2) * (cardW + GAP)
            const top = CONTENT_TOP + Math.floor(i / 2) * (CROP_CARD_H + GAP)
            const objects: GameObjects.GameObject[] = [
                new Slice(this, "ui-card-parchment", cx, top + CROP_CARD_H / 2, cardW, CROP_CARD_H)
            ]
            if (hasCropArt(crop.id)) {
                objects.push(
                    this.add.image(cx, top + 118, "plot-soil").setScale(0.78),
                    this.add
                        .image(cx, top + 150, cropStage(crop.id, 4))
                        .setOrigin(0.5, 200 / 224)
                        .setScale(0.62)
                )
            } else {
                // No field art for this crop yet: its round portrait in a wooden ring.
                objects.push(
                    addIcon(this, `portrait-${crop.id}`, cx, top + 100, 142),
                    addIcon(this, "ui-avatar-frame", cx, top + 100, 156)
                )
            }
            objects.push(this.add.text(cx, top + 196, cropName(crop), ink(32)).setOrigin(0.5, 0))
            cropStatsText(crop).forEach((line, j) => {
                objects.push(
                    this.add.text(cx, top + 240 + j * 24, line, body(19)).setOrigin(0.5, 0)
                )
            })
            container.add(objects)
        })
        return container
    }

    // A small card per power-up: its badge, its name and what it does.
    private addPowerUps(): GameObjects.Container {
        const container = this.add.container(0, 0)
        const defs = Object.values(POWER_UPS.powerUps)
        const rows = Math.ceil(defs.length / 2)
        const cardW = (W - 2 * MARGIN - POWER_GAP) / 2
        const cardH = (CONTENT_BOTTOM - CONTENT_TOP - (rows - 1) * POWER_GAP) / rows
        defs.forEach((def, i) => {
            const left = MARGIN + (i % 2) * (cardW + POWER_GAP)
            const top = CONTENT_TOP + Math.floor(i / 2) * (cardH + POWER_GAP)
            const [name, text] = powerUpButtonText(def, []).split("\n")
            container.add([
                new Slice(
                    this,
                    "ui-card-parchment",
                    left + cardW / 2,
                    top + cardH / 2,
                    cardW,
                    cardH
                ),
                addIcon(this, powerUpIcon(def.id), left + 50, top + cardH / 2, 72),
                this.add.text(left + 96, top + 16, name, ink(21)),
                this.add.text(
                    left + 96,
                    top + 46,
                    text,
                    body(16, { wordWrap: { width: cardW - 112 } })
                )
            ])
        })
        return container
    }
}
