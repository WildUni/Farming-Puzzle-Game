// The frame every hub page shares (the hub reference layout, Dec 2026): the farm background
// with the Plot Rush logo at the top, the player's name in the top-left corner, the meta
// currency and the settings gear in the top-right, one framed parchment board, and the wooden
// nav bar of four tiles (Hub, Inventory, Store, Profile). Only what's inside the board changes
// from page to page. Also a short toast message. In landscape the window is wide enough for a menu
// on the left instead (the logo, the pages with the Leaderboards too, and How to play), and the page
// fills a wide wooden board beside it. See specs/ui.md.
import type { GameObjects, Scene } from "phaser"
import { HOW_TO_TEXT, HUB_TABS, LEADERBOARD_SOON_TEXT, WIDE_HUB_TABS } from "../format"
import type { TutorialPage } from "../format"
import type { GameMode } from "../../sim/types"
import { Slice, addCover, addIcon } from "../art"
import { ink, light } from "../theme"
import { W, isWide, placeColumn, whileUp } from "../wide"
import { PLAYER, formatCount } from "../placeholders"
import { getSave } from "../saves"
import { online, onlineName, watchOnline } from "../online"
import { addAccountGate } from "./AccountView"
import { openHowTo } from "./HowToDrawer"
import { openLeaderboardPopup } from "./LeaderboardView"
import { SettingsView } from "./SettingsView"
import { SLIDE_MS, riseIn, slideIn } from "./slide"
import { curtainBusy } from "../scenes/Curtain"

type HubTab = TutorialPage | "leaderboards" // the last one only in landscape
type PageObject = { visible?: boolean; depth?: number }
type Rect = { left: number; top: number; w: number; h: number }

const CORNER_Y = 46 // the name pill, currency pill and gear
const LOGO = { x: W / 2, y: 112, scale: 0.42 } // its crown of crops fits between the corner pills
// In landscape: the menu's middle, left of the page, and the corners of the page's board.
const MENU_CX = -763
const WIDE_LOGO = { x: MENU_CX, y: 210, scale: 0.6 }
const WIDE_CORNERS = { y: 92, name: -480, meta: 490 } // moved right by, from where portrait has them
const BOARD_LEFT = 12
const BOARD_TOP = 214
const BOARD_BOTTOM = 1128
const PANEL_BOTTOM = 1250 // a run panel's board
const WIDE_TOP = 146 // a landscape page's boards, under the corner row
const WIDE_BOTTOM = 1214
type Board = { left: number; w: number }
// A landscape page has two boards side by side, or one across both.
const WIDE_BOARDS: Record<"left" | "right" | "full", Board> = {
    left: { left: -475, w: 740 },
    right: { left: 285, w: 910 },
    full: { left: -475, w: 1670 }
}
const FRAME_SCALE = 0.32 // the board frame's corners: 80 file px -> ~26 px
const FRAME = 26 // how thick the frame draws
const PADDING = 14
const NAV_TOP = 1138
const NAV_Y = 1210
const TILE_W = 150
const TILE_H = 108
const TOAST_DEPTH = 60
const PAGE_DEPTH = 10 // a page's own objects are drawn below this

const REFRESH_EVENT = "plot-rush-hub-refresh" // the saved currency changed

function boardTop(page?: HubTab): number {
    return isWide() && page !== undefined ? WIDE_TOP : BOARD_TOP
}

function boardBottom(page?: HubTab): number {
    if (!isWide()) return BOARD_BOTTOM
    return page === undefined ? PANEL_BOTTOM : WIDE_BOTTOM
}

// Where a hub page's own content starts and ends on its board, in the layout there is now.
function contentTop(page: HubTab): number {
    return boardTop(page) + FRAME + PADDING
}

function contentBottom(page: HubTab): number {
    return boardBottom(page) - FRAME - PADDING
}

// The part of the board a page fills in: inside the frame and its padding. Its bottom depends on
// the layout, so read it while drawing, not into a constant. Hub pages use contentTop and
// contentBottom for the heights.
const CONTENT = {
    left: BOARD_LEFT + FRAME + PADDING,
    right: W - BOARD_LEFT - FRAME - PADDING,
    top: BOARD_TOP + FRAME + PADDING,
    get bottom(): number {
        return boardBottom() - FRAME - PADDING
    },
    get width(): number {
        return this.right - this.left
    },
    get cx(): number {
        return (this.left + this.right) / 2
    }
}

// Where a hub page's content goes on one of its landscape boards. Portrait has only the one board,
// whichever is asked for. Read it while drawing, as it depends on the layout.
type Area = { left: number; right: number; width: number; cx: number; top: number; bottom: number }
function contentArea(page: HubTab, board: keyof typeof WIDE_BOARDS): Area {
    const { left: edge, w } = isWide()
        ? WIDE_BOARDS[board]
        : { left: BOARD_LEFT, w: W - 2 * BOARD_LEFT }
    const left = edge + FRAME + PADDING
    const right = edge + w - FRAME - PADDING
    return {
        left,
        right,
        width: right - left,
        cx: (left + right) / 2,
        top: contentTop(page),
        bottom: contentBottom(page)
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

const TAB_KEYS: HubTab[] = ["hub", "inventory", "store", "profile", "leaderboards"]
const PORTRAIT_TABS = 4 // how many of them the nav bar has

// The scene each tab opens.
const TAB_SCENES: Record<HubTab, string> = {
    hub: "MainMenu",
    inventory: "Inventory",
    store: "Store",
    profile: "Profile",
    leaderboards: "Leaderboards"
}

const PLANK_Y = 138

let lastPage: HubTab | null = null // the hub page shown before this one

// Where a page's tile sits: on the nav bar, or one under another in the landscape menu.
function navTile(tab: HubTab): Rect {
    const i = TAB_KEYS.indexOf(tab)
    if (isWide()) return { left: MENU_CX - 180, top: 392 + i * 124, w: 360, h: 108 }
    const gap = (W - PORTRAIT_TABS * TILE_W) / (PORTRAIT_TABS + 1)
    return { left: gap + i * (TILE_W + gap), top: NAV_Y - TILE_H / 2, w: TILE_W, h: TILE_H }
}

// How to play, under the pages in the landscape menu.
const HELP_BUTTON: Rect = { left: MENU_CX - 180, top: 1096, w: 360, h: 88 }

// The framed parchment board, on its own: a hub page's, or a run panel's under its title plank.
function addBoard(scene: Scene, page?: HubTab, left = BOARD_LEFT, w = W - 2 * BOARD_LEFT): void {
    const [top, bottom] = [boardTop(page), boardBottom(page)]
    new Slice(scene, "ui-frame", left + w / 2, (top + bottom) / 2, w, bottom - top, FRAME_SCALE)
}

// A run panel's title, on a wooden plank over its board.
function addPlank(scene: Scene, title: string): void {
    new Slice(scene, "ui-frame-wood", W / 2, PLANK_Y, 400, 92)
    scene.add.text(W / 2, PLANK_Y, title, light(40, "#4a2a10")).setOrigin(0.5)
}

// The page's boards. In landscape Play's right one is the run setup's own.
function addBoards(scene: Scene, page: HubTab): void {
    if (!isWide()) {
        addBoard(scene, page)
        return
    }
    const { left, right, full } = WIDE_BOARDS
    const boards = {
        hub: [left],
        inventory: [left, right],
        store: [full],
        profile: [left, right],
        leaderboards: [left, right]
    }
    for (const board of boards[page]) addBoard(scene, page, board.left, board.w)
}

// Draws the whole frame for `selected`'s page. Returns `refresh`, which shows the saved currency
// again. Call it first in create(): what the page adds after it slides in when coming from another
// page. Tapping another tile opens its page, handing it `data()` (so the hub's selected mode
// survives a round trip); resetting the save reopens this page.
function addPageFrame(
    scene: Scene,
    selected: HubTab,
    data: () => object = () => ({})
): { refresh: () => void } {
    // A window that changes shape shows the page again, in its new layout.
    placeColumn(scene, "page", () => scene.scene.restart(data()))
    const refresh = () => void scene.game.events.emit(REFRESH_EVENT)
    if (!isWide()) addCover(scene, "bg-farm-portrait")
    addLogo(scene)
    addBoards(scene, selected)
    const from = lastPage
    lastPage = selected
    addNavBar(scene, selected, from, data)
    if (isWide()) addHelpButton(scene, data)
    addAccountGate(scene, () => scene.scene.restart(data()))
    addCorners(scene, data)

    const frame = new Set(scene.children.list)
    const direction = from === null ? 0 : TAB_KEYS.indexOf(selected) - TAB_KEYS.indexOf(from)
    scene.events.once("create", () => {
        // Pop-ups, toasts and the tutorial are drawn higher and stay put.
        const page = (scene.children.list as (GameObjects.GameObject & PageObject)[]).filter(
            (o) => !frame.has(o) && o.visible !== false && (o.depth ?? 0) < PAGE_DEPTH
        )
        // Behind the doors (Curtain) everything rises into place as they open.
        if (curtainBusy(scene)) riseIn(scene, page, { wait: 140 })
        else slideIn(scene, page, Math.sign(direction))
    })
    return { refresh }
}

// The landing page's title, smaller, bobbing gently.
function addLogo(scene: Scene): void {
    const { x, y, scale } = isWide() ? WIDE_LOGO : LOGO
    const title = scene.add.image(x, y, "loading-title").setScale(scale)
    scene.tweens.add({
        targets: title,
        y: y + 4,
        duration: 1400,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut"
    })
}

// A tile on the nav bar or the landscape menu, at its top-left corner.
function addTile(scene: Scene, { left, top, w, h }: Rect, current = false): GameObjects.Graphics {
    const [color, edge] = current ? [NAV.current, NAV.currentEdge] : [NAV.other, NAV.otherEdge]
    const g = scene.add.graphics().setPosition(left, top)
    g.fillStyle(edge, 1)
    g.fillRoundedRect(0, 0, w, h, 16)
    g.fillStyle(color, 1)
    g.fillRoundedRect(0, 0, w, h - 6, 16)
    g.lineStyle(4, NAV.outline, 1)
    g.strokeRoundedRect(0, 0, w, h, 16)
    return g
}

// A tile per page: yellow for this page, cream for the others, each with its icon and label. They
// sit on a wooden bar along the bottom, or in the landscape menu. The yellow slides over from the
// page left.
function addNavBar(scene: Scene, selected: HubTab, from: HubTab | null, data: () => object): void {
    const wide = isWide()
    if (!wide) {
        const y = (NAV_TOP + 1280) / 2 + 8
        new Slice(scene, "ui-bottombar-frame", W / 2, y, W + 20, 1280 - NAV_TOP + 16)
    }
    const keys = wide ? TAB_KEYS : TAB_KEYS.slice(0, PORTRAIT_TABS)
    for (const key of keys) addTile(scene, navTile(key))
    const current = addTile(scene, navTile(selected), true)
    const moved = from !== null && from !== selected && keys.includes(from)
    if (moved) {
        const { x, y } = current
        const { left, top } = navTile(from)
        current.setPosition(left, top)
        scene.tweens.add({ targets: current, x, y, duration: SLIDE_MS, ease: "Cubic.easeOut" })
    }
    const [onSize, offSize] = wide ? [84, 74] : [66, 58]
    keys.forEach((key, i) => {
        const { left, top, w, h } = navTile(key)
        const [cx, cy] = [left + w / 2, top + h / 2]
        const on = key === selected
        const [iconX, iconY] = wide ? [left + 68, cy - 2] : [cx, cy - 14]
        const art = key === "leaderboards" ? "ui-icon-trophy" : `ui-tab-${key}`
        const icon = addIcon(scene, art, iconX, iconY, on ? onSize : offSize)
        if (on && moved) {
            const scale = icon.scale
            icon.setScale((scale * offSize) / onSize)
            scene.tweens.add({ targets: icon, scale, duration: SLIDE_MS, ease: "Back.easeOut" })
        }
        if (wide) {
            const label = scene.add.text(left + 124, cy - 2, WIDE_HUB_TABS[i], ink(34))
            label.setOrigin(0, 0.5).setScale(Math.min(1, (w - 140) / label.width))
        } else scene.add.text(cx, cy + 34, HUB_TABS[i], ink(20)).setOrigin(0.5)
        if (on) return
        scene.add
            .zone(cx, cy, w, h)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => scene.scene.start(TAB_SCENES[key], data()))
    })
}

// Opens portrait's leaderboards on the mode picked on the hub. Without a server set up it says so.
function openLeaderboard(scene: Scene, data: object, showToast: (text: string) => void): void {
    const mode = (data as { mode?: GameMode }).mode ?? "survival"
    if (online === null) showToast(LEADERBOARD_SOON_TEXT)
    else openLeaderboardPopup(scene, online, mode)
}

// The landscape menu's How to play, which portrait has on the hub.
function addHelpButton(scene: Scene, data: () => object): void {
    const { left, top, w, h } = HELP_BUTTON
    addTile(scene, HELP_BUTTON)
    const cy = top + h / 2
    addIcon(scene, "ui-icon-help", left + 68, cy - 2, 60)
    scene.add.text(left + 124, cy - 2, HOW_TO_TEXT, ink(26)).setOrigin(0, 0.5)
    scene.add
        .zone(left, top, w, h)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true })
        .on("pointerdown", () => openHowTo(scene, data))
}

// The player's avatar and name in the top-left corner (opens the Profile page), the meta
// currency and the gear in the top-right (of the page's board in landscape). The gear opens the
// Settings pop-up.
function addCorners(scene: Scene, data: () => object): void {
    const y = isWide() ? WIDE_CORNERS.y : CORNER_Y
    const dx = isWide() ? WIDE_CORNERS.meta : 0
    const setName = addNamePill(scene, data)
    new Slice(scene, "ui-button-yellow", dx + 532, y, 170, 56)
    addIcon(scene, "ui-icon-meta", dx + 472, y, 40)
    const meta = scene.add
        .text(dx + 546, y, formatCount(getSave(scene).meta), ink(26))
        .setOrigin(0.5)
    const refresh = () => {
        setName()
        meta.setText(formatCount(getSave(scene).meta))
    }
    watchOnline(scene, refresh)
    whileUp(scene, REFRESH_EVENT, refresh)

    const settings = new SettingsView(scene, () => scene.scene.restart(data()))
    const gear = addIcon(scene, "ui-icon-settings", dx + 672, y, 60)
    const scale = gear.scale
    gear.setInteractive({ useHandCursor: true })
        .on("pointerdown", () => {
            gear.setScale(scale * 0.92)
            settings.open()
        })
        .on("pointerup", () => gear.setScale(scale))
        .on("pointerout", () => gear.setScale(scale))
}

// The avatar and name. Returns the function that shows the name again.
function addNamePill(scene: Scene, data: () => object): () => void {
    const y = isWide() ? WIDE_CORNERS.y : CORNER_Y
    const dx = isWide() ? WIDE_CORNERS.name : 0
    new Slice(scene, "ui-pill-parchment", dx + 158, y, 280, 60)
    addIcon(scene, PLAYER.avatar, dx + 50, y, 50)
    addIcon(scene, "ui-avatar-frame", dx + 50, y, 58)
    const name = scene.add.text(dx + 88, y, "", ink(26)).setOrigin(0, 0.5)
    const setName = () => {
        name.setText(onlineName() ?? PLAYER.name).setScale(1)
        if (name.width > 196) name.setScale(196 / name.width)
    }
    setName()
    if (scene.scene.key !== "Profile") {
        scene.add
            .zone(dx + 158, y, 280, 60)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => scene.scene.start("Profile", data()))
    }
    return setName
}

// A message that shows just above the board's bottom edge, over any pop-up, and fades out.
// Returns the function that shows it.
function addToast(scene: Scene, bottom = contentBottom("hub")): (text: string) => void {
    const toast: GameObjects.Text = scene.add
        .text(W / 2, bottom - 10, "", {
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

export {
    addPageFrame,
    addBoard,
    addPlank,
    openLeaderboard,
    addToast,
    navTile,
    HELP_BUTTON,
    contentTop,
    contentBottom,
    contentArea,
    CONTENT,
    TAB_SCENES
}
export type { HubTab, Rect, Area }
