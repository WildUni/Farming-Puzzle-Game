// A pop-up on a hub page: a smaller board (the same frame as the page's board) centred over a
// dark shade. The ×, a tap on the shade or Esc closes it. Everything added to it (objects,
// buttons, scrolling lists) is destroyed when it closes. One that needs an answer can be made
// without those ways out. See specs/ui.md.
import type { GameObjects, Scene } from "phaser"
import { Slice, addIcon } from "../art"
import { addShade } from "./shade"
import { W } from "../wide"
import { Button } from "./Button"
import { ScrollList } from "./ScrollList"
import { SLIDE_MS, bringIn, riseInNext } from "./slide"

const DEPTH = 40
const FRAME_SCALE = 0.32

export class Popup {
    readonly top: number
    readonly left: number
    readonly cx: number
    readonly w: number
    private frame: GameObjects.GameObject[] = [] // the shade, the board and the x
    private parts: GameObjects.GameObject[] = []
    private buttons: Button[] = []
    private lists: ScrollList[] = []
    private onKey: () => void
    private open = true

    // A pop-up w x h, centred at y. `closable` false: only close() closes it.
    constructor(
        private scene: Scene,
        w: number,
        h: number,
        y = 640,
        closable = true
    ) {
        this.w = w
        this.cx = W / 2
        this.left = this.cx - w / 2
        this.top = y - h / 2
        const shade = addShade(scene, DEPTH)
        const board = new Slice(scene, "ui-frame", this.cx, y, w, h, FRAME_SCALE).setDepth(DEPTH)
        // The board swallows taps, so only the shade closes the pop-up.
        const blocker = scene.add.zone(this.cx, y, w, h).setDepth(DEPTH).setInteractive()
        this.frame.push(shade, board, blocker)
        this.onKey = () => this.close()
        if (closable) {
            shade.on("pointerdown", () => this.close())
            const close = addIcon(scene, "ui-icon-close", this.left + w - 30, this.top + 30, 56)
                .setDepth(DEPTH + 3)
                .setInteractive({ useHandCursor: true })
                .on("pointerdown", () => this.close())
            this.frame.push(close)
            scene.input.keyboard?.once("keydown-ESC", this.onKey)
        }
        scene.events.once("shutdown", () => (this.open = false))
        bringIn(scene, [{ object: shade, delay: 0 }], { ms: SLIDE_MS })
        riseInNext(scene, () => [
            ...this.frame.slice(1),
            ...this.parts,
            ...this.buttons.flatMap((b) => b.objects),
            ...this.lists.map((l) => l.content)
        ])
    }

    // False once closed or its page is gone: check it before touching the pop-up after a wait.
    get isOpen(): boolean {
        return this.open
    }

    // Adds objects drawn on the pop-up.
    add<T extends GameObjects.GameObject>(object: T): T {
        ;(object as unknown as { setDepth: (d: number) => void }).setDepth(DEPTH + 2)
        this.parts.push(object)
        return object
    }

    addButton(...args: ConstructorParameters<typeof Button>): Button {
        const [scene, x, y, w, h, text, onClick, options] = args
        const button = new Button(scene, x, y, w, h, text, onClick, {
            ...options,
            depth: DEPTH + 2
        })
        this.buttons.push(button)
        return button
    }

    // A scrolling list on the pop-up (see ScrollList), destroyed with it.
    addList(area: { left: number; top: number; width: number; height: number }): ScrollList {
        const list = new ScrollList(this.scene, area, DEPTH + 2)
        this.lists.push(list)
        return list
    }

    close(): void {
        this.open = false
        this.scene.input.keyboard?.off("keydown-ESC", this.onKey)
        this.clear()
        for (const p of this.frame) p.destroy()
        this.frame = []
    }

    // Removes everything added, to draw it again.
    clear(): void {
        this.scene.tweens.killTweensOf(this.parts)
        for (const p of this.parts) p.destroy()
        for (const b of this.buttons) b.destroy()
        for (const l of this.lists) l.destroy()
        this.parts = []
        this.buttons = []
        this.lists = []
    }
}
