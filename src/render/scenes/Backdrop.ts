// The wooden boards behind the side columns of the landscape layout, always running under every
// other scene. Shows nothing in portrait; the middle column's page draws its own background.
// Drawn here rather than loaded, so the loading screen has them from its first frame.
import { Scene } from "phaser"
import { H, W, isWide, onLayout } from "../wide"

const KEY = "wood-wall"
const PLANKS = 6
const BEAM = 18 // the darker post along the middle column
const WOOD = ["#b9753a", "#c17d40", "#b06c33", "#bb7940", "#a9662f", "#c48246"]
const GRAIN = "rgba(98, 52, 18, 0.28)"
const SEAM = "#6d3b16"
const LIGHT = "rgba(255, 214, 150, 0.35)"

// A repeatable 0 to 1 for the grain, so the wall looks the same every time.
function noise(n: number): number {
    const x = Math.sin(n * 12.9898) * 43758.5453
    return x - Math.floor(x)
}

// Upright planks with grain, knots and nails, and a post along the right edge.
function drawWall(ctx: CanvasRenderingContext2D, width: number): void {
    const w = (width - BEAM) / PLANKS
    for (let i = 0; i < PLANKS; i++) {
        const left = i * w
        ctx.save()
        ctx.beginPath()
        ctx.rect(left, 0, w, H)
        ctx.clip()
        ctx.fillStyle = WOOD[i % WOOD.length]
        ctx.fillRect(left, 0, w, H)

        const knotX = left + w * (0.3 + 0.4 * noise(i + 1))
        const knotY = H * (0.12 + 0.76 * noise(i + 20))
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
            ctx.lineTo(x - sway, H)
            ctx.stroke()
        }
        ctx.fillStyle = "rgba(98, 52, 18, 0.45)"
        ctx.beginPath()
        ctx.ellipse(knotX, knotY, 9, 17, 0, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = LIGHT
        ctx.fillRect(left + 4, 0, 4, H)
        ctx.fillStyle = SEAM
        ctx.fillRect(left, 0, 4, H)
        for (const y of [26, H - 26]) {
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
    const post = width - BEAM
    ctx.fillStyle = "#8a4f22"
    ctx.fillRect(post, 0, BEAM, H)
    ctx.fillStyle = LIGHT
    ctx.fillRect(post + 5, 0, 4, H)
    ctx.fillStyle = "#4b260e"
    ctx.fillRect(post, 0, 4, H)
    ctx.fillRect(width - 4, 0, 4, H)
}

export class Backdrop extends Scene {
    constructor() {
        super("Backdrop")
    }

    create() {
        onLayout(this, () => this.scene.restart())
        if (!isWide()) return
        const { width } = this.scale
        this.cameras.main.setViewport(0, 0, width, H)
        const side = (width - W) / 2
        if (!this.textures.exists(KEY)) {
            const wall = this.textures.createCanvas(KEY, side, H)!
            drawWall(wall.getContext(), side)
            wall.refresh()
        }
        this.add.image(0, 0, KEY).setOrigin(0)
        this.add
            .image(width - side, 0, KEY)
            .setOrigin(0)
            .setFlipX(true)
    }
}
