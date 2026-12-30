// A pick page over the pre-run sheet: the crop page (which 3 crops to bring) and the power-up
// page (what goes in one power-up slot). A framed board over a dark shade with a title and a
// line under it, a scrolling list of rows (ScrollList), and a footer with a count line and a
// Done button. Each row: a picture, a name, a detail line, and a button on the right. The ×
// and Esc close the page without keeping changes (the shade only blocks taps, so a stray tap
// can't lose picks). See specs/ui.md.
import type { GameObjects, Scene } from "phaser"
import { Slice, addIcon } from "../art"
import { body, ink } from "../theme"
import { H, W } from "../wide"
import { Button } from "./Button"
import type { ButtonStyle } from "./Button"
import { ScrollList } from "./ScrollList"

const BOARD_TOP = 110
const BOARD_BOTTOM = 1250
const FRAME_SCALE = 0.32
const SIDE = 26 // board left and right margin
const INSET = 50 // content inset inside the board
const LIST_TOP = BOARD_TOP + 160
const FOOTER_Y = BOARD_BOTTOM - 80
const LIST_BOTTOM = FOOTER_Y - 70
const ROW_H = 112
const ROW_GAP = 10
const BAR_ROOM = 14

type PickRow = {
    icon: string // texture key
    title: string
    detail: string
    button: string // the button's label
    style: ButtonStyle // yellow for what is picked
    enabled: boolean
    onTap: () => void
}

export class PickPage {
    private scene: Scene
    private depth: number
    private parts: GameObjects.GameObject[] = []
    private buttons: Button[] = []
    private list: ScrollList | null = null
    private title!: GameObjects.Text
    private subtitle!: GameObjects.Text
    private footer!: GameObjects.Text
    private done: Button | null = null
    private onKey = () => this.close()
    private isOpen = false

    // `onClose` runs whenever an open page closes (the sheet hides its seed field meanwhile:
    // an HTML field draws over the canvas).
    constructor(
        scene: Scene,
        depth: number,
        private onClose: () => void = () => {}
    ) {
        this.scene = scene
        this.depth = depth
    }

    get opened(): boolean {
        return this.isOpen
    }

    // Opens the page. `onDone` runs when Done is tapped (it closes the page itself); with no
    // `onDone` there is no Done button, and a row's tap does the work.
    open(title: string, subtitle: string, onDone?: () => void): void {
        this.close()
        this.isOpen = true
        const { scene } = this
        const d = this.depth
        const shade = scene.add
            .rectangle(0, 0, W, H, 0x000000, 0.5)
            .setOrigin(0)
            .setDepth(d)
            .setInteractive()
        const board = new Slice(
            scene,
            "ui-frame",
            W / 2,
            (BOARD_TOP + BOARD_BOTTOM) / 2,
            W - 2 * SIDE,
            BOARD_BOTTOM - BOARD_TOP,
            FRAME_SCALE
        ).setDepth(d)
        const close = addIcon(scene, "ui-icon-close", W - SIDE - 44, BOARD_TOP + 44, 60)
            .setDepth(d + 3)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => this.close())
        this.title = scene.add
            .text(SIDE + INSET, BOARD_TOP + 62, title, ink(38))
            .setOrigin(0, 0.5)
            .setDepth(d + 2)
        this.subtitle = scene.add
            .text(SIDE + INSET, BOARD_TOP + 116, subtitle, body(19))
            .setOrigin(0, 0.5)
            .setDepth(d + 2)
        this.footer = scene.add
            .text(SIDE + INSET, FOOTER_Y, "", ink(24))
            .setOrigin(0, 0.5)
            .setDepth(d + 2)
        this.parts.push(shade, board, close, this.title, this.subtitle, this.footer)
        this.list = new ScrollList(
            scene,
            {
                left: SIDE + INSET - 10,
                top: LIST_TOP,
                width: W - 2 * (SIDE + INSET) + 20,
                height: LIST_BOTTOM - LIST_TOP
            },
            d + 2
        )
        this.done = null
        if (onDone !== undefined) {
            this.done = new Button(
                scene,
                W - SIDE - INSET - 110,
                FOOTER_Y,
                220,
                76,
                "Done",
                onDone,
                {
                    style: "green",
                    fontSize: 30,
                    depth: d + 2
                }
            )
            this.buttons.push(this.done)
        }
        scene.input.keyboard?.on("keydown-ESC", this.onKey)
    }

    // Draws the rows, keeping the scroll position.
    setRows(rows: PickRow[], empty = ""): void {
        const list = this.list
        if (list === null) return
        list.clear()
        const left = list.left + 10
        const w = list.width - 20 - BAR_ROOM
        const cx = left + w / 2
        if (rows.length === 0) {
            list.add(
                this.scene.add
                    .text(cx, 120, empty, body(22, { align: "center", lineSpacing: 6 }))
                    .setOrigin(0.5)
            )
            list.setContentHeight(240)
            return
        }
        rows.forEach((row, i) => {
            const cy = ROW_H / 2 + i * (ROW_H + ROW_GAP)
            list.add(
                new Slice(this.scene, "ui-card-parchment", cx, cy, w, ROW_H),
                addIcon(this.scene, row.icon, left + 56, cy, 76),
                this.scene.add.text(left + 108, cy - 20, row.title, ink(26)).setOrigin(0, 0.5),
                this.scene.add
                    .text(
                        left + 108,
                        cy + 20,
                        row.detail,
                        body(17, { wordWrap: { width: w - 300 } })
                    )
                    .setOrigin(0, 0.5)
            )
            const button = new Button(
                this.scene,
                left + w - 92,
                cy,
                160,
                62,
                row.button,
                list.tap(row.onTap),
                { style: row.style, fontSize: 22 }
            ).setEnabled(row.enabled)
            list.addButton(button)
        })
        list.setContentHeight(rows.length * (ROW_H + ROW_GAP) - ROW_GAP)
    }

    // The footer's count line, and whether Done can be tapped.
    setFooter(text: string, canFinish = true, color?: string): void {
        this.footer?.setText(text).setColor(color ?? "#4b260e")
        this.done?.setEnabled(canFinish)
    }

    close(): void {
        if (!this.isOpen) return
        this.isOpen = false
        this.scene.input.keyboard?.off("keydown-ESC", this.onKey)
        for (const p of this.parts) p.destroy()
        for (const b of this.buttons) b.destroy()
        this.list?.destroy()
        this.parts = []
        this.buttons = []
        this.list = null
        this.done = null
        this.onClose()
    }
}

export type { PickRow }
