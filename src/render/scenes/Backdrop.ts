// The farm behind the whole landscape layout, with a framed wooden board in the middle of the
// space on each side for the side pages. Always running under every other scene. Shows nothing
// in portrait, where each page draws its own background. The boards are drawn here rather than
// loaded.
import { Scene } from "phaser"
import type { GameObjects } from "phaser"
import { addCover } from "../art"
import { H, SIDE_W, isWide, onLayout } from "../wide"

const KEY = "wood-board"
const GAP_X = 30 // the farm left in view around a board
const GAP_Y = 28
const BOARD_W = SIDE_W - 2 * GAP_X
const BOARD_H = H - 2 * GAP_Y
const PAD = 20 // room for the shadow around the board in its texture
const RADIUS = 40
const FRAME = 18 // the border's thickness
const PLANKS = 6
const WOOD = ["#b9753a", "#c17d40", "#b06c33", "#bb7940", "#a9662f", "#c48246"]
const GRAIN = "rgba(98, 52, 18, 0.28)"
const SEAM = "#6d3b16"
const EDGE = "#4b260e"
const LIGHT = "rgba(255, 214, 150, 0.35)"

// A repeatable 0 to 1 for the grain, so the wall looks the same every time.
function noise(n: number): number {
    const x = Math.sin(n * 12.9898) * 43758.5453
    return x - Math.floor(x)
}

// Upright planks with grain, knots and nails, filling the board.
function drawPlanks(ctx: CanvasRenderingContext2D): void {
    const w = BOARD_W / PLANKS
    for (let i = 0; i < PLANKS; i++) {
        const left = i * w
        ctx.save()
        ctx.beginPath()
        ctx.rect(left, 0, w, BOARD_H)
        ctx.clip()
        ctx.fillStyle = WOOD[i % WOOD.length]
        ctx.fillRect(left, 0, w, BOARD_H)

        const knotX = left + w * (0.3 + 0.4 * noise(i + 1))
        const knotY = BOARD_H * (0.12 + 0.76 * noise(i + 20))
        ctx.strokeStyle = GRAIN
        ctx.lineWidth = 3
        for (let g = 0; g < 6; g++) {
            const x = left + ((g + 0.5) * w) / 6
            const side = x < knotX ? -1 : 1
            const sway = 5 * (noise(i * 9 + g) - 0.5)
            // The grain bends around the knot.
            const bend = side * Math.max(0, 26 - Math.abs(x - knotX) * 0.5)
            ctx.beginPath()
            ctx.moveTo(x + sway, 0)
            ctx.lineTo(x, knotY - 110)
            ctx.quadraticCurveTo(x + bend * 2, knotY, x, knotY + 110)
            ctx.lineTo(x - sway, BOARD_H)
            ctx.stroke()
        }
        ctx.fillStyle = "rgba(98, 52, 18, 0.45)"
        ctx.beginPath()
        ctx.ellipse(knotX, knotY, 9, 17, 0, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = LIGHT
        ctx.fillRect(left + 4, 0, 4, BOARD_H)
        ctx.fillStyle = SEAM
        ctx.fillRect(left, 0, 4, BOARD_H)
        for (const y of [FRAME + 24, BOARD_H - FRAME - 24]) {
            ctx.fillStyle = SEAM
            ctx.beginPath()
            ctx.arc(left + w / 2, y, 7, 0, Math.PI * 2)
            ctx.fill()
            ctx.fillStyle = LIGHT
            ctx.beginPath()
            ctx.arc(left + w / 2 - 2, y - 2, 3, 0, Math.PI * 2)
            ctx.fill()
        }
        ctx.restore()
    }
}

// The planks inside a rounded wooden border, with a shadow on the farm behind.
function drawBoard(ctx: CanvasRenderingContext2D): void {
    const outline = (inset: number) => {
        ctx.beginPath()
        ctx.roundRect(
            inset,
            inset,
            BOARD_W - 2 * inset,
            BOARD_H - 2 * inset,
            Math.max(0, RADIUS - inset)
        )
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
    drawPlanks(ctx)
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

export class Backdrop extends Scene {
    private boards: GameObjects.Image[] = []

    constructor() {
        super("Backdrop")
    }

    create() {
        onLayout(this, () => this.scene.restart())
        this.boards = []
        if (!isWide()) return
        const { width } = this.scale
        this.cameras.main.setViewport(0, 0, width, H)
        addCover(this, "bg-farm-landscape", width, H)
        if (!this.textures.exists(KEY)) {
            const board = this.textures.createCanvas(KEY, BOARD_W + 2 * PAD, BOARD_H + 2 * PAD)!
            drawBoard(board.getContext())
            board.refresh()
        }
        this.boards = [SIDE_W / 2, width - SIDE_W / 2].map((x) => this.add.image(x, H / 2, KEY))
    }

    // How to play has no side pages, so no empty boards beside it.
    update() {
        const shown = !this.scene.isActive("HowTo")
        for (const board of this.boards) board.setVisible(shown)
    }
}
