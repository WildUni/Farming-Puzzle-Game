// Tabs inside a hub page's board: a segmented control on a recessed wooden track. The open
// tab is blue with light text; the others are cream. The blue slides to the tab picked. See
// specs/ui.md.
import type { Scene } from "phaser"
import { Slice } from "../art"
import { Button } from "./Button"
import { SLIDE_MS } from "./slide"

export class BoardTabs<T extends string> {
    private buttons: { key: T; button: Button }[]
    private open: T | null = null
    private pill: Slice // drawn over the tabs, under their labels, while it slides

    // (cx, y) is the control's centre; `w` its full width. `onSelect` runs when a tab is tapped.
    constructor(
        private scene: Scene,
        keys: readonly T[],
        cx: number,
        y: number,
        w: number,
        onSelect: (key: T) => void,
        fontSize = 24
    ) {
        const h = 64
        new Slice(scene, "ui-switch-track", cx, y, w, h)
        const pad = 6
        const segW = (w - 2 * pad) / keys.length
        this.buttons = keys.map((key, i) => ({
            key,
            button: new Button(
                scene,
                cx - w / 2 + pad + segW / 2 + i * segW,
                y,
                segW - 4,
                h - 12,
                key,
                () => onSelect(key),
                { style: "neutral", selectedStyle: "blue", fontSize }
            )
        }))
        this.pill = new Slice(scene, "ui-button-blue", cx, y, segW - 4, h - 12).setVisible(false)
    }

    // Opens a tab. Returns which way that moved: 1 to the right, -1 to the left, 0 when it was
    // open already or is the first one shown.
    select(key: T): number {
        const index = (k: T) => this.buttons.findIndex((b) => b.key === k)
        if (key === this.open) return 0
        const from = this.open === null ? null : this.buttons[index(this.open)].button
        const to = this.buttons[index(key)].button
        const direction = this.open === null ? 0 : Math.sign(index(key) - index(this.open))
        this.open = key
        for (const b of this.buttons) b.button.setSelected(false)
        if (from === null) {
            to.setSelected(true)
            return 0
        }
        this.scene.tweens.killTweensOf(this.pill)
        // Picked again mid-slide, it carries on from where it is.
        if (!this.pill.visible) this.pill.x = from.x
        this.pill.setVisible(true)
        this.scene.tweens.add({
            targets: this.pill,
            x: to.x,
            duration: SLIDE_MS,
            ease: "Cubic.easeOut",
            onComplete: () => {
                this.pill.setVisible(false)
                to.setSelected(true)
            }
        })
        return direction
    }
}
