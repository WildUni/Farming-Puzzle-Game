// The panels beside the landing page in landscape: the news on the left, the creators' message
// and feedback on the right. The Preloader opens and closes them. They are up while the art
// still loads, so they are drawn without it. See specs/ui.md, "Landing page".
import { Scene } from "phaser"
import type { GameObjects } from "phaser"
import {
    CREATORS_MESSAGE,
    CREATORS_SIGNATURE,
    CREATORS_TITLE,
    FEEDBACK_TEXT,
    FEEDBACK_TITLE,
    NEWS_ITEMS
} from "../news"
import { body, ink } from "../theme"
import { W, placeColumn } from "../wide"
import { Button } from "../views/Button"
import { openFeedback } from "../views/FeedbackView"
import { ScrollList } from "../views/ScrollList"
import { addSkeleton } from "../views/Skeleton"
import { riseIn } from "../views/slide"
import { LOADED_KEY } from "./Preloader"

const LEFT = 36
const WIDTH = W - 2 * LEFT
const INSET = 44
const TEXT_W = WIDTH - 2 * INSET
const TOP = 44
const BOTTOM = 1236
const FEEDBACK_TOP = 720

// A parchment sheet nailed to the wall, with a title. Taps on it don't start the game.
function addSheet(scene: Scene, top: number, bottom: number, title: string): void {
    const h = bottom - top
    const g = scene.add.graphics()
    g.fillStyle(0x4b260e, 0.35).fillRoundedRect(LEFT + 4, top + 10, WIDTH, h, 26)
    g.fillStyle(0xfff0d0, 1).fillRoundedRect(LEFT, top, WIDTH, h, 26)
    g.lineStyle(6, 0x7a431f, 1).strokeRoundedRect(LEFT, top, WIDTH, h, 26)
    g.lineStyle(3, 0xe0b77f, 1).strokeRoundedRect(LEFT + 9, top + 9, WIDTH - 18, h - 18, 18)
    for (const x of [LEFT + 30, LEFT + WIDTH - 30]) {
        g.fillStyle(0x6d3b16, 1).fillCircle(x, top + 30, 8)
        g.fillStyle(0xffd696, 0.6).fillCircle(x - 2, top + 28, 3)
    }
    scene.add.text(W / 2, top + 58, title, ink(38)).setOrigin(0.5)
    scene.add.zone(LEFT, top, WIDTH, h).setOrigin(0).setInteractive()
}

export class LandingLeft extends Scene {
    constructor() {
        super("LandingLeft")
    }

    create() {
        placeColumn(this, "left")
        addSheet(this, TOP, BOTTOM, "News")
        const left = LEFT + INSET
        const list = new ScrollList(this, {
            left,
            top: TOP + 106,
            width: WIDTH - INSET - 20,
            height: BOTTOM - TOP - 136
        })
        let y = 0
        const add = (text: string, style: ReturnType<typeof ink>, x = 0, gap = 8) => {
            const line = this.add.text(left + x, y, text, {
                ...style,
                wordWrap: { width: TEXT_W - x }
            })
            list.add(line)
            y += line.height + gap
        }
        const bullets = (heading: string, lines: string[]) => {
            if (lines.length === 0) return
            add(heading, ink(22, { color: "#3c7a12" }), 0, 6)
            for (const text of lines) {
                const dot: GameObjects.Arc = this.add.circle(left + 9, y + 15, 5, 0x7a431f)
                list.add(dot)
                add(text, body(24, { lineSpacing: 3 }), 28)
            }
            y += 6
        }
        for (const { date, title, updates, fixes } of NEWS_ITEMS) {
            add(date, body(20), 0, 2)
            add(title, ink(28))
            bullets("New", updates)
            bullets("Fixed", fixes)
            y += 30
        }
        list.setContentHeight(y - 36)
        riseIn(this, [...this.children.list])
    }
}

export class LandingRight extends Scene {
    private button: Button | null = null
    private waiting: GameObjects.Graphics // where the button will be

    constructor() {
        super("LandingRight")
    }

    create() {
        this.button = null
        placeColumn(this, "right")
        addSheet(this, TOP, FEEDBACK_TOP - 36, CREATORS_TITLE)
        const style = body(27, { lineSpacing: 8, wordWrap: { width: TEXT_W } })
        const message = this.add.text(LEFT + INSET, TOP + 124, CREATORS_MESSAGE, style)
        this.add
            .text(
                LEFT + WIDTH - INSET,
                message.y + message.height + 36,
                CREATORS_SIGNATURE,
                ink(26)
            )
            .setOrigin(1, 0)

        addSheet(this, FEEDBACK_TOP, BOTTOM, FEEDBACK_TITLE)
        this.add
            .text(W / 2, FEEDBACK_TOP + 180, FEEDBACK_TEXT, { ...style, align: "center" })
            .setOrigin(0.5)
        riseIn(this, [...this.children.list], { wait: 80 })
        const place = { x: W / 2 - 190, y: FEEDBACK_TOP + 307, w: 380, h: 86 }
        this.waiting = addSkeleton(this, [place], 40)
    }

    // The button needs the art.
    update() {
        if (this.button !== null || this.registry.get(LOADED_KEY) !== true) return
        this.waiting.destroy()
        const open = () => openFeedback(this)
        this.button = new Button(this, W / 2, FEEDBACK_TOP + 350, 380, 86, "Send feedback", open, {
            style: "green",
            fontSize: 30
        })
        riseIn(this, this.button.objects)
    }
}
