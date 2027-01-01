// How to play: four short panels, paged with Back / Next, in a drawer that slides in from the right
// over the page the player is on. The ×, a tap beside it, Esc or Done closes it. See specs/ui.md.
import type { GameObjects, Scene } from "phaser"
import { HOW_TO_PANELS, HOW_TO_TEXT, SHOW_AROUND_TEXT, howToPageText } from "../format"
import { body, ink } from "../theme"
import { Slice, addIcon } from "../art"
import { H, isWide, pageOnCanvas } from "../wide"
import { Button } from "./Button"
import type { ButtonOptions } from "./Button"
import { addShade } from "./shade"
import { bringIn, lessMotion } from "./slide"

const DEPTH = 100
const WIDE_W = 720
const PORTRAIT_W = 650
const IN_MS = 280
const OUT_MS = 180

const TOUR_KEY = "tutorial-step" // in the registry: the step the tour is on

// Goes to the hub and starts the tour from the first step (see TutorialView).
function startTutorial(scene: Scene, data: object): void {
    scene.registry.set(TOUR_KEY, 0)
    scene.scene.start("MainMenu", data)
}

class HowToDrawer {
    private page = 0
    private closing = false
    private shade: GameObjects.Rectangle
    private parts: GameObjects.GameObject[] = []
    private title: GameObjects.Text
    private body: GameObjects.Text
    private count: GameObjects.Text
    private back: Button
    private next: Button
    private w: number
    private keys: [string, () => void][]

    constructor(
        private scene: Scene,
        data: () => object
    ) {
        const w = (this.w = isWide() ? WIDE_W : PORTRAIT_W)
        const right = scene.scale.width - pageOnCanvas(scene).x // the window's edge
        const left = right - w
        const cx = left + w / 2
        this.shade = addShade(scene, DEPTH).on("pointerdown", () => this.close())
        const add = <T extends GameObjects.GameObject>(object: T, above = 1): T => {
            ;(object as unknown as { setDepth(d: number): void }).setDepth(DEPTH + above)
            this.parts.push(object)
            return object
        }
        const button = (
            x: number,
            y: number,
            size: [number, number],
            text: string,
            onClick: () => void,
            options: ButtonOptions
        ) => {
            const made = new Button(scene, x, y, ...size, text, onClick, {
                ...options,
                depth: DEPTH + 2
            })
            this.parts.push(...made.objects)
            return made
        }
        // The board runs off the window's right edge, and swallows its own taps.
        add(new Slice(scene, "ui-frame-wood", cx + 30, H / 2, w + 60, H + 40), 0)
        add(scene.add.zone(left, 0, w, H).setOrigin(0).setInteractive(), 0)
        add(scene.add.text(left + 48, 84, HOW_TO_TEXT, ink(46)).setOrigin(0, 0.5))
        const close = addIcon(scene, "ui-icon-close", right - 70, 84, 66)
        add(close.setInteractive({ useHandCursor: true }).on("pointerdown", () => this.close()))

        const [cardW, top, bottom] = [w - 76, 150, 1010]
        const mid = (top + bottom) / 2
        add(new Slice(scene, "ui-card-parchment", cx, mid, cardW, bottom - top), 0)
        this.title = add(scene.add.text(cx, top + 40, "", ink(36)).setOrigin(0.5, 0))
        const style = body(27, { lineSpacing: 9, wordWrap: { width: cardW - 76 } })
        this.body = add(scene.add.text(cx - cardW / 2 + 38, top + 122, "", style))
        this.count = add(scene.add.text(cx, bottom - 32, "", ink(22)).setOrigin(0.5, 1))

        const size: [number, number] = [(cardW - 24) / 2, 84]
        const dx = (size[0] + 24) / 2
        this.back = button(cx - dx, 1074, size, "Back", () => this.turn(-1), {
            fontSize: 32,
            style: "neutral",
            icon: "ui-icon-back",
            iconSize: 44
        })
        this.next = button(cx + dx, 1074, size, "Next", () => this.turn(1), {
            fontSize: 32,
            style: "green"
        })
        button(cx, 1178, [cardW, 72], SHOW_AROUND_TEXT, () => startTutorial(scene, data()), {
            fontSize: 26,
            style: "yellow"
        })
        this.show()

        this.keys = [
            ["keydown-LEFT", () => this.turn(-1)],
            ["keydown-RIGHT", () => this.turn(1)],
            ["keydown-ESC", () => this.close()]
        ]
        for (const [key, fn] of this.keys) scene.input.keyboard?.on(key, fn)

        bringIn(scene, [{ object: this.shade, delay: 0 }], { ms: OUT_MS })
        bringIn(scene, this.items(), { dx: w, ms: IN_MS, fade: lessMotion() })
    }

    private items() {
        return this.parts.map((object) => ({ object, delay: 0 }))
    }

    // Back and Next. Next on the last panel is Done, which closes the drawer.
    private turn(by: number): void {
        const page = this.page + by
        if (page < 0 || this.closing) return
        if (page >= HOW_TO_PANELS.length) {
            this.close()
            return
        }
        this.page = page
        this.show()
    }

    private show(): void {
        const panel = HOW_TO_PANELS[this.page]
        this.title.setText(panel.title)
        this.body.setText(panel.body)
        this.count.setText(howToPageText(this.page))
        this.back.setEnabled(this.page > 0)
        this.next.setText(this.page === HOW_TO_PANELS.length - 1 ? "Done" : "Next")
    }

    // Slides out the way it came. The page can be used again at once.
    private close(): void {
        if (this.closing) return
        this.closing = true
        for (const [key, fn] of this.keys) this.scene.input.keyboard?.off(key, fn)
        this.shade.destroy()
        for (const part of this.parts) part.disableInteractive()
        const out = (t: number) => 1 - t * t
        bringIn(
            this.scene,
            this.items(),
            { dx: this.w, ms: OUT_MS, fade: lessMotion(), ease: out },
            () => {
                for (const part of this.parts) part.destroy()
            }
        )
    }
}

// `data`: what the page hands to the next one, for the tour.
function openHowTo(scene: Scene, data: () => object): void {
    new HowToDrawer(scene, data)
}

export { openHowTo, TOUR_KEY }
