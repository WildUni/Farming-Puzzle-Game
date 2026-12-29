// A turning ring that shows something is loading. Destroying it stops it.
import type { GameObjects, Scene } from "phaser"
import { addIcon } from "../art"

const TURN_MS = 900

function addSpinner(scene: Scene, x: number, y: number, size: number): GameObjects.Image {
    const ring = addIcon(scene, "fx-progress-ring-2", x, y, size)
    const turn = scene.tweens.add({ targets: ring, angle: 360, duration: TURN_MS, repeat: -1 })
    ring.once("destroy", () => turn.remove())
    return ring
}

export { addSpinner }
