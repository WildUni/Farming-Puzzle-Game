// Soft, pulsing shapes where something is still loading. Drawn in code, so they can show before the
// art is in. Destroying them stops the pulse.
import type { GameObjects, Scene } from "phaser"
import { lessMotion } from "./slide"

type Bar = { x: number; y: number; w: number; h: number } // (x, y) is the top-left corner

function addSkeleton(scene: Scene, bars: Bar[], radius = 12): GameObjects.Graphics {
    const shapes = scene.add.graphics().fillStyle(0xb98a55, 0.35)
    for (const { x, y, w, h } of bars) {
        shapes.fillRoundedRect(x, y, w, h, Math.min(radius, h / 2, w / 2))
    }
    if (lessMotion()) return shapes
    const pulse = scene.tweens.add({
        targets: shapes,
        alpha: 0.45,
        duration: 700,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut"
    })
    shapes.once("destroy", () => pulse.remove())
    return shapes
}

export { addSkeleton }
