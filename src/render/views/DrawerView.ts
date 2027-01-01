// The wooden bar along the bottom of the play screen and the drawer above it; neither pauses the
// clock. The bar holds, left to right: the Storage pill (a crate, `Storage 12 / 25` and a fill
// bar, red and FULL when full), the Drawer button, and the Shop button (ShopButtonView), split by
// gold dividers. The drawer starts closed; the Drawer button opens it over the crop bar and folds
// it away again. It holds the actions that need the board: Fertilize, and Miracle grow once it is
// owned, each starting (or cancelling) choosing a plot. Selling crops and making fertilizer live
// in the storage part of the shop page's Shop tab.
// Landscape has room for everything, so there is no drawer: the pill and the two buttons are
// always on the board beside the field. See specs/ui.md.
import { GameObjects, Scene } from "phaser"
import type { GameState } from "../../sim/types"
import { fertilizerAllowed, fertilizerTargets } from "../../sim/economy"
import { miracleTargets } from "../../sim/main"
import { modifiersFor } from "../../sim/upgrades"
import { fertilizeText, isStorageFull, miracleGrowText, storageFill, storageText } from "../format"
import { ART, ink } from "../theme"
import { Bar, Slice, addIcon } from "../art"
import { H, W, isWide } from "../wide"
import { Button } from "./Button"
import { playLayout } from "./layout"

const DRAWER_X = 410
const SHEET_W = 680

export class DrawerView {
    private wide = isWide()
    private at = playLayout()
    private open = this.wide
    private state: GameState | null = null
    private usable = false
    private fertilizing = false
    private miracling = false

    private pill: Slice
    private label: GameObjects.Text
    private count: GameObjects.Text
    private bar: Bar
    private sheet: Slice | null = null // portrait's drawer, and the button that opens it
    private drawerButton: Button | null = null
    private fertilizeButton: Button
    private miracleButton: Button

    constructor(scene: Scene, onFertilize: () => void, onMiracle: () => void) {
        const { storage, shop, tools, drawerTop, barTop } = this.at
        const { y } = storage
        if (!this.wide) {
            this.sheet = new Slice(
                scene,
                "ui-sheet-top",
                W / 2,
                (drawerTop + barTop + 20) / 2,
                SHEET_W,
                barTop + 20 - drawerTop
            )
        }
        this.fertilizeButton = new Button(
            scene,
            tools.x,
            tools.y,
            tools.w,
            tools.h,
            "",
            onFertilize,
            {
                style: "blue",
                icon: "ui-icon-fertilizer",
                iconSize: 52,
                fontSize: 21
            }
        )
        this.miracleButton = new Button(scene, tools.x, tools.y, tools.w, tools.h, "", onMiracle, {
            style: "blue",
            icon: "upgrade-miracle-grow",
            iconSize: 52,
            fontSize: 21
        })

        if (!this.wide) new Slice(scene, "ui-bottombar-frame", W / 2, y, W, H - barTop + 2)
        this.pill = new Slice(scene, "ui-pill-parchment", storage.x, y, storage.w, storage.h)
        addIcon(scene, "ui-icon-storage-crate", storage.x - storage.w / 2 + 44, y - 2, 64)
        const textX = storage.x - storage.w / 2 + 86
        this.label = scene.add.text(textX, y - 18, "Storage", ink(16)).setOrigin(0, 0.5)
        this.count = scene.add
            .text(textX, y + (this.wide ? -8 : 4), "", ink(this.wide ? 28 : 24))
            .setOrigin(0, 0.5)
        this.bar = new Bar(
            scene,
            textX,
            y + 25,
            storage.w - (this.wide ? 116 : 104),
            this.wide ? 16 : 10
        )
        if (this.wide) {
            this.label.setVisible(false)
            return
        }
        for (const x of [
            (storage.x + storage.w / 2 + DRAWER_X - shop.w / 2) / 2,
            (DRAWER_X + shop.x) / 2
        ]) {
            scene.add.image(x, y, "ui-bottombar-divider").setScale(0.6)
        }
        this.drawerButton = new Button(
            scene,
            DRAWER_X,
            y,
            shop.w,
            shop.h,
            "Drawer",
            () => this.toggle(),
            {
                style: "blue",
                icon: "ui-icon-drawer",
                iconSize: 46,
                fontSize: 22
            }
        )
    }

    // Whether the drawer covers the crop bar.
    get isOpen(): boolean {
        return this.open && !this.wide
    }

    // `usable` is false while paused, while an upgrade offer or the shop page is open, and after
    // the run ends; `fertilizing` and `miracling` while a plot is being chosen for one.
    update(state: GameState, usable: boolean, fertilizing: boolean, miracling: boolean): void {
        this.state = state
        this.usable = usable
        this.fertilizing = fertilizing
        this.miracling = miracling
        this.refresh()
    }

    private toggle(): void {
        this.open = !this.open
        this.refresh()
    }

    private refresh(): void {
        const state = this.state
        if (state === null) return
        const full = isStorageFull(state)
        const held = this.wide ? storageText(state) : storageText(state).replace(/^Storage\s*/, "")
        this.count.setText(`${held}${full ? "  FULL" : ""}`)
        this.count.setColor(full ? "#c0281e" : ART.ink)
        this.bar.set(storageFill(state), full ? ART.red : ART.green)
        if (full) this.pill.setTint(0xffc4b8)
        else this.pill.clearTint()
        this.label.setText("Storage")

        this.drawerButton?.setSelected(this.open)
        this.sheet?.setVisible(this.open)
        this.fertilizeButton.setVisible(this.open)
        // Miracle grow sits beside Fertilize once it is owned; Fertilize is centred otherwise.
        const miracle = modifiersFor(state.upgrades).miracleGrow > 0
        const { x, y, w, h, gap } = this.at.tools
        // Landscape shares one row between them; the drawer has room for two full ones.
        const toolW = this.wide && miracle ? (w - gap) / 2 : w
        const half = (toolW + gap) / 2
        const line = (text: string) => (this.wide && miracle ? text : text.replace("\n", " · "))
        for (const button of [this.fertilizeButton, this.miracleButton])
            button.resize(toolW, h).setFontSize(this.wide ? (miracle ? 19 : 25) : 21)
        this.fertilizeButton.moveTo(x - (miracle ? half : 0), y)
        this.miracleButton.moveTo(x + half, y)
        this.miracleButton.setVisible(this.open && miracle)
        this.miracleButton
            .setText(this.miracling ? "Cancel" : line(miracleGrowText(state)))
            .setSelected(this.miracling)
            .setEnabled(this.usable && (this.miracling || miracleTargets(state).length > 0))
        const canFertilize = state.fertilizer > 0 && fertilizerTargets(state).length > 0
        this.fertilizeButton
            .setText(this.fertilizing ? "Cancel" : line(fertilizeText(state)))
            .setSelected(this.fertilizing)
            .setEnabled(
                this.usable && fertilizerAllowed(state) && (this.fertilizing || canFertilize)
            )
    }
}
