// The landscape layout, on a wider canvas. A page still draws on its own 720 x 1280, and its
// camera puts that in a column (the landing page; a little smaller at the sides), or sees the whole
// window around it (a hub page or a run). The layout follows the window's shape and can change at any time. See
// specs/ui.md, "Landscape".
import { Scene } from "phaser"
import type { Game, GameObjects, Input } from "phaser"
import { TURN_PHONE_TEXT } from "./format"
import { fitsWide, isPhone } from "./layoutRule"

type Column = "left" | "middle" | "right"

const W = 720
const H = 1280
const WIDE_W = 2276 // 16:9
const SIDE_W = (WIDE_W - W) / 2 // the space on each side of the middle column
// A side panel is centred in its space, and smaller so its wooden board and the farm show around
// it.
const SIDE_ZOOM = 0.93
const COLUMNS: Record<Column, { x: number; w: number; zoom: number }> = {
    left: { x: 0, w: SIDE_W, zoom: SIDE_ZOOM },
    middle: { x: SIDE_W, w: W, zoom: 1 },
    right: { x: SIDE_W + W, w: SIDE_W, zoom: SIDE_ZOOM }
}
// In landscape a hub page spans the window: the menu's wooden board on the left, and the page's wide
// one beside it. Its own 720 x 1280 is in the middle of the page's board.
const MENU_BOARD = { left: 30, w: 440 }
const PAGE_BOARD = { left: 500, w: WIDE_W - 530 }
const PAGE_CX = PAGE_BOARD.left + PAGE_BOARD.w / 2
// During a run there is a board on each side, with the field between them.
const RUN_BOARDS = [
    { left: 30, w: 560 },
    { left: WIDE_W - 590, w: 560 }
]
const PAGE_MIDDLE = WIDE_W / 2 // where the middle of a run's own 720 x 1280 is
// Both cameras see the whole window: a hub page's is centred on the page's board, a run's on the
// window.
const PLACES = {
    ...COLUMNS,
    page: { x: 0, w: 2 * PAGE_CX, zoom: 1 },
    run: { x: 0, w: WIDE_W, zoom: 1 }
}
type Place = keyof typeof PLACES
const BLEED = 60 // how far a side column's camera sees past the page's edges, rounded up

const LAYOUT_EVENT = "plot-rush-layout"
const SIDEWAYS_EVENT = "plot-rush-sideways"

let wide = false
let sideways = false

function isWide(): boolean {
    return wide
}

function isTouch(): boolean {
    return window.matchMedia("(pointer: coarse)").matches
}

function phone(): boolean {
    return isPhone(isTouch(), window.screen.width, window.screen.height)
}

function windowFitsWide(): boolean {
    return fitsWide({ w: window.innerWidth, h: window.innerHeight, phone: phone() })
}

// A phone held sideways. The window's shape can't tell: an open keyboard makes it wide too.
function heldSideways(): boolean {
    if (!phone()) return false
    const type = window.screen.orientation?.type
    return type === undefined
        ? window.innerWidth > window.innerHeight
        : type.startsWith("landscape")
}

function isField(e: Element | null): boolean {
    return e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement
}

// Called by Boot. Sets the layout for the window, and keeps it so as the window changes.
function initLayout(game: Game): void {
    const notice = document.createElement("div")
    notice.id = "turn-phone"
    notice.textContent = TURN_PHONE_TEXT
    document.body.append(notice)

    const check = () => {
        // A tablet's keyboard shrinks the window while the player types; wait for it to close.
        if (isTouch() && isField(document.activeElement)) return
        // Phaser refits the canvas when it notices the page's size changed, and can miss it when
        // the layout changes too, so measure first and always refit.
        game.scale.getParentBounds()
        const next = windowFitsWide()
        if (next !== wide) {
            wide = next
            game.scale.setGameSize(wide ? WIDE_W : W, H)
            game.events.emit(LAYOUT_EVENT)
        } else game.scale.refresh()
        const turned = heldSideways()
        if (turned !== sideways) {
            sideways = turned
            notice.classList.toggle("shown", sideways)
            if (sideways) game.events.emit(SIDEWAYS_EVENT)
        }
    }
    check()
    window.addEventListener("resize", check)
    window.screen.orientation?.addEventListener("change", check)
    document.addEventListener("focusout", () => setTimeout(check, 500))
}

// Runs `fn` on a game event while the scene is up.
function whileUp(scene: Scene, event: string, fn: () => void): void {
    scene.game.events.on(event, fn)
    scene.events.once("shutdown", () => scene.game.events.off(event, fn))
}

// Puts the scene's 720 x 1280 in a column (the whole canvas in portrait), and keeps it there
// when the layout changes; `onChange` runs after that. Call it first in create().
function placeColumn(scene: Scene, column: Place = "middle", onChange?: () => void): void {
    const place = () => {
        const { x, w, zoom } = wide ? PLACES[column] : { x: 0, w: W, zoom: 1 }
        scene.cameras.main
            .setViewport(x, 0, w, H)
            .setZoom(zoom)
            .setScroll((W - w) / 2, 0)
    }
    place()
    whileUp(scene, LAYOUT_EVENT, () => {
        place()
        onChange?.()
    })
}

// Runs `fn` after each layout change, once the scene is in its new place.
function onLayout(scene: Scene, fn: () => void): void {
    whileUp(scene, LAYOUT_EVENT, fn)
}

// Opens `panels` (scenes) beside this one in landscape, and closes them in portrait and when
// this scene goes. Call it after placeColumn.
function addSidePanels(scene: Scene, panels: string[]): void {
    const show = () => {
        for (const panel of panels) {
            if (wide) scene.scene.launch(panel)
            else scene.scene.stop(panel)
        }
    }
    show()
    onLayout(scene, show)
    scene.events.once("shutdown", () => {
        for (const panel of panels) scene.scene.stop(panel)
    })
}

function onSideways(scene: Scene, fn: () => void): void {
    whileUp(scene, SIDEWAYS_EVENT, fn)
}

// A text field centred at (x, y) on the scene's own 720 x 1280. Phaser scales page elements with
// the camera but leaves out where it sits on the canvas, so that is added here. It also puts a
// centred element off centre on a zoomed page, so the field is placed by its top-left corner.
function addField(
    scene: Scene,
    x: number,
    y: number,
    field: HTMLInputElement | HTMLTextAreaElement
): GameObjects.DOMElement {
    const dom = scene.add.dom(x, y, field)
    const left = x - dom.width / 2
    dom.setOrigin(0).setY(y - dom.height / 2)
    const place = () => {
        const camera = scene.cameras.main
        if (dom.scene) dom.setX(left + camera.x / camera.zoom)
    }
    place()
    onLayout(scene, place)
    return dom
}

// Where the scene's own (0, 0) is on the canvas, and how much smaller the page is drawn there.
function pageOnCanvas(scene: Scene): { x: number; y: number; zoom: number } {
    const { x, y, width, height, zoom } = scene.cameras.main
    return { x: x + (width - W * zoom) / 2, y: y + (height - H * zoom) / 2, zoom }
}

// Where the pointer is on the scene's own 720 x 1280.
function localPoint(scene: Scene, pointer: Input.Pointer): { x: number; y: number } {
    const { x, y, zoom } = pageOnCanvas(scene)
    return { x: (pointer.x - x) / zoom, y: (pointer.y - y) / zoom }
}

export {
    W,
    H,
    WIDE_W,
    SIDE_W,
    COLUMNS,
    MENU_BOARD,
    PAGE_BOARD,
    RUN_BOARDS,
    PAGE_MIDDLE,
    BLEED,
    isWide,
    initLayout,
    placeColumn,
    whileUp,
    onLayout,
    onSideways,
    addSidePanels,
    addField,
    localPoint,
    pageOnCanvas
}
export type { Column }
