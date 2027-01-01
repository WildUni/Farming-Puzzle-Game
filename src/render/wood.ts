// Upright wooden planks, drawn in code: the landscape boards (Backdrop) and the barn doors
// (Curtain).
const PLANK_W = 120 // about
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

// Planks with grain, knots and nails, filling w x h. `nails`: how far they are from the ends.
function drawPlanks(ctx: CanvasRenderingContext2D, boardW: number, h: number, nails: number): void {
    const planks = Math.round(boardW / PLANK_W)
    const w = boardW / planks
    for (let i = 0; i < planks; i++) {
        const left = i * w
        ctx.save()
        ctx.beginPath()
        ctx.rect(left, 0, w, h)
        ctx.clip()
        ctx.fillStyle = WOOD[i % WOOD.length]
        ctx.fillRect(left, 0, w, h)

        const knotX = left + w * (0.3 + 0.4 * noise(i + 1))
        const knotY = h * (0.12 + 0.76 * noise(i + 20))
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
            ctx.lineTo(x - sway, h)
            ctx.stroke()
        }
        ctx.fillStyle = "rgba(98, 52, 18, 0.45)"
        ctx.beginPath()
        ctx.ellipse(knotX, knotY, 9, 17, 0, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = LIGHT
        ctx.fillRect(left + 4, 0, 4, h)
        ctx.fillStyle = SEAM
        ctx.fillRect(left, 0, 4, h)
        for (const y of [nails, h - nails]) {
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

export { drawPlanks, SEAM, EDGE, LIGHT }
