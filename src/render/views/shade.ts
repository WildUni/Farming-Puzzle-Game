// The dark cover behind a pop-up. A page can only cover its own 720 x 1280, so in landscape the
// Veil scene covers the rest of the window whenever a shade is up. See specs/ui.md, "Landscape".
import type { GameObjects, Scene } from "phaser"
import { COLORS } from "../theme"
import { BLEED, H, W } from "../wide"

type Shade = GameObjects.GameObject & { visible: boolean }

const shades = new Map<Shade, number>() // every shade there is now, and how dark it is

// Has the Veil cover the rest of the window while `shade` is visible.
function spreadShade(shade: Shade, alpha: number): void {
    shades.set(shade, alpha)
    shade.once("destroy", () => shades.delete(shade))
}

// A cover over the whole page, and the space around it in a side column, that takes its taps. "pointerdown" on it fires for a tap anywhere
// on the darkened window.
function addShade(scene: Scene, depth: number, alpha = 0.45): GameObjects.Rectangle {
    const shade = scene.add
        .rectangle(-BLEED, -BLEED, W + 2 * BLEED, H + 2 * BLEED, COLORS.shade, alpha)
        .setOrigin(0)
        .setDepth(depth)
        .setInteractive()
    spreadShade(shade, alpha)
    return shade
}

// The visible shades, and how dark they are together.
function shadesUp(): { shades: Shade[]; alpha: number } {
    const up = [...shades].filter(([shade]) => shade.visible)
    return {
        shades: up.map(([shade]) => shade),
        alpha: 1 - up.reduce((light, [, alpha]) => light * (1 - alpha), 1)
    }
}

export { addShade, spreadShade, shadesUp }
