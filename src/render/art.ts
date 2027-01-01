// The Plot Rush art pack: loading every image, finding the right one for a crop, power-up,
// upgrade or event, and drawing the stretchable frames (panels, cards, buttons, bars).
// Texture keys are the file names without the extension (`ui-icon-coin`, `crop-carrot-stage2`).
// Sizes: the art is drawn at 4x the 270 x 480 base screen, and the canvas is 720 x 1280, so
// an image shows at ART_SCALE (2/3) of its file size. See notes/ and the asset list.
import { GameObjects } from "phaser"
import type { Scene } from "phaser"

const ART_SCALE = 2 / 3

// Three art sets sit in src/assets, each a redraw of the one before with the same file names.
// Only the files the game uses are listed here, because every file matched is shipped. The rest
// of the older sets stays in the repo as source art.

// The big images ship as the .webp next to their PNG, about a tenth of the size; the PNG is the
// source art (scripts/compress_art.py makes them).

// Plot Rush v2, the newest: everything but its power-up and upgrade icons, and the unused
// bg-hub-page and logo.
const V2 = import.meta.glob(
    [
        "../assets/PlotRush v2/*/*.{png,webp}",
        "!**/{powerup,upgrade}-*.png",
        "!**/{bg-farm,bg-board,bg-hub-page}.png",
        "!**/logo-{emblem,title}.*"
    ],
    {
        eager: true,
        import: "default"
    }
) as Record<string, string>

// The cartoon redraw: the power-up and upgrade icons, and what v2 doesn't have.
const CARTOON = import.meta.glob(
    [
        "../assets/PlotRush-CartoonArt/*/{powerup,upgrade}-*.png",
        "../assets/PlotRush-CartoonArt/*/{plot-tile-*,mode-icon-daily}.png",
        "../assets/PlotRush-CartoonArt/*/bg-run-farm.webp"
    ],
    { eager: true, import: "default" }
) as Record<string, string>

// Keys the code uses whose v2 art has a new file name (from v2's manifests).
const V2_ALIASES: Record<string, string> = {
    "ui-frame": "ui-board-frame", // the hub pages' and pop-ups' board
    // The hub pages' background: the plain farm. (bg-hub-page has the title sign painted in,
    // for v2's new hub layout, and clashes with the logo and board drawn today.)
    "bg-farm-portrait": "bg-board",
    "ui-icon-shop": "ui-icon-shop-stall",
    "ui-icon-storage": "ui-icon-storage-crate"
}

// Texture key (the file name without its extension) -> file url.
const URLS: Record<string, string> = Object.fromEntries(
    Object.entries({ ...CARTOON, ...V2 }).map(([path, url]) => [
        path
            .split("/")
            .pop()!
            .replace(/\.(png|webp)$/, ""),
        url
    ])
)
for (const [key, file] of Object.entries(V2_ALIASES)) URLS[key] = URLS[file]

function loadArt(scene: Scene): void {
    for (const [key, url] of Object.entries(URLS)) scene.load.image(key, url)
}

// "readyOne" -> "ready-one", for matching data ids to file names.
function kebab(id: string): string {
    return id.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
}

function has(key: string): boolean {
    return key in URLS
}

// Crops with growth-stage art for the plots. Others grow as a sprout.
function hasCropArt(cropId: string): boolean {
    return has(`crop-${cropId}-stage4`)
}

// The crop out of the ground: the small icon (orders, storage) or the bigger picture (crop bar,
// Inventory). A crop with no art gets the seed mound.
function cropIcon(cropId: string, big = false): string {
    if (big && has(`crop-${cropId}-bar`)) return `crop-${cropId}-bar`
    if (has(`crop-${cropId}-icon`)) return `crop-${cropId}-icon`
    return "plot-seed-mound"
}

// The crop just picked, for the harvest pop: its harvested picture, else its icon.
function cropHarvest(cropId: string): string {
    return has(`crop-${cropId}-harvest`) ? `crop-${cropId}-harvest` : cropIcon(cropId, true)
}

// The crop on a plot. Stage 1 is the seed mound every crop shares; 4 is ready to harvest.
function cropStage(cropId: string, stage: 1 | 2 | 3 | 4): string {
    if (stage === 1) return "plot-seed-mound"
    if (hasCropArt(cropId)) return `crop-${cropId}-stage${stage}`
    // No field art for this crop: a sprout.
    return "crop-carrot-stage2"
}

function powerUpIcon(id: string): string {
    const key = `powerup-${kebab(id)}`
    return has(key) ? key : "ui-icon-powerups"
}

// Upgrades the pack has no picture for borrow the closest one.
const UPGRADE_ALIASES: Record<string, string> = {
    autoHarvester: "powerup-auto-harvest",
    fourLeaf: "powerup-good-omen",
    longLasting: "stat-icon-time",
    smallOrder: "ui-icon-orders"
}

function upgradeIcon(id: string): string {
    const key = `upgrade-${kebab(id)}`
    return has(key) ? key : (UPGRADE_ALIASES[id] ?? "ui-icon-mystery-box")
}

function eventIcon(id: string): string {
    const key = `event-${kebab(id)}`
    return has(key) ? key : "ui-icon-news"
}

// ---------------------------------------------------------------------------------------------
// Stretchable frames

// How far in from each edge (file pixels) a frame's corners reach: [left, right, top, bottom].
// A frame with top = bottom = 0 is a "pill": it scales to the height asked for and only its
// middle stretches sideways, so its round caps stay round.
const INSETS: Record<string, [number, number, number, number]> = {
    "ui-frame-wood": [28, 28, 28, 28],
    "ui-frame": [80, 80, 80, 80],
    "ui-card-parchment": [24, 24, 24, 24],
    "ui-sheet-top": [26, 26, 48, 8],
    "ui-order-ticket": [20, 20, 30, 18],
    "ui-crop-tile": [28, 28, 28, 28],
    "ui-side-tab-left": [20, 24, 44, 44],
    "ui-side-tab-right": [24, 20, 44, 44],
    "ui-bottombar-frame": [44, 44, 34, 34],
    "ui-button-green": [32, 32, 0, 0],
    "ui-button-yellow": [32, 32, 0, 0],
    "ui-button-neutral": [32, 32, 0, 0],
    "ui-button-blue": [32, 32, 0, 0],
    "ui-pill-parchment": [32, 32, 0, 0],
    "ui-bar-track": [12, 12, 0, 0],
    "ui-bar-fill": [12, 12, 0, 0],
    "ui-card-band": [16, 16, 0, 0],
    "ui-switch-track": [32, 32, 0, 0],
    "ui-news-banner": [26, 26, 0, 0],
    "ui-badge-locked": [64, 24, 0, 0]
}

// A frame image cut into nine pieces so it stretches to any size with sharp corners. Drawn as
// a container of plain images, so unlike Phaser's NineSlice it can be tinted. (x, y) is the
// centre. `scale` sets how thick the border is drawn (ART_SCALE by default); a pill ignores it
// and scales to its height.
class Slice extends GameObjects.Container {
    private key: string
    private parts: GameObjects.Image[] = []
    private frameScale: number
    w: number
    h: number

    constructor(
        scene: Scene,
        key: string,
        x: number,
        y: number,
        w: number,
        h: number,
        scale = ART_SCALE
    ) {
        super(scene, x, y)
        this.key = key
        this.frameScale = scale
        this.w = w
        this.h = h
        scene.add.existing(this)
        this.build()
    }

    // Swaps the frame image (a button turning yellow when selected) and redraws.
    setKey(key: string): this {
        if (key === this.key) return this
        this.key = key
        this.build()
        return this
    }

    resize(w: number, h: number): this {
        if (w === this.w && h === this.h) return this
        this.w = w
        this.h = h
        this.layout()
        return this
    }

    setTint(color: number): this {
        for (const p of this.parts) p.setTint(color)
        return this
    }

    clearTint(): this {
        for (const p of this.parts) p.clearTint()
        return this
    }

    private build(): void {
        for (const p of this.parts) p.destroy()
        const texture = this.scene.textures.get(this.key)
        const src = texture.getSourceImage() as { width: number; height: number }
        const [l, r, t, b] = INSETS[this.key] ?? [0, 0, 0, 0]
        const cols = [0, l, src.width - r, src.width]
        const rows = [0, t, src.height - b, src.height]
        this.parts = []
        for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 3; col++) {
                const name = `slice-${row}-${col}`
                const fw = cols[col + 1] - cols[col]
                const fh = rows[row + 1] - rows[row]
                if (fw <= 0 || fh <= 0) continue
                if (!texture.has(name)) texture.add(name, 0, cols[col], rows[row], fw, fh)
                const image = this.scene.add.image(0, 0, this.key, name).setOrigin(0)
                image.setData("cell", [row, col])
                this.parts.push(image)
            }
        }
        this.add(this.parts)
        this.layout()
    }

    private layout(): void {
        const src = this.scene.textures.get(this.key).getSourceImage() as { height: number }
        const [l, r, t, b] = INSETS[this.key] ?? [0, 0, 0, 0]
        const pill = t === 0 && b === 0
        const s = pill ? this.h / src.height : this.frameScale
        // Corners never take more than half the size, so small frames still draw.
        const left = Math.min(l * s, this.w / 2)
        const right = Math.min(r * s, this.w / 2)
        const top = pill ? 0 : Math.min(t * s, this.h / 2)
        const bottom = pill ? 0 : Math.min(b * s, this.h / 2)
        const xs = [0, left, this.w - right, this.w]
        const ys = [0, top, this.h - bottom, this.h]
        for (const p of this.parts) {
            const [row, col] = p.getData("cell") as [number, number]
            const x0 = Math.round(xs[col])
            const y0 = Math.round(ys[row])
            const x1 = Math.round(xs[col + 1])
            const y1 = Math.round(ys[row + 1])
            p.setPosition(x0 - this.w / 2, y0 - this.h / 2)
            p.setDisplaySize(Math.max(0, x1 - x0), Math.max(0, y1 - y0))
            p.setVisible(x1 > x0 && y1 > y0)
        }
    }
}

// An image scaled to fit inside a size x size box.
function addIcon(scene: Scene, key: string, x: number, y: number, size: number): GameObjects.Image {
    const image = scene.add.image(x, y, key)
    return image.setScale(size / Math.max(image.width, image.height))
}

// What every plot is drawn as: a raised soil tile on the background's ploughed patch (cartoon
// art, Section 4, cropped to the drawn part). There are three, drawn for where the tile sits in
// its row, since the patch is seen in perspective: the left one leans in to the right, the right
// one to the left, the middle one is square on. `top` is the share of the tile's height that is
// its flat top (the rest is its front lip): frost and drought cover that, and crops stand on it.
const PLOT_TILES = {
    left: "plot-tile-left",
    middle: "plot-tile-middle",
    right: "plot-tile-right",
    top: 0.88
}

// The tile for a plot `offset` columns from its row's middle (negative is left).
function plotTile(offset: number): string {
    return offset < 0 ? PLOT_TILES.left : offset > 0 ? PLOT_TILES.right : PLOT_TILES.middle
}

// Fits an existing image to a size x size box (after its texture changed).
function fitIcon(image: GameObjects.Image, key: string, size: number): GameObjects.Image {
    if (image.texture.key !== key) image.setTexture(key)
    return image.setScale(size / Math.max(image.width, image.height))
}

// An image scaled to cover a page (or the size given), keeping its aspect ratio.
function addCover(scene: Scene, key: string, width = 720, height = 1280): GameObjects.Image {
    const bg = scene.add.image(width / 2, height / 2, key)
    return bg.setScale(Math.max(width / bg.width, height / bg.height))
}

// A progress bar: the cream track with a tinted fill. `set(fraction, color)` updates it.
class Bar {
    readonly track: Slice
    readonly fill: Slice
    private left: number
    private width: number
    private height: number

    // (x, y) is the bar's left-centre point.
    constructor(scene: Scene, x: number, y: number, w: number, h: number) {
        this.left = x
        this.width = w
        this.height = h
        this.track = new Slice(scene, "ui-bar-track", x + w / 2, y, w, h)
        this.fill = new Slice(scene, "ui-bar-fill", x + w / 2, y, w, h * 0.75)
    }

    set(fraction: number, color: number): this {
        const f = Math.max(0, Math.min(1, fraction))
        const inner = this.width - 4
        const w = Math.max(this.height, inner * f)
        this.fill.resize(w, this.height * 0.75)
        this.fill.setPosition(this.left + 2 + w / 2, this.track.y)
        this.fill.setVisible(this.track.visible && f > 0)
        this.fill.setTint(color)
        return this
    }

    moveTo(x: number, y: number, w = this.width): this {
        this.left = x
        this.width = w
        this.track.resize(w, this.height).setPosition(x + w / 2, y)
        this.fill.setY(y)
        return this
    }

    setVisible(visible: boolean): this {
        this.track.setVisible(visible)
        this.fill.setVisible(visible)
        return this
    }

    setAlpha(alpha: number): this {
        this.track.setAlpha(alpha)
        this.fill.setAlpha(alpha)
        return this
    }

    setDepth(depth: number): this {
        this.track.setDepth(depth)
        this.fill.setDepth(depth + 0.1)
        return this
    }

    destroy(): void {
        this.track.destroy()
        this.fill.destroy()
    }
}

export {
    ART_SCALE,
    PLOT_TILES,
    plotTile,
    loadArt,
    kebab,
    hasCropArt,
    cropIcon,
    cropHarvest,
    cropStage,
    powerUpIcon,
    upgradeIcon,
    eventIcon,
    Slice,
    Bar,
    addIcon,
    fitIcon,
    addCover
}
