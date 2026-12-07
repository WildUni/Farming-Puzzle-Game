// Tabs inside a hub page's board: a segmented control on a recessed wooden track. The open
// tab is blue with light text; the others are cream. See specs/ui.md.
import type { Scene } from "phaser"
import { Slice } from "../art"
import { Button } from "./Button"

export class BoardTabs<T extends string> {
    private buttons: { key: T; button: Button }[]

    // (cx, y) is the control's centre; `w` its full width. `onSelect` runs when a tab is tapped.
    constructor(
        scene: Scene,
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
    }

    select(key: T): void {
        for (const b of this.buttons) b.button.setSelected(b.key === key)
    }
}
