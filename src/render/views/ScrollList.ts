// A list that scrolls up and down inside a fixed window on the screen: the in-run shop's
// storage rows and owned upgrades, the hub pages' crop rows, power-up cards, store cards and
// run history, and the pre-run sheet's pick pages. See specs/ui.md ("Lists").
// - Items go in `content`, a container whose y = 0 is the window's top edge; x stays the
//   screen's x. After filling it, say how tall it is with setContentHeight.
// - What lies outside the window is clipped by a mask, and taps there are ignored (every
//   interactive object added is clipped to the window too).
// - Drag (mouse or touch) or the mouse wheel scrolls it; a thin bar on the right shows where
//   the window is, when there is more than fits.
// - A tap that becomes a drag must not also press a button, so buttons in the list wrap their
//   click in tap(): it runs on release, and only when the pointer didn't drag.
import { Cameras } from "phaser"
import type { GameObjects, Input, Scene } from "phaser"
import { H, W, localPoint, onLayout, pageOnCanvas } from "../wide"
import type { Button } from "./Button"

const DRAG_START = 10 // px the pointer moves before a press turns into a drag
const BAR_W = 6
const BAR_MIN = 36

type Window = { left: number; top: number; width: number; height: number }

export class ScrollList {
    readonly left: number
    readonly top: number
    readonly width: number
    readonly height: number
    readonly content: GameObjects.Container
    private scene: Scene
    private hit: GameObjects.Zone
    private maskShape: GameObjects.Graphics
    private maskView: Cameras.Scene2D.Camera
    private bar: GameObjects.Graphics
    private scroll = 0
    private contentHeight = 0
    private shown = true
    private destroyed = false
    private drag: { startY: number; startScroll: number; moved: boolean } | null = null
    private pendingTap: (() => void) | null = null
    private clipped = new WeakSet<GameObjects.GameObject>()

    constructor(scene: Scene, area: Window, depth = 0) {
        this.scene = scene
        this.left = area.left
        this.top = area.top
        this.width = area.width
        this.height = area.height
        // Under the content: a press on a gap between rows still starts a drag.
        this.hit = scene.add
            .zone(area.left, area.top, area.width, area.height)
            .setOrigin(0)
            .setDepth(depth)
            .setInteractive()
        this.content = scene.add.container(0, area.top).setDepth(depth)
        this.maskShape = scene.make.graphics({}, false)
        this.maskShape.fillStyle(0xffffff, 1).fillRect(area.left, area.top, area.width, area.height)
        this.content.enableFilters()
        this.content.filtersAutoFocus = false
        this.content.filtersFocusContext = true
        this.maskView = new Cameras.Scene2D.Camera(0, 0, W, H)
        this.maskView.setScene(scene, false)
        this.aimMask()
        this.content.filters!.external.addMask(this.maskShape, false, this.maskView)
        onLayout(scene, () => this.aimMask())
        this.bar = scene.add.graphics().setDepth(depth + 1)

        scene.input.on("pointerdown", this.onDown, this)
        scene.input.on("pointermove", this.onMove, this)
        scene.input.on("pointerup", this.onUp, this)
        scene.input.on("wheel", this.onWheel, this)
        scene.events.once("shutdown", () => this.destroy())
    }

    // Phaser draws a masked container, and its mask, on textures the size of the canvas, and leaves
    // out where the scene's camera sits on it. So both are aimed at the page's column (see
    // wide.ts), again whenever the layout changes.
    private aimMask(): void {
        if (this.destroyed) return
        const { x, y, zoom } = pageOnCanvas(this.scene)
        const { width, height } = this.scene.scale
        // A camera zooms around its centre.
        const scrollX = (width / 2 - x) / zoom - width / 2
        const scrollY = (height / 2 - y) / zoom - height / 2
        this.content.setFilterSize(width, height)
        this.content.filterCamera!.setZoom(zoom).setScroll(scrollX, scrollY)
        this.maskView.setSize(width, height).setZoom(zoom).setScroll(scrollX, scrollY)
        this.maskView.preRender()
    }

    // Adds objects to the list, at y relative to the window's top. Make objects interactive
    // before adding them, so their taps can be clipped to the window.
    add(...objects: GameObjects.GameObject[]): this {
        this.content.add(objects)
        for (const o of objects) this.clip(o)
        return this
    }

    // Moves a button into the list. Wrap its onClick in tap() when making it.
    addButton(button: Button): Button {
        this.add(...button.objects)
        return button
    }

    // A click handler that waits for the release, and is dropped if the press became a drag.
    tap(fn: () => void): () => void {
        return () => {
            if (this.shown) this.pendingTap = fn
        }
    }

    // How tall the content is; scrolls back inside the new range if needed.
    setContentHeight(h: number): this {
        this.contentHeight = h
        this.scrollTo(this.scroll)
        return this
    }

    // Destroys everything in the list, keeping the scroll position for what is added next.
    clear(): this {
        this.content.removeAll(true)
        this.pendingTap = null
        return this
    }

    get scrollY(): number {
        return this.scroll
    }

    scrollTo(y: number): this {
        const max = Math.max(0, this.contentHeight - this.height)
        this.scroll = Math.round(Math.min(max, Math.max(0, y)))
        this.content.y = this.top - this.scroll
        this.drawBar()
        return this
    }

    setVisible(visible: boolean): this {
        this.shown = visible
        this.content.setVisible(visible)
        this.bar.setVisible(visible)
        this.hit.input!.enabled = visible
        if (!visible) {
            this.drag = null
            this.pendingTap = null
        }
        return this
    }

    destroy(): void {
        if (this.destroyed) return
        this.destroyed = true
        this.scene.input.off("pointerdown", this.onDown, this)
        this.scene.input.off("pointermove", this.onMove, this)
        this.scene.input.off("pointerup", this.onUp, this)
        this.scene.input.off("wheel", this.onWheel, this)
        this.content.destroy()
        this.maskShape.destroy()
        this.hit.destroy()
        this.bar.destroy()
    }

    // ------------------------------------------------------------------------------------------

    private inside(x: number, y: number): boolean {
        return (
            x >= this.left &&
            x <= this.left + this.width &&
            y >= this.top &&
            y <= this.top + this.height
        )
    }

    private under(pointer: Input.Pointer): boolean {
        const { x, y } = localPoint(this.scene, pointer)
        return this.inside(x, y)
    }

    // True for the list's own objects: the press zone, or anything inside the content.
    private owns(object: GameObjects.GameObject | undefined): boolean {
        if (object === undefined || object === this.hit) return true
        let parent = object.parentContainer
        while (parent !== null && parent !== undefined) {
            if (parent === this.content) return true
            parent = parent.parentContainer
        }
        return false
    }

    // Taps on an interactive object count only inside the window (and while the list shows).
    private clip(object: GameObjects.GameObject): void {
        const container = object as GameObjects.Container
        if (Array.isArray(container.list)) for (const child of container.list) this.clip(child)
        const input = object.input
        if (input === null || input === undefined || this.clipped.has(object)) return
        this.clipped.add(object)
        const original = input.hitAreaCallback
        const shape = object as unknown as GameObjects.Components.Transform & {
            displayOriginX: number
            displayOriginY: number
        }
        input.hitAreaCallback = (
            area: unknown,
            x: number,
            y: number,
            go: GameObjects.GameObject
        ) => {
            if (!this.shown || !original(area, x, y, go)) return false
            const at = shape
                .getWorldTransformMatrix()
                .transformPoint(x - shape.displayOriginX, y - shape.displayOriginY)
            return this.inside(at.x, at.y)
        }
    }

    private onDown(pointer: Input.Pointer, over: GameObjects.GameObject[]): void {
        if (!this.shown || !this.under(pointer) || !this.owns(over[0])) return
        const startY = localPoint(this.scene, pointer).y
        this.drag = { startY, startScroll: this.scroll, moved: false }
    }

    private onMove(pointer: Input.Pointer): void {
        if (this.drag === null || !pointer.isDown) return
        const dy = localPoint(this.scene, pointer).y - this.drag.startY
        if (!this.drag.moved && Math.abs(dy) < DRAG_START) return
        if (!this.drag.moved) {
            this.drag.moved = true
            this.pendingTap = null
        }
        this.scrollTo(this.drag.startScroll - dy)
    }

    private onUp(): void {
        const tap = this.pendingTap
        const dragged = this.drag?.moved ?? false
        this.pendingTap = null
        this.drag = null
        if (tap !== null && !dragged) tap()
    }

    private onWheel(
        pointer: Input.Pointer,
        over: GameObjects.GameObject[],
        _dx: number,
        dy: number
    ): void {
        if (!this.shown || !this.under(pointer) || !this.owns(over[0])) return
        this.scrollTo(this.scroll + dy)
    }

    private drawBar(): void {
        this.bar.clear()
        if (this.contentHeight <= this.height) return
        const x = this.left + this.width - BAR_W - 2
        const thumb = Math.max(BAR_MIN, (this.height * this.height) / this.contentHeight)
        const share = this.scroll / (this.contentHeight - this.height)
        const y = this.top + share * (this.height - thumb)
        this.bar.fillStyle(0x6b3f1a, 0.18).fillRoundedRect(x, this.top, BAR_W, this.height, 3)
        this.bar.fillStyle(0x6b3f1a, 0.6).fillRoundedRect(x, y, BAR_W, thumb, 3)
    }
}
