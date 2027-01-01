// The barn doors that cover a change between the landing page, the hub and a run: they slide shut,
// the new page is made behind them, and they slide open. Starting a run waits for the server, so
// then they stay shut with a loading picture and a tip. Always running, over every other scene.
// Nothing can be tapped while they move. See specs/ui.md, "Motion".
import { Scene } from "phaser"
import type { GameObjects } from "phaser"
import { RUN_TIPS, STARTING_RUN_TEXT } from "../format"
import { beginRun } from "../online"
import type { RunPicks } from "../online"
import { light } from "../theme"
import { easeOut, lessMotion } from "../views/slide"
import { showCover, spreadShade } from "../views/shade"
import { H, isWide, onLayout } from "../wide"
import { EDGE, LIGHT, SEAM, drawPlanks } from "../wood"

const CLOSE_MS = 300
const OPEN_MS = 440
const LOADING_MS = 500 // the loading picture shows at least this long, so it doesn't just flash
const BEAM = 46

type State = "open" | "closing" | "shut" | "opening"

// A door with a beam around it and two across.
function drawDoor(ctx: CanvasRenderingContext2D, w: number): void {
    drawPlanks(ctx, w, H, BEAM + 30)
    const beam = (width: number, color: string) => {
        ctx.strokeStyle = color
        ctx.lineWidth = width
        ctx.beginPath()
        ctx.moveTo(BEAM, BEAM)
        ctx.lineTo(w - BEAM, H - BEAM)
        ctx.moveTo(w - BEAM, BEAM)
        ctx.lineTo(BEAM, H - BEAM)
        ctx.stroke()
        ctx.strokeRect(BEAM / 2, BEAM / 2, w - BEAM, H - BEAM)
    }
    beam(BEAM, EDGE)
    beam(BEAM - 8, "#8a4f22")
    beam(4, LIGHT)
    ctx.fillStyle = SEAM
    ctx.fillRect(0, 0, 3, H)
    ctx.fillRect(w - 3, 0, 3, H)
}

export class Curtain extends Scene {
    private state: State = "open"
    private shutPart = 0 // 0 open to 1 shut
    private doors: GameObjects.Image[] = []
    private blocker: GameObjects.Rectangle
    private loading: GameObjects.Container | null = null
    private label: string | null = null
    private tip = 0

    constructor() {
        super("Curtain")
    }

    create() {
        this.draw()
        onLayout(this, () => this.draw())
    }

    get busy(): boolean {
        return this.state !== "open"
    }

    // Shuts the doors; resolves once they are. `label`: shows the loading picture.
    async shut(label: string | null = null): Promise<void> {
        this.state = "closing"
        this.label = label
        this.place()
        await this.move(1, CLOSE_MS, (t) => t * t * (3 - 2 * t))
        this.state = "shut"
        if (label === null) return
        this.addLoading(true)
        await new Promise<void>((resolve) => this.time.delayedCall(LOADING_MS, resolve))
    }

    async open(): Promise<void> {
        this.state = "opening"
        this.label = null
        this.loading?.destroy()
        this.loading = null
        await this.move(0, OPEN_MS, easeOut)
        this.state = "open"
        this.place()
    }

    private move(to: number, duration: number, ease: (t: number) => number): Promise<void> {
        const from = this.shutPart
        return new Promise((resolve) =>
            this.tweens.addCounter({
                from: 0,
                to: 1,
                duration,
                onUpdate: (t) => {
                    this.shutPart = from + (to - from) * ease(t.getValue() ?? 1)
                    this.place()
                },
                onComplete: () => {
                    this.shutPart = to
                    this.place()
                    resolve()
                }
            })
        )
    }

    // Made again when the window changes shape.
    private draw(): void {
        const { width } = this.scale
        this.cameras.main.setViewport(0, 0, width, H)
        for (const object of [...this.children.list]) object.destroy()
        const w = Math.ceil(width / 2)
        const key = `barn-door-${w}`
        if (!this.textures.exists(key)) {
            const door = this.textures.createCanvas(key, w, H)!
            drawDoor(door.getContext(), w)
            door.refresh()
        }
        this.blocker = this.add
            .rectangle(0, 0, width, H, 0x000000, 0.001)
            .setOrigin(0)
            .setInteractive()
        spreadShade(this.blocker, 0) // hides text fields, which are drawn over the canvas
        this.doors = [0, 1].map(() => this.add.image(0, 0, key).setOrigin(0))
        this.loading = null
        this.place()
        if (this.state === "shut" && this.label !== null) this.addLoading(false)
    }

    private place(): void {
        const { width } = this.scale
        const [left, right] = this.doors
        const calm = lessMotion() // then the doors fade instead
        const part = calm ? 1 : this.shutPart
        left.setX(-left.width * (1 - part))
        right.setX(width - right.width * part)
        for (const door of this.doors) {
            door.setVisible(this.busy).setAlpha(calm ? this.shutPart : 1)
        }
        showCover(this.blocker, this.busy)
    }

    // The sprout, the label and a tip, on the shut doors.
    private addLoading(fresh: boolean): void {
        const plot = this.add.image(0, -90, "loading-plot").setScale(isWide() ? 0.8 : 0.66)
        const scale = plot.scaleY
        this.tweens.add({
            targets: plot,
            scaleY: scale * 1.05,
            duration: 500,
            yoyo: true,
            repeat: -1,
            ease: "Sine.easeInOut"
        })
        if (fresh) this.tip = (this.tip + 1) % RUN_TIPS.length
        const label = this.add
            .text(0, 170, this.label!, light(isWide() ? 52 : 44, "#4a2a10"))
            .setOrigin(0.5)
        const tip = this.add
            .text(0, 250, RUN_TIPS[this.tip], {
                ...light(27, "#4a2a10"),
                align: "center",
                wordWrap: { width: 620 }
            })
            .setOrigin(0.5)
        this.loading = this.add.container(this.scale.width / 2, H / 2, [plot, label, tip])
        if (fresh) {
            this.loading.setAlpha(0)
            this.tweens.add({ targets: this.loading, alpha: 1, duration: 180 })
        }
    }
}

function curtainOf(scene: Scene): Curtain {
    return scene.scene.get("Curtain") as Curtain
}

// True while the doors move or are shut.
function curtainBusy(scene: Scene): boolean {
    return curtainOf(scene).busy
}

// Starts a scene behind the shut doors, and opens them once it is there.
function startBehind(from: Scene, key: string, data?: object): void {
    from.scene.get(key).events.once("create", () => void curtainOf(from).open())
    from.scene.start(key, data)
}

// Goes to another page through the doors. Does nothing when they are moving already.
async function goTo(from: Scene, key: string, data?: object): Promise<void> {
    const curtain = curtainOf(from)
    if (curtain.busy) return
    await curtain.shut()
    // The player may have been logged out, and sent elsewhere, meanwhile.
    if (from.scene.isActive()) startBehind(from, key, data)
    else void curtain.open()
}

// Starts a run from the hub, or the next one from a run, behind the doors.
async function playRun(from: Scene, picks: RunPicks): Promise<void> {
    const curtain = curtainOf(from)
    if (curtain.busy) return
    const [data] = await Promise.all([beginRun(picks), curtain.shut(STARTING_RUN_TEXT)])
    if (from.scene.isActive()) startBehind(from, "Game", data)
    else void curtain.open()
}

export { curtainBusy, goTo, playRun }
