// Short slide-and-fade for a page's or a tab's content, so it is clear which way the player
// moved. See specs/ui.md ("Tab switching").
import type { GameObjects, Scene } from "phaser"

const SLIDE_MS = 200
const SLIDE_PX = 36

type Slidable = GameObjects.GameObject & { x: number; alpha?: number }

const running = new WeakMap<GameObjects.GameObject, () => void>()

// Slides `objects` in to where they stand now: from the right for `direction` 1, from the left
// for -1, not at all for 0. They move by steps rather than to a fixed place, so one moved
// meanwhile still ends up right.
function slideIn(scene: Scene, objects: GameObjects.GameObject[], direction: number): void {
    if (direction === 0) return
    const items = (objects as Slidable[]).map((object) => {
        running.get(object)?.() // finish the slide it is still in
        return { object, alpha: object.alpha }
    })
    let offset = 0
    const move = (shown: number) => {
        const next = (1 - shown) * SLIDE_PX * direction
        for (const { object, alpha } of items) {
            if (!object.scene) continue // destroyed meanwhile
            object.x += next - offset
            if (alpha !== undefined) object.alpha = alpha * shown
        }
        offset = next
    }
    const tween = scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: SLIDE_MS,
        ease: "Cubic.easeOut",
        onUpdate: (t) => move(t.getValue() ?? 1),
        onComplete: () => finish()
    })
    const finish = () => {
        move(1)
        tween.remove()
        for (const { object } of items) running.delete(object)
    }
    for (const { object } of items) running.set(object, finish)
    move(0)
}

export { slideIn, SLIDE_MS }
