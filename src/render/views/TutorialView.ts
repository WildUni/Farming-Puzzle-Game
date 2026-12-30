// The tutorial: a tour of the hub pages, one step at a time (TUTORIAL_STEPS in format.ts). Each
// step dims its page except the spot it is about and the page's nav tile, with a card beside
// the spot. It starts by itself the first time a player reaches the hub, and again from How to
// play. The step is kept in the registry, so the tour carries on from page to page. In landscape
// the pages are side by side: each shows the steps about it and is dimmed for the others. See
// specs/ui.md.
import type { GameObjects, Scene } from "phaser"
import { setTutorialSeen } from "../../app/saves"
import { TUTORIAL_STEPS, tutorialButtons } from "../format"
import type { TutorialPage } from "../format"
import { Slice, addIcon } from "../art"
import { getSave, putSave } from "../saves"
import { ART, COLORS, body, ink } from "../theme"
import { accountOpen } from "./AccountView"
import { Button } from "./Button"
import type { ButtonOptions } from "./Button"
import { spreadShade } from "./shade"
import { BLEED, H, W, isWide, whileUp } from "../wide"
import { TAB_SCENES, navTile } from "./HubTabBar"
import type { Rect } from "./HubTabBar"

const STEP_KEY = "tutorial-step"
const STEP_EVENT = "plot-rush-tutorial" // landscape: the step in the registry changed

const DEPTH = 200 // over everything on the page
const SHADE = 0.6
const CARD_W = 600
const CARD_MID = 600 // the card's centre on a step without a spot
const GAP = 22 // between the spot and the card
const FRAME_SCALE = 0.32

// Goes to the hub and starts the tour from the first step.
function startTutorial(scene: Scene, data: object): void {
    scene.registry.set(STEP_KEY, 0)
    scene.scene.start(TAB_SCENES.hub, data)
}

// Every hub page calls this last, with where its spots are. Shows the tour's step when it is
// on this page. `data` is what the page hands to the next one.
function addTutorial(
    scene: Scene,
    page: TutorialPage,
    spots: Record<string, Rect>,
    data: () => object
): void {
    let step = scene.registry.get(STEP_KEY) as number | undefined
    // A tour cut short (the player was logged out) starts over.
    if (step !== undefined && !isWide() && TUTORIAL_STEPS[step].page !== page) step = undefined
    if (step === undefined && page === "hub" && !getSave(scene).tutorialSeen) step = 0
    if (step === undefined) scene.registry.remove(STEP_KEY)
    // An account without a username picks one first; the page then restarts.
    else if (accountOpen()) return
    if (step === undefined && !isWide()) return
    const view = new TutorialView(scene, page, spots, data)
    if (step !== undefined) view.show(step)
    if (isWide()) {
        whileUp(scene, STEP_EVENT, () => view.follow())
        // The pages beside this one may be up already.
        if (step !== undefined) scene.game.events.emit(STEP_EVENT)
    }
}

class TutorialView {
    private parts: { destroy(): void }[] = []
    private step = 0
    private shown: number | null = null // the step whose card is up

    constructor(
        private scene: Scene,
        private page: TutorialPage,
        private spots: Record<string, Rect>,
        private data: () => object
    ) {
        const keys = scene.input.keyboard
        keys?.on("keydown-LEFT", () => this.isOpen && this.step > 0 && this.go(this.step - 1))
        keys?.on("keydown-RIGHT", () => this.isOpen && this.next())
        keys?.on("keydown-ESC", () => this.isOpen && this.finish())
    }

    // Showing a step's card (not just dimmed for another page's).
    private get isOpen(): boolean {
        return this.shown !== null
    }

    // Landscape: catches up with the step in the registry.
    follow(): void {
        const step = this.scene.registry.get(STEP_KEY) as number | undefined
        if (step === undefined) this.clear()
        else if (step !== this.shown) this.show(step)
    }

    show(step: number): void {
        this.clear()
        this.step = step
        this.scene.registry.set(STEP_KEY, step)
        const { page, spot, title, body: text } = TUTORIAL_STEPS[step]
        if (page !== this.page) return // its page darkens this one too
        this.shown = step
        const { scene } = this
        const hole = spot === null ? null : this.spots[spot]
        this.addShade(hole === null ? [] : isWide() ? [hole] : [hole, navTile(this.page)])

        const heading = this.add(scene.add.text(W / 2, 0, title, ink(32)).setOrigin(0.5, 0), 2)
        const lines = this.add(
            scene.add
                .text(
                    W / 2,
                    0,
                    text,
                    body(23, {
                        align: "center",
                        lineSpacing: 6,
                        wordWrap: { width: CARD_W - 110 }
                    })
                )
                .setOrigin(0.5, 0),
            2
        )
        const h = 44 + heading.height + 16 + lines.height + 26 + 66 + 44
        const top = this.cardTop(hole, h)
        this.add(new Slice(scene, "ui-frame", W / 2, top + h / 2, CARD_W, h, FRAME_SCALE), 1)
        heading.setY(top + 44)
        lines.setY(heading.y + heading.height + 16)

        const y = top + h - 44 - 33
        const [left, right] = tutorialButtons(step)
        const last = step === TUTORIAL_STEPS.length - 1
        this.button(W / 2 - 165, y, left, () => this.leftButton(last), { style: "neutral" })
        this.button(W / 2 + 165, y, right, () => this.next(), { style: "green" })
        const count = `${step + 1} / ${TUTORIAL_STEPS.length}`
        this.add(scene.add.text(W / 2, y, count, ink(18)).setOrigin(0.5), 2)

        const close = addIcon(scene, "ui-icon-close", W / 2 + CARD_W / 2 - 24, top + 24, 54)
        close.setInteractive({ useHandCursor: true }).on("pointerdown", () => this.finish())
        this.add(close, 3)
    }

    // Under the spot when there is more room there, else over it.
    private cardTop(hole: Rect | null, h: number): number {
        if (hole === null) return CARD_MID - h / 2
        const below = hole.top + hole.h + GAP
        const roomBelow = (isWide() ? H : navTile(this.page).top) - below
        return roomBelow >= hole.top ? below : Math.max(GAP, hole.top - GAP - h)
    }

    // The dark cover with a clear, yellow-ringed hole at each rectangle (top to bottom, none
    // beside another). It swallows every tap on the page.
    private addShade(holes: Rect[]): void {
        const { scene } = this
        const shade = this.add(scene.add.graphics(), 0)
        spreadShade(shade, SHADE)
        shade.fillStyle(COLORS.shade, SHADE)
        const [left, w] = [-BLEED, W + 2 * BLEED]
        let y = -BLEED
        for (const hole of holes) {
            const right = hole.left + hole.w
            shade.fillRect(left, y, w, hole.top - y)
            shade.fillRect(left, hole.top, hole.left - left, hole.h)
            shade.fillRect(right, hole.top, left + w - right, hole.h)
            y = hole.top + hole.h
        }
        shade.fillRect(left, y, w, H + BLEED - y)
        shade.lineStyle(6, ART.yellow, 1)
        for (const { left, top, w, h } of holes) {
            shade.strokeRoundedRect(left - 1, top - 1, w + 2, h + 2, 16)
        }
        this.add(scene.add.zone(0, 0, W, H).setOrigin(0).setInteractive(), 0)
    }

    private add<T extends GameObjects.GameObject>(object: T, above: number): T {
        ;(object as unknown as { setDepth(d: number): void }).setDepth(DEPTH + above)
        this.parts.push(object)
        return object
    }

    private button(
        x: number,
        y: number,
        text: string,
        onClick: () => void,
        options: ButtonOptions
    ): void {
        this.parts.push(
            new Button(this.scene, x, y, 220, 66, text, onClick, {
                fontSize: 24,
                depth: DEPTH + 2,
                ...options
            })
        )
    }

    private leftButton(last: boolean): void {
        if (this.step === 0) this.finish()
        else if (last) {
            this.finish()
            this.scene.scene.start("HowTo", this.data())
        } else this.go(this.step - 1)
    }

    private next(): void {
        if (this.step === TUTORIAL_STEPS.length - 1) this.finish()
        else this.go(this.step + 1)
    }

    // Shows a step, on its own page.
    private go(step: number): void {
        const { page } = TUTORIAL_STEPS[step]
        if (page === this.page) {
            this.show(step)
            return
        }
        this.scene.registry.set(STEP_KEY, step)
        if (!isWide()) {
            this.scene.scene.start(TAB_SCENES[page], this.data())
            return
        }
        // The Inventory and the Store share a column, so the page may have to be opened.
        if (page === "inventory" || page === "store") {
            const other = page === "store" ? "inventory" : "store"
            if (this.scene.scene.isActive(TAB_SCENES[other])) {
                this.scene.scene.stop(TAB_SCENES[other])
                this.scene.scene.launch(TAB_SCENES[page], this.data())
            }
        }
        this.tellPages()
    }

    // Next tick, so the key press or tap that moved the tour can't reach the next page's card too.
    private tellPages(): void {
        const { events } = this.scene.game
        this.scene.time.delayedCall(0, () => events.emit(STEP_EVENT))
    }

    // Done or skipped: it doesn't start by itself again.
    private finish(): void {
        this.clear()
        this.scene.registry.remove(STEP_KEY)
        putSave(this.scene, setTutorialSeen(getSave(this.scene)))
        if (isWide()) this.tellPages()
    }

    private clear(): void {
        for (const part of this.parts) part.destroy()
        this.parts = []
        this.shown = null
    }
}

export { addTutorial, startTutorial }
