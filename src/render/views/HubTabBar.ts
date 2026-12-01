// The hub pages' shared pieces: the wooden top bar (the player's name, the meta currency and the
// settings gear), the wooden bottom tab bar (Hub, Inventory, Store, Profile) and a short toast
// message. See specs/ui.md.
import type { GameObjects, Scene } from "phaser"
import { HUB_TABS } from "../format"
import { Slice, addIcon } from "../art"
import { ART, ink, light } from "../theme"
import { PLAYER, formatCount } from "../placeholders"
import { getSave } from "../saves"
import { SettingsView } from "./SettingsView"

type HubTab = "hub" | "inventory" | "store" | "profile"

const W = 720
const NAV_TOP = 1138
const NAV_Y = 1210
const TAB_W = 156
const TAB_H = 118
const TAB_KEYS: HubTab[] = ["hub", "inventory", "store", "profile"]
const TOP_BAR_H = 92

// The scene each tab opens.
const TAB_SCENES: Record<HubTab, string> = {
    hub: "MainMenu",
    inventory: "Inventory",
    store: "Store",
    profile: "Profile"
}

// Draws the tab bar with `selected` highlighted. Tapping another tab opens its page, handing
// it `data()` (so the hub's selected mode survives a round trip).
function addHubTabBar(scene: Scene, selected: HubTab, data: () => object = () => ({})): void {
    new Slice(scene, "ui-frame-wood", W / 2, (NAV_TOP + 1280) / 2 + 6, W + 24, 1280 - NAV_TOP + 12)
    const gap = (W - 2 * 18 - 4 * TAB_W) / 3
    TAB_KEYS.forEach((key, i) => {
        const x = 18 + TAB_W / 2 + i * (TAB_W + gap)
        const on = key === selected
        const tab = new Slice(scene, "ui-card-parchment", x, NAV_Y, TAB_W, TAB_H)
        if (on) tab.setTint(ART.yellow)
        addIcon(scene, `ui-tab-${key}`, x, NAV_Y - 16, on ? 74 : 64)
        scene.add
            .text(x, NAV_Y + 38, HUB_TABS[i], ink(21, { color: on ? ART.ink : ART.softInk }))
            .setOrigin(0.5)
        if (on) return
        scene.add
            .zone(x, NAV_Y, TAB_W, TAB_H)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => scene.scene.start(TAB_SCENES[key], data()))
    })
}

// The wooden plank across the top of a hub page: the player's avatar and name on the left (it
// opens the Profile page), the meta currency and the gear on the right. The gear opens the
// Settings pop-up; resetting the save there reopens the page so it shows the cleared save.
// `data()` is handed to the Profile page and the reopened page, like the tab bar does.
function addTopBar(
    scene: Scene,
    data: () => object = () => ({})
): { y: number; settings: SettingsView } {
    const y = TOP_BAR_H / 2 - 2
    new Slice(scene, "ui-frame-wood", W / 2, TOP_BAR_H / 2 - 6, W + 24, TOP_BAR_H + 12)

    new Slice(scene, "ui-pill-parchment", 178, y, 320, 60)
    addIcon(scene, PLAYER.avatar, 50, y, 50)
    addIcon(scene, "ui-avatar-frame", 50, y, 58)
    scene.add.text(88, y, PLAYER.name, ink(26)).setOrigin(0, 0.5)
    if (scene.scene.key !== "Profile") {
        scene.add
            .zone(178, y, 320, 60)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => scene.scene.start("Profile", data()))
    }

    new Slice(scene, "ui-button-yellow", 522, y, 180, 56)
    addIcon(scene, "ui-icon-meta", 458, y, 40)
    scene.add.text(538, y, formatCount(getSave(scene).meta), ink(26)).setOrigin(0.5)

    const settings = new SettingsView(scene, () => scene.scene.restart(data()))
    const gear = addIcon(scene, "ui-icon-settings", 670, y, 60)
    const scale = gear.scale
    gear.setInteractive({ useHandCursor: true })
        .on("pointerdown", () => {
            gear.setScale(scale * 0.92)
            settings.open()
        })
        .on("pointerup", () => gear.setScale(scale))
        .on("pointerout", () => gear.setScale(scale))
    return { y, settings }
}

// A message that shows above the tab bar and fades out. Returns the function that shows it.
function addToast(scene: Scene): (text: string) => void {
    const toast: GameObjects.Text = scene.add
        .text(W / 2, NAV_TOP - 46, "", light(28, "#4a2a10"))
        .setOrigin(0.5)
        .setAlpha(0)
        .setDepth(10)
    return (text: string) => {
        toast.setText(text).setAlpha(1)
        scene.tweens.killTweensOf(toast)
        scene.tweens.add({ targets: toast, alpha: 0, delay: 900, duration: 400 })
    }
}

export { addHubTabBar, addTopBar, addToast, NAV_TOP, TOP_BAR_H }
export type { HubTab }
