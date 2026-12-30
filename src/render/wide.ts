// The landscape layout: three 720 px columns side by side on a wider canvas. A page still draws
// on its own 720 x 1280, and its camera puts that in a column, so a page is the same code in
// both layouts. The layout follows the window's shape and can change at any time. See
// specs/ui.md, "Landscape".
import { Scene } from "phaser"
import type { Game, GameObjects, Input } from "phaser"
import { TURN_PHONE_TEXT } from "./format"
import { fitsWide, isPhone } from "./layoutRule"

type Column = "left" | "middle" | "right"

const W = 720
const H = 1280
const WIDE_W = 2276 // 16:9
const SIDE = (WIDE_W - 3 * W) / 2 // what is left over beside the outer columns
const COLUMN_X: Record<Column, number> = { left: SIDE, middle: SIDE + W, right: SIDE + 2 * W }

// The canvas cut into its columns and the strips beside them.
const STRIPS = [
    { x: 0, w: SIDE },
    ...Object.values(COLUMN_X).map((x) => ({ x, w: W })),
    { x: WIDE_W - SIDE, w: SIDE }
]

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
function placeColumn(scene: Scene, column: Column = "middle", onChange?: () => void): void {
    const place = () => scene.cameras.main.setViewport(wide ? COLUMN_X[column] : 0, 0, W, H)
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

// A text field at (x, y) on the scene's own 720 x 1280. Phaser places page elements without the
// camera's position, so that is added here.
function addField(
    scene: Scene,
    x: number,
    y: number,
    field: HTMLInputElement | HTMLTextAreaElement
): GameObjects.DOMElement {
    const dom = scene.add.dom(x, y, field)
    const place = () => void (dom.scene && dom.setX(x + scene.cameras.main.x))
    place()
    onLayout(scene, place)
    return dom
}

// Where the pointer is on the scene's own 720 x 1280.
function localPoint(scene: Scene, pointer: Input.Pointer): { x: number; y: number } {
    const camera = scene.cameras.main
    return { x: pointer.x - camera.x, y: pointer.y - camera.y }
}

export {
    W,
    H,
    STRIPS,
    isWide,
    initLayout,
    placeColumn,
    whileUp,
    onLayout,
    onSideways,
    addSidePanels,
    addField,
    localPoint
}
export type { Column }
