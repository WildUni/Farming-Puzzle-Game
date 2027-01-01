// Darkens the columns beside a pop-up in landscape, so the shade behind it covers everything. Always running, over every other scene. Shows nothing in
// portrait, where a page's own shade is enough.
import { Scene } from "phaser"
import type { GameObjects } from "phaser"
import { COLORS } from "../theme"
import { shadesUp } from "../views/shade"
import { COLUMNS, H, isWide } from "../wide"

export class Veil extends Scene {
    private covers: { x: number; rect: GameObjects.Rectangle }[] = []

    constructor() {
        super("Veil")
    }

    create() {
        this.covers = Object.values(COLUMNS).map(({ x, w }) => ({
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
        const cameras = shades.map((s) => s.scene.cameras.main)
        for (const { x, rect } of this.covers) {
            const shaded = cameras.some((c) => c.x <= x && c.x + c.width >= x + rect.width)
            rect.setVisible(isWide() && shades.length > 0 && !shaded).setFillStyle(
                COLORS.shade,
                alpha
            )
        }
    }
}
