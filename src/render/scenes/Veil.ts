// Darkens the columns beside a pop-up in landscape, and the edges of the window, so the shade
// behind it covers everything. Always running, over every other scene. Shows nothing in
// portrait, where a page's own shade is enough.
import { Scene } from "phaser"
import type { GameObjects } from "phaser"
import { COLORS } from "../theme"
import { shadesUp } from "../views/shade"
import { H, STRIPS, isWide } from "../wide"

export class Veil extends Scene {
    private covers: { x: number; rect: GameObjects.Rectangle }[] = []

    constructor() {
        super("Veil")
    }

    create() {
        this.covers = STRIPS.map(({ x, w }) => ({
            x,
            rect: this.add
                .rectangle(x, 0, w, H, COLORS.shade)
                .setOrigin(0)
                .setVisible(false)
                .setInteractive()
                .on("pointerdown", () => {
                    // As if the pop-up's own shade was tapped: that closes some pop-ups.
                    const top = shadesUp().shades.pop()
                    top?.emit("pointerdown")
                })
        }))
    }

    update() {
        const { shades, alpha } = shadesUp()
        const shaded = new Set(shades.map((s) => s.scene.cameras.main.x))
        for (const { x, rect } of this.covers) {
            rect.setVisible(isWide() && shades.length > 0 && !shaded.has(x)).setFillStyle(
                COLORS.shade,
                alpha
            )
        }
    }
}
