// How to play: four short panels, paged with Back / Next, opened from the title screen.
// It gets the title screen's selected mode and hands it back. See specs/ui.md.
import { GameObjects, Scene } from "phaser"
import type { GameMode } from "../../sim/types"
import { HOW_TO_PANELS, SHOW_AROUND_TEXT, howToPageText } from "../format"
import { MARGIN, body, ink, light } from "../theme"
import { Slice, addCover, addIcon } from "../art"
import { H, W, isWide, placeColumn } from "../wide"
import { Button } from "../views/Button"
import { startTutorial } from "../views/TutorialView"

const CARD_W = 600
const CARD_H = 640
const CARD_PAD = 36
const BUTTON_W = 220
const BUTTON_H = 80
const CLOSE = 72

type HowToData = { mode: GameMode }

export class HowTo extends Scene {
    private mode: GameMode
    private page: number
    private title: GameObjects.Text
    private body: GameObjects.Text
    private count: GameObjects.Text
    private back: Button
    private next: Button

    constructor() {
        super("HowTo")
    }

    init(data: Partial<HowToData>) {
        this.mode = data.mode ?? "survival"
        this.page = 0
    }

    create() {
        // In landscape the Backdrop's farm shows instead.
        const farm = addCover(this, "bg-farm").setVisible(!isWide())
        placeColumn(this, "middle", () => farm.setVisible(!isWide()))
        const [centerX, centerY] = [W / 2, H / 2]

        const titleY = centerY - CARD_H / 2 - 90
        new Slice(this, "ui-frame-wood", centerX, titleY, 420, 96)
        this.add.text(centerX, titleY, "How to play", light(46, "#4a2a10")).setOrigin(0.5)
        new Slice(this, "ui-frame-wood", centerX, centerY, CARD_W + 36, CARD_H + 36)
        new Slice(this, "ui-card-parchment", centerX, centerY, CARD_W, CARD_H)
        this.title = this.add
            .text(centerX, centerY - CARD_H / 2 + CARD_PAD, "", ink(36, { align: "center" }))
            .setOrigin(0.5, 0)
        this.body = this.add
            .text(
                centerX - CARD_W / 2 + CARD_PAD,
                centerY - CARD_H / 2 + CARD_PAD + 80,
                "",
                body(26, { lineSpacing: 8, wordWrap: { width: CARD_W - CARD_PAD * 2 } })
            )
            .setOrigin(0)
        this.count = this.add
            .text(centerX, centerY + CARD_H / 2 - CARD_PAD, "", ink(22))
            .setOrigin(0.5, 1)

        const buttonY = centerY + CARD_H / 2 + 30 + BUTTON_H / 2
        const offset = (BUTTON_W + 30) / 2
        this.back = new Button(
            this,
            centerX - offset,
            buttonY,
            BUTTON_W,
            BUTTON_H,
            "Back",
            () => this.turn(-1),
            { fontSize: 32, style: "neutral", icon: "ui-icon-back", iconSize: 44 }
        )
        this.next = new Button(
            this,
            centerX + offset,
            buttonY,
            BUTTON_W,
            BUTTON_H,
            "Next",
            () => this.turn(1),
            { fontSize: 32, style: "green" }
        )
        new Button(
            this,
            centerX,
            buttonY + BUTTON_H + 12,
            320,
            64,
            SHOW_AROUND_TEXT,
            () => startTutorial(this, { mode: this.mode }),
            { fontSize: 24, style: "yellow" }
        )
        const close = addIcon(
            this,
            "ui-icon-close",
            W - MARGIN - CLOSE / 2,
            MARGIN + CLOSE / 2,
            CLOSE
        )
        close.setInteractive({ useHandCursor: true }).on("pointerdown", () => this.close())

        const keys = this.input.keyboard!
        keys.on("keydown-LEFT", () => this.turn(-1))
        keys.on("keydown-RIGHT", () => this.turn(1))
        keys.on("keydown-ESC", () => this.close())

        this.show()
    }

    // Back and Next. Next on the last panel is Done, which closes the screen.
    private turn(by: number): void {
        const page = this.page + by
        if (page < 0) return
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

    private close(): void {
        this.scene.start("MainMenu", { mode: this.mode })
    }
}
