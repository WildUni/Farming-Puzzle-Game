// How content comes in: a short slide when switching tabs, and a rise, one group after another,
// when a page, a pop-up or a list appears. Everything moves by steps rather than to a fixed place,
// so an object moved meanwhile still ends up right. Players who ask for less motion get a fade
// only. See specs/ui.md ("Motion").
import type { GameObjects, Scene } from "phaser"
import { Slice } from "../art"

const SLIDE_MS = 200
const SLIDE_PX = 36
const RISE_MS = 240
const RISE_PX = 28
const STAGGER_MS = 160 // from the first group to the last

type Movable = GameObjects.GameObject & {
    x: number
    y: number
    alpha?: number
    visible?: boolean
}
type Item = { object: GameObjects.GameObject; delay: number }
type Move = { dx?: number; dy?: number; ms: number; fade?: boolean; ease?: (t: number) => number }

const running = new WeakMap<GameObjects.GameObject, () => void>()

function easeOut(t: number): number {
    return 1 - (1 - t) ** 4
}

function lessMotion(): boolean {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

// Brings each item from (dx, dy) away to where it stands now, fading in unless `fade` is false.
function bringIn(
    scene: Scene,
    list: Item[],
    { dx = 0, dy = 0, ms, fade = true, ease = easeOut }: Move,
    onDone: () => void = () => {}
): void {
    if (lessMotion()) [dx, dy] = [0, 0]
    const items = list.map(({ object, delay }) => {
        running.get(object)?.() // finish the move it is still in
        const movable = object as Movable
        return { object: movable, delay, alpha: movable.alpha, away: 0 }
    })
    const move = (at: number) => {
        for (const item of items) {
            const { object, alpha, delay } = item
            if (!object.scene) continue // destroyed meanwhile
            const shown = ease(Math.min(1, Math.max(0, (at - delay) / ms)))
            object.x += (1 - shown - item.away) * dx
            object.y += (1 - shown - item.away) * dy
            item.away = 1 - shown
            if (fade && alpha !== undefined) object.alpha = alpha * shown
        }
    }
    const end = ms + Math.max(0, ...items.map((i) => i.delay))
    const tween = scene.tweens.addCounter({
        from: 0,
        to: end,
        duration: end,
        onUpdate: (t) => move(t.getValue() ?? end),
        onComplete: () => finish()
    })
    const finish = () => {
        move(end)
        tween.remove()
        for (const { object } of items) running.delete(object)
        onDone()
    }
    for (const { object } of items) running.set(object, finish)
    move(0)
}

// Slides `objects` in to where they stand now: from the right for `direction` 1, from the left
// for -1, not at all for 0.
function slideIn(scene: Scene, objects: GameObjects.GameObject[], direction: number): void {
    if (direction === 0) return
    const items = objects.map((object) => ({ object, delay: 0 }))
    bringIn(scene, items, { dx: SLIDE_PX * direction, ms: SLIDE_MS })
}

// Raises `objects` into place from top to bottom, and a little from left to right. What sits on a
// card (the largest Slice around it) moves with it. `wait`: ms before the first one.
function riseIn(
    scene: Scene,
    objects: GameObjects.GameObject[],
    { wait = 0, stagger = STAGGER_MS, dy = RISE_PX } = {}
): void {
    const shown = (objects as Movable[]).filter((o) => o.visible !== false)
    if (shown.length === 0) return
    const cards = shown.filter((o) => o instanceof Slice).sort((a, b) => b.w * b.h - a.w * a.h)
    const places = shown.map((object) => {
        const card = cards.find(
            ({ x, y, w, h }) =>
                Math.abs(object.x - x) <= w / 2 + 1 && Math.abs(object.y - y) <= h / 2 + 1
        )
        const { x, y } = card ?? object
        return y + x / 4
    })
    const [first, last] = [Math.min(...places), Math.max(...places)]
    const items = shown.map((object, i) => ({
        object,
        delay: wait + (stagger * (places[i] - first)) / Math.max(1, last - first)
    }))
    bringIn(scene, items, { dy, ms: RISE_MS })
}

// Raises what `objects` gives once everything made in this frame is there, before it is drawn.
function riseInNext(scene: Scene, objects: () => GameObjects.GameObject[], dy = RISE_PX): void {
    scene.events.once("prerender", () =>
        riseIn(
            scene,
            objects().filter((o) => o.scene),
            { stagger: 0, dy }
        )
    )
}

export { bringIn, slideIn, riseIn, riseInNext, easeOut, lessMotion, SLIDE_MS }
