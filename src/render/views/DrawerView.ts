// The wooden bar along the bottom of the play screen and the drawer above it; neither pauses the
// clock. The bar holds, left to right: the Storage pill (a crate, `Storage 12 / 25` and a fill
// bar, red and FULL when full), the Drawer button, and the Shop button (ShopButtonView), split by
// gold dividers. The Drawer button folds the drawer sheet away and opens it again; open, the
// sheet holds Fertilize, which starts (or cancels) choosing a plot. Selling crops and making
// fertilizer live in the shop page's Storage section. See specs/ui.md.
import { GameObjects, Scene } from "phaser"
import type { GameState } from "../../sim/types"
import { fertilizerAllowed, fertilizerTargets } from "../../sim/economy"
import { fertilizeText, isStorageFull, storageFill, storageText } from "../format"
import { ART, ink } from "../theme"
import { Bar, Slice, addIcon } from "../art"
import { Button } from "./Button"
import { PLAY } from "./layout"

const STORAGE_X = 154 // centre of the Storage pill
const STORAGE_W = 276
const PILL_H = 70
const DRAWER_X = 410
const SHOP_X = 612 // ShopButtonView
const BUTTON_W = 184
const BUTTON_H = 66
const SHEET_W = 440
const FERTILIZE_Y = PLAY.drawerTop + 62

export class DrawerView {
    private open = true
    private state: GameState | null = null
    private usable = false
    private fertilizing = false

    private pill: Slice
    private label: GameObjects.Text
    private count: GameObjects.Text
    private bar: Bar
    private sheet: Slice
    private drawerButton: Button
    private fertilizeButton: Button

    constructor(scene: Scene, onFertilize: () => void) {
        const y = PLAY.barY
        this.sheet = new Slice(
            scene,
            "ui-sheet-top",
            PLAY.width / 2,
            (PLAY.drawerTop + PLAY.barTop + 20) / 2,
            SHEET_W,
            PLAY.barTop + 20 - PLAY.drawerTop
        )
        this.fertilizeButton = new Button(
            scene,
            PLAY.width / 2,
            FERTILIZE_Y,
            320,
            70,
            "",
            onFertilize,
            {
                style: "blue",
                icon: "ui-icon-fertilizer",
                iconSize: 52,
                fontSize: 21
            }
        )

        new Slice(
            scene,
            "ui-bottombar-frame",
            PLAY.width / 2,
            y,
            PLAY.width,
            PLAY.height - PLAY.barTop + 2
        )
        this.pill = new Slice(scene, "ui-pill-parchment", STORAGE_X, y, STORAGE_W, PILL_H)
        addIcon(scene, "ui-icon-storage-crate", STORAGE_X - STORAGE_W / 2 + 44, y - 2, 64)
        const textX = STORAGE_X - STORAGE_W / 2 + 86
        this.label = scene.add.text(textX, y - 18, "Storage", ink(16)).setOrigin(0, 0.5)
        this.count = scene.add.text(textX, y + 4, "", ink(24)).setOrigin(0, 0.5)
        this.bar = new Bar(scene, textX, y + 25, STORAGE_W - 104, 10)
        for (const x of [
            (STORAGE_X + STORAGE_W / 2 + DRAWER_X - BUTTON_W / 2) / 2,
            (DRAWER_X + SHOP_X) / 2
        ]) {
            scene.add.image(x, y, "ui-bottombar-divider").setScale(0.6)
        }
        this.drawerButton = new Button(
            scene,
            DRAWER_X,
            y,
            BUTTON_W,
            BUTTON_H,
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

    get isOpen(): boolean {
        return this.open
    }

    // `usable` is false while paused, while an upgrade offer or the shop page is open, and after
    // the run ends; `fertilizing` while a plot is being chosen.
    update(state: GameState, usable: boolean, fertilizing: boolean): void {
        this.state = state
        this.usable = usable
        this.fertilizing = fertilizing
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
        this.count.setText(
            `${storageText(state).replace(/^Storage\s*/, "")}${full ? "  FULL" : ""}`
        )
        this.count.setColor(full ? "#c0281e" : ART.ink)
        this.bar.set(storageFill(state), full ? ART.red : ART.green)
        if (full) this.pill.setTint(0xffc4b8)
        else this.pill.clearTint()
        this.label.setText("Storage")

        this.drawerButton.setSelected(this.open)
        this.sheet.setVisible(this.open)
        this.fertilizeButton.setVisible(this.open)
        const canFertilize = state.fertilizer > 0 && fertilizerTargets(state).length > 0
        this.fertilizeButton
            .setText(this.fertilizing ? "Cancel" : fertilizeText(state).replace("\n", " · "))
            .setSelected(this.fertilizing)
            .setEnabled(
                this.usable && fertilizerAllowed(state) && (this.fertilizing || canFertilize)
            )
    }
}

export { STORAGE_X, STORAGE_W, PILL_H, SHOP_X, BUTTON_W, BUTTON_H }
