// The farm behind the whole landscape layout (the landing page has its own), with framed wooden
// boards on it: one in the middle of the space on each side for the landing page's panels, the hub's
// menu and the wide one for its page, or a run's field with a board on each side. Always running under every other scene.
// Shows nothing in portrait, where each page draws its own background. The boards are drawn here
// rather than loaded.
import { Scene } from "phaser"
import type { GameObjects } from "phaser"
import { addCover } from "../art"
import { H, MENU_BOARD, PAGE_BOARD, RUN_BOARDS, SIDE_W, isWide, onLayout } from "../wide"
import { FIELD_SCALE, FIELD_TOP } from "../views/layout"
import { EDGE, LIGHT, SEAM, drawPlanks } from "../wood"

const KEY = "wood-board" // and its width
const GAP_X = 30 // the farm left in view around a board
const GAP_Y = 28
const SIDE_BOARD_W = SIDE_W - 2 * GAP_X
const BOARD_H = H - 2 * GAP_Y
const PAD = 20 // room for the shadow around the board in its texture
const RADIUS = 40
const FRAME = 18 // the border's thickness
const FADE = 0.05 // how much of the field picture fades out at each side

// The planks inside a rounded wooden border, with a shadow on the farm behind.
function drawBoard(ctx: CanvasRenderingContext2D, w: number): void {
    const outline = (inset: number) => {
        ctx.beginPath()
        ctx.roundRect(inset, inset, w - 2 * inset, BOARD_H - 2 * inset, Math.max(0, RADIUS - inset))
    }
    ctx.translate(PAD, PAD)
    ctx.save()
    ctx.shadowColor = "rgba(40, 20, 5, 0.5)"
    ctx.shadowBlur = 14
    ctx.shadowOffsetY = 6
    ctx.fillStyle = SEAM
    outline(0)
    ctx.fill()
    ctx.restore()

    ctx.save()
    outline(0)
    ctx.clip()
    drawPlanks(ctx, w, BOARD_H, FRAME + 24)
    ctx.restore()

    const ring = (inset: number, width: number, color: string) => {
        ctx.strokeStyle = color
        ctx.lineWidth = width
        outline(inset + width / 2)
        ctx.stroke()
    }
    ring(0, FRAME, "#8a4f22")
    ring(5, 4, LIGHT)
    ring(0, 4, EDGE)
    ring(FRAME - 4, 4, EDGE)
}

const HUB_PAGES = ["MainMenu", "Inventory", "Store", "Profile", "Leaderboards"]

export class Backdrop extends Scene {
    private sides: GameObjects.Image[] = []
    private hub: GameObjects.Image[] = []
    private run: GameObjects.Image[] = [] // the boards beside a run's field
    private field: GameObjects.Image | null = null
    private landing: GameObjects.Image | null = null

    constructor() {
        super("Backdrop")
    }

    create() {
        onLayout(this, () => this.scene.restart())
        this.sides = []
        this.hub = []
        this.run = []
        this.landing = null
        this.field = null
        if (!isWide()) return
        const { width } = this.scale
        this.cameras.main.setViewport(0, 0, width, H)
        addCover(this, "bg-farm-landscape", width, H)
        this.landing = addCover(this, "loading-bg-landscape", width, H)
        this.sides = [GAP_X, width - GAP_X - SIDE_BOARD_W].map((left) =>
            this.addBoard(left, SIDE_BOARD_W)
        )
        this.hub = [MENU_BOARD, PAGE_BOARD].map(({ left, w }) => this.addBoard(left, w))
        this.run = RUN_BOARDS.map(({ left, w }) => this.addBoard(left, w))
        this.update()
    }

    private addBoard(left: number, w: number): GameObjects.Image {
        const key = `${KEY}-${w}`
        if (!this.textures.exists(key)) {
            const board = this.textures.createCanvas(key, w + 2 * PAD, BOARD_H + 2 * PAD)!
            drawBoard(board.getContext(), w)
            board.refresh()
        }
        return this.add.image(left + w / 2, H / 2, key)
    }

    // bg-run-farm with its side edges faded out, so it has no seam where it meets the wide farm.
    private fadedField(): string {
        const key = "run-farm-faded"
        if (this.textures.exists(key)) return key
        const farm = this.textures.get("bg-run-farm").getSourceImage() as HTMLImageElement
        const { width, height } = farm
        const faded = this.textures.createCanvas(key, width, height)!
        const ctx = faded.getContext()
        ctx.drawImage(farm, 0, 0)
        const edge = ctx.createLinearGradient(0, 0, width, 0)
        edge.addColorStop(0, "transparent")
        edge.addColorStop(FADE, "#000")
        edge.addColorStop(1 - FADE, "#000")
        edge.addColorStop(1, "transparent")
        ctx.globalCompositeOperation = "destination-in"
        ctx.fillStyle = edge
        ctx.fillRect(0, 0, width, height)
        faded.refresh()
        return key
    }

    // A run is paused while its shop is open, and still shows.
    update() {
        if (this.run.length === 0) return // portrait
        const hub = HUB_PAGES.some((key) => this.scene.isActive(key))
        const run = this.scene.isActive("Game") || this.scene.isPaused("Game")
        const sides = !hub && !run
        for (const board of this.hub) board.setVisible(hub)
        // Its picture isn't loaded yet when this scene starts. Its side edges are under the boards.
        if (run && this.field === null) {
            this.field = this.add
                .image(this.scale.width / 2, FIELD_TOP, this.fadedField())
                .setOrigin(0.5, 0)
                .setScale(FIELD_SCALE)
            this.children.moveBelow(this.field as GameObjects.GameObject, this.run[0])
        }
        this.field?.setVisible(run)
        for (const board of this.run) board.setVisible(run)
        for (const board of this.sides) board.setVisible(sides)
        // Not "while Preloader is active": it isn't yet while it loads the art.
        this.landing?.setVisible(sides)
    }
}
