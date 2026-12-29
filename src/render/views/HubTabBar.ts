// The frame every hub page shares (the hub reference layout, Dec 2026): the farm background
// with the Plot Rush logo at the top, the player's name in the top-left corner, the meta
// currency and the settings gear in the top-right, one framed parchment board, and the wooden
// nav bar of four tiles (Hub, Inventory, Store, Profile). Only what's inside the board changes
// from page to page. Also a short toast message. See specs/ui.md.
import type { GameObjects, Scene } from "phaser"
import { HUB_TABS } from "../format"
import type { TutorialPage } from "../format"
import { Slice, addCover, addIcon } from "../art"
import { ink } from "../theme"
import { PLAYER, formatCount } from "../placeholders"
import { getSave } from "../saves"
import { onlineName, watchOnline } from "../online"
import { addAccountGate } from "./AccountView"
import { SettingsView } from "./SettingsView"
import { SLIDE_MS, slideIn } from "./slide"

type HubTab = TutorialPage
type PageObject = { visible?: boolean; depth?: number }
type Rect = { left: number; top: number; w: number; h: number }

const W = 720
const CORNER_Y = 46 // the name pill, currency pill and gear
const LOGO_Y = 138
const BOARD_LEFT = 12
const BOARD_TOP = 214
const BOARD_BOTTOM = 1128
const FRAME_SCALE = 0.32 // the board frame's corners: 80 file px -> ~26 px
const FRAME = 26 // how thick the frame draws
const PADDING = 14
const NAV_TOP = 1138
const NAV_Y = 1210
const TILE_W = 150
const TILE_H = 108
const TOAST_DEPTH = 60
const PAGE_DEPTH = 10 // a page's own objects are drawn below this

// The part of the board the page fills in: inside the frame and its padding.
const CONTENT = {
    left: BOARD_LEFT + FRAME + PADDING,
    right: W - BOARD_LEFT - FRAME - PADDING,
    top: BOARD_TOP + FRAME + PADDING,
    bottom: BOARD_BOTTOM - FRAME - PADDING,
    get width(): number {
        return this.right - this.left
    },
    get cx(): number {
        return (this.left + this.right) / 2
    }
}

// Palette from the Art Specs (sampled from the hub reference).
const NAV = {
    current: 0xf9d028,
    currentEdge: 0xd9a514,
    other: 0xfbdeb3,
    otherEdge: 0xe0b77f,
    outline: 0x7a431f
}

const TAB_KEYS: HubTab[] = ["hub", "inventory", "store", "profile"]

// The scene each tab opens.
const TAB_SCENES: Record<HubTab, string> = {
    hub: "MainMenu",
    inventory: "Inventory",
    store: "Store",
    profile: "Profile"
}

let lastPage: HubTab | null = null // the hub page shown before this one

// Where a page's tile sits on the nav bar.
function navTile(tab: HubTab): Rect {
    const gap = (W - 4 * TILE_W) / 5
    const left = gap + TAB_KEYS.indexOf(tab) * (TILE_W + gap)
    return { left, top: NAV_Y - TILE_H / 2, w: TILE_W, h: TILE_H }
}

// Draws the whole frame for `selected`'s page. Returns the Settings pop-up (so a page can tell
// whether it is open) and `refresh`, which shows the saved currency again. Call it first in
// create(): what the page adds after it slides in when coming from another page. Tapping another tile opens its page, handing it `data()` (so the
// hub's selected mode survives a round trip); resetting the save reopens this page.
function addPageFrame(
    scene: Scene,
    selected: HubTab,
    data: () => object = () => ({})
): { settings: SettingsView; refresh: () => void } {
    addCover(scene, "bg-farm-portrait")
    addLogo(scene)
    new Slice(
        scene,
        "ui-frame",
        W / 2,
        (BOARD_TOP + BOARD_BOTTOM) / 2,
        W - 2 * BOARD_LEFT,
        BOARD_BOTTOM - BOARD_TOP,
        FRAME_SCALE
    )
    const from = lastPage
    lastPage = selected
    addNavBar(scene, selected, from, data)
    addAccountGate(scene, () => scene.scene.restart(data()))
    const corners = addCorners(scene, data)

    const frame = new Set(scene.children.list)
    const direction = from === null ? 0 : TAB_KEYS.indexOf(selected) - TAB_KEYS.indexOf(from)
    scene.events.once("create", () => {
        // Pop-ups, toasts and the tutorial are drawn higher and stay put.
        const page = (scene.children.list as (GameObjects.GameObject & PageObject)[]).filter(
            (o) => !frame.has(o) && o.visible !== false && (o.depth ?? 0) < PAGE_DEPTH
        )
        slideIn(scene, page, Math.sign(direction))
    })
    return corners
}

// The Plot Rush logo over the farm, bobbing gently.
function addLogo(scene: Scene): void {
    const emblem = scene.add.image(W / 2, LOGO_Y, "logo-emblem").setScale(0.4)
    const title = scene.add.image(W / 2, LOGO_Y, "logo-title").setScale(0.4)
    scene.tweens.add({
        targets: [emblem, title],
        y: LOGO_Y + 4,
        duration: 1400,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut"
    })
}

// The wooden bar along the bottom with a tile per page: yellow for this page, cream for the
// others, each with its icon above its label. The yellow slides over from the page left.
function addNavBar(scene: Scene, selected: HubTab, from: HubTab | null, data: () => object): void {
    new Slice(
        scene,
        "ui-bottombar-frame",
        W / 2,
        (NAV_TOP + 1280) / 2 + 8,
        W + 20,
        1280 - NAV_TOP + 16
    )
    const { top } = navTile(selected)
    const tile = (left: number, color: number, edge: number): GameObjects.Graphics => {
        const g = scene.add.graphics().setX(left)
        g.fillStyle(edge, 1)
        g.fillRoundedRect(0, top, TILE_W, TILE_H, 16)
        g.fillStyle(color, 1)
        g.fillRoundedRect(0, top, TILE_W, TILE_H - 6, 16)
        g.lineStyle(4, NAV.outline, 1)
        g.strokeRoundedRect(0, top, TILE_W, TILE_H, 16)
        return g
    }
    for (const key of TAB_KEYS) tile(navTile(key).left, NAV.other, NAV.otherEdge)
    const current = tile(navTile(selected).left, NAV.current, NAV.currentEdge)
    const moved = from !== null && from !== selected
    if (moved) {
        const x = current.x
        current.setX(navTile(from).left)
        scene.tweens.add({ targets: current, x, duration: SLIDE_MS, ease: "Cubic.easeOut" })
    }
    TAB_KEYS.forEach((key, i) => {
        const x = navTile(key).left + TILE_W / 2
        const on = key === selected
        const icon = addIcon(scene, `ui-tab-${key}`, x, NAV_Y - 14, on ? 66 : 58)
        if (on && moved) {
            const scale = icon.scale
            icon.setScale((scale * 58) / 66)
            scene.tweens.add({ targets: icon, scale, duration: SLIDE_MS, ease: "Back.easeOut" })
        }
        scene.add.text(x, NAV_Y + 34, HUB_TABS[i], ink(20)).setOrigin(0.5)
        if (on) return
        scene.add
            .zone(x, NAV_Y, TILE_W, TILE_H)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => scene.scene.start(TAB_SCENES[key], data()))
    })
}

// The player's avatar and name in the top-left corner (opens the Profile page), the meta
// currency and the gear in the top-right. The gear opens the Settings pop-up.
function addCorners(
    scene: Scene,
    data: () => object
): { settings: SettingsView; refresh: () => void } {
    const y = CORNER_Y
    new Slice(scene, "ui-pill-parchment", 158, y, 280, 60)
    addIcon(scene, PLAYER.avatar, 50, y, 50)
    addIcon(scene, "ui-avatar-frame", 50, y, 58)
    const name = scene.add.text(88, y, "", ink(26)).setOrigin(0, 0.5)
    const setName = () => {
        name.setText(onlineName() ?? PLAYER.name).setScale(1)
        if (name.width > 196) name.setScale(196 / name.width)
    }
    setName()
    if (scene.scene.key !== "Profile") {
        scene.add
            .zone(158, y, 280, 60)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => scene.scene.start("Profile", data()))
    }

    new Slice(scene, "ui-button-yellow", 532, y, 170, 56)
    addIcon(scene, "ui-icon-meta", 472, y, 40)
    const meta = scene.add.text(546, y, formatCount(getSave(scene).meta), ink(26)).setOrigin(0.5)
    const refresh = () => {
        setName()
        meta.setText(formatCount(getSave(scene).meta))
    }
    watchOnline(scene, refresh)

    const settings = new SettingsView(scene, () => scene.scene.restart(data()))
    const gear = addIcon(scene, "ui-icon-settings", 672, y, 60)
    const scale = gear.scale
    gear.setInteractive({ useHandCursor: true })
        .on("pointerdown", () => {
            gear.setScale(scale * 0.92)
            settings.open()
        })
        .on("pointerup", () => gear.setScale(scale))
        .on("pointerout", () => gear.setScale(scale))
    return { settings, refresh }
}

// A message that shows just above the board's bottom edge, over any pop-up, and fades out.
// Returns the function that shows it.
function addToast(scene: Scene): (text: string) => void {
    const toast: GameObjects.Text = scene.add
        .text(W / 2, CONTENT.bottom - 10, "", {
            ...ink(26),
            backgroundColor: "#fff2d4",
            padding: { x: 14, y: 6 }
        })
        .setOrigin(0.5)
        .setAlpha(0)
        .setDepth(TOAST_DEPTH)
    return (text: string) => {
        toast.setText(text).setAlpha(1)
        scene.tweens.killTweensOf(toast)
        scene.tweens.add({ targets: toast, alpha: 0, delay: 900, duration: 400 })
    }
}

export { addPageFrame, addToast, navTile, CONTENT, NAV_TOP, TAB_SCENES }
export type { HubTab, Rect }
