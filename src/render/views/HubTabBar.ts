// The hub pages' shared pieces: the wooden top bar, the wooden bottom tab bar (Hub, Inventory,
// Store, Profile) and a short toast message. See specs/ui.md.
import type { GameObjects, Scene } from "phaser"
import { HUB_TABS } from "../format"
import { Slice, addIcon } from "../art"
import { ART, ink, light } from "../theme"

type HubTab = "hub" | "inventory" | "store" | "profile"

const W = 720
const NAV_TOP = 1138
const NAV_Y = 1210
const TAB_W = 156
const TAB_H = 118
const TAB_KEYS: HubTab[] = ["hub", "inventory", "store", "profile"]
const TOP_BAR_H = 92

// The scene each tab opens; tabs without a page yet aren't listed.
const TAB_SCENES: Partial<Record<HubTab, string>> = { hub: "MainMenu", inventory: "Inventory" }

// Draws the tab bar with `selected` highlighted. Tapping another tab opens its page, handing
// it `data()` (so the hub's selected mode survives a round trip); a tab with no page yet calls
// `onComingSoon`.
function addHubTabBar(
    scene: Scene,
    selected: HubTab,
    onComingSoon: () => void,
    data: () => object = () => ({})
): void {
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
            .on("pointerdown", () => {
                const target = TAB_SCENES[key]
                if (target === undefined) onComingSoon()
                else scene.scene.start(target, data())
            })
    })
}

// The wooden plank across the top of a hub page. Returns its centre line.
function addTopBar(scene: Scene): number {
    new Slice(scene, "ui-frame-wood", W / 2, TOP_BAR_H / 2 - 6, W + 24, TOP_BAR_H + 12)
    return TOP_BAR_H / 2 - 2
}

// A wooden title header under the top bar (pages other than the hub). Returns its bottom.
function addPageTitle(scene: Scene, title: string, y: number): number {
    const h = 72
    new Slice(scene, "ui-card-parchment", W / 2, y + h / 2, 360, h).setTint(0xf4d9a6)
    scene.add.text(W / 2, y + h / 2, title, ink(38)).setOrigin(0.5)
    return y + h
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

export { addHubTabBar, addTopBar, addPageTitle, addToast, NAV_TOP, TOP_BAR_H }
export type { HubTab }
