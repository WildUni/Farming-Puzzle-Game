// A pill button from the art pack with a centred label and an optional icon on its left. Used
// across the play screen, the shop page, the pop-ups and the hub pages.
// Styles: green (go), yellow (selected, prices), blue (tools), neutral (cream), red (alarm).
// Disabled buttons are greyed out and ignore clicks. A selected button switches to its
// `selectedStyle` (yellow by default). Every repaint sets the label's whole style (theme.ts's
// ink and light both say what outline they have), so a label never keeps a stale outline.
import { GameObjects, Scene } from "phaser"
import { ART, ink, light } from "../theme"
import { Slice, fitIcon } from "../art"

type ButtonStyle = "green" | "yellow" | "neutral" | "blue" | "red"

type ButtonOptions = {
    fontSize?: number
    style?: ButtonStyle
    selectedStyle?: ButtonStyle
    icon?: string // texture key drawn left of the label
    iconSize?: number
    depth?: number
}

const KEYS: Record<ButtonStyle, string> = {
    green: "ui-button-green",
    yellow: "ui-button-yellow",
    neutral: "ui-button-neutral",
    blue: "ui-button-blue",
    red: "ui-button-neutral" // tinted red
}

const STROKES: Partial<Record<ButtonStyle, string>> = {
    green: "#214903",
    blue: "#0f4a73",
    red: "#6b1410"
}

const RED_TINT = 0xff8a7a

export class Button {
    readonly bg: Slice
    readonly label: GameObjects.Text
    readonly icon: GameObjects.Image | null
    private zone: GameObjects.Zone
    private enabled = true
    private selected = false
    private style: ButtonStyle
    private selectedStyle: ButtonStyle
    private fontSize: number
    private iconSize: number

    // (x, y) is the button's centre.
    constructor(
        scene: Scene,
        x: number,
        y: number,
        w: number,
        h: number,
        text: string,
        onClick: () => void,
        options: ButtonOptions = {}
    ) {
        this.style = options.style ?? "green"
        this.selectedStyle = options.selectedStyle ?? "yellow"
        this.fontSize = options.fontSize ?? 20
        this.iconSize = options.iconSize ?? Math.round(h * 0.7)
        const depth = options.depth ?? 0
        this.bg = new Slice(scene, KEYS[this.style], x, y, w, h).setDepth(depth)
        this.icon =
            options.icon === undefined
                ? null
                : fitIcon(
                      scene.add.image(x, y, options.icon),
                      options.icon,
                      this.iconSize
                  ).setDepth(depth + 1)
        this.label = scene.add
            .text(x, y, text, { align: "center", lineSpacing: -2 })
            .setOrigin(0.5)
            .setDepth(depth + 1)
        this.zone = scene.add
            .zone(x, y, w, h)
            .setDepth(depth + 2)
            .setInteractive({ useHandCursor: true })
            .on("pointerover", () => this.enabled && this.press(1.04))
            .on("pointerout", () => this.press(1))
            .on("pointerdown", () => {
                if (!this.enabled) return
                this.press(0.95)
                // Released anywhere (often over a pop-up the click opened), it springs back.
                scene.input.once("pointerup", () => this.zone.active && this.press(1))
                onClick()
            })
            .on("pointerup", () => this.press(1))
        this.layout()
        this.paint()
    }

    // Every part, back to front (for moving the button into a container such as a ScrollList).
    get objects(): GameObjects.GameObject[] {
        return this.icon === null
            ? [this.bg, this.label, this.zone]
            : [this.bg, this.icon, this.label, this.zone]
    }

    get bottom(): number {
        return this.bg.y + this.bg.h / 2
    }

    get x(): number {
        return this.bg.x
    }

    get y(): number {
        return this.bg.y
    }

    setText(text: string): this {
        if (this.label.text !== text) {
            this.label.setText(text)
            this.layout()
        }
        return this
    }

    setIcon(key: string): this {
        if (this.icon !== null) fitIcon(this.icon, key, this.iconSize)
        return this
    }

    setEnabled(enabled: boolean): this {
        if (enabled === this.enabled) return this
        this.enabled = enabled
        this.paint()
        return this
    }

    setSelected(selected: boolean): this {
        if (selected === this.selected) return this
        this.selected = selected
        this.paint()
        return this
    }

    setFontSize(fontSize: number): this {
        if (fontSize === this.fontSize) return this
        this.fontSize = fontSize
        this.paint()
        return this
    }

    setStyle(style: ButtonStyle): this {
        if (style === this.style) return this
        this.style = style
        this.paint()
        return this
    }

    setVisible(visible: boolean): this {
        // A button hidden while pressed or pointed at never gets its pointerup or pointerout.
        this.press(1)
        this.bg.setVisible(visible)
        this.label.setVisible(visible)
        this.icon?.setVisible(visible)
        this.zone.setVisible(visible)
        this.zone.input!.enabled = visible
        return this
    }

    setAlpha(alpha: number): this {
        this.bg.setAlpha(alpha)
        this.label.setAlpha(alpha)
        this.icon?.setAlpha(alpha)
        return this
    }

    resize(w: number, h: number): this {
        if (w === this.bg.w && h === this.bg.h) return this
        this.bg.resize(w, h)
        this.zone.setSize(w, h)
        this.zone.input!.hitArea.setSize(w, h)
        return this
    }

    moveTo(x: number, y: number): this {
        this.bg.setPosition(x, y)
        this.zone.setPosition(x, y)
        this.layout()
        return this
    }

    destroy(): void {
        this.bg.destroy()
        this.label.destroy()
        this.icon?.destroy()
        this.zone.destroy()
    }

    // Icon on the left and the label beside it, the pair centred on the button.
    private layout(): void {
        const { x, y } = this.bg
        if (this.icon === null) {
            this.label.setPosition(x, y)
            return
        }
        const gap = this.label.text === "" ? 0 : 8
        const total = this.icon.displayWidth + gap + this.label.width
        const left = x - total / 2
        this.icon.setPosition(left + this.icon.displayWidth / 2, y)
        this.label.setPosition(left + this.icon.displayWidth + gap + this.label.width / 2, y)
    }

    private press(scale: number): void {
        for (const part of [this.bg, this.label]) part.setScale(scale)
        if (this.icon !== null) this.icon.setScale((this.iconSize / iconSide(this.icon)) * scale)
    }

    private paint(): void {
        const style = this.selected ? this.selectedStyle : this.style
        this.bg.setKey(KEYS[style])
        if (!this.enabled) this.bg.setTint(ART.grey)
        else if (style === "red") this.bg.setTint(RED_TINT)
        else this.bg.clearTint()
        const stroke = STROKES[style]
        this.label.setStyle(
            stroke === undefined
                ? ink(this.fontSize, { align: "center" })
                : light(this.fontSize, stroke, { align: "center" })
        )
        this.label.setAlpha(this.enabled ? 1 : 0.65)
        this.icon?.setAlpha(this.enabled ? 1 : 0.6)
        this.zone.input!.cursor = this.enabled ? "pointer" : "default"
        this.layout()
    }
}

function iconSide(image: GameObjects.Image): number {
    return Math.max(image.width, image.height)
}

export type { ButtonStyle, ButtonOptions }
