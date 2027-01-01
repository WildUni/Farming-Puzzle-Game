// Where each part of the play screen sits, in portrait and in landscape (playLayout), after the
// UI plan's play screen (section 6).
// - Portrait (720 x 1280), top to bottom: a one-row header, the news ticker under it, order
//   tickets, the plot grid (up to 15 plots, 3 a row) with the power-up tab on the left edge, the
//   effects line, the crop bar, and the wooden bottom bar with Storage, Drawer and Shop. The
//   drawer opens over the crop bar.
// - Landscape: the whole window, on the page's own coordinates (720 x 1280 is its middle). The
//   field is in the middle, bigger, under the header and the ticker and over the crop bar. The
//   order tickets are on a wooden board on the left, and storage, Shop, the drawer's buttons, the
//   upgrades and the news on one on the right.
// The background (bg-run-farm) is a farm with a fence across it and a ploughed soil patch on the
// grass below; the plots are mounds on that patch.
import { PAGE_MIDDLE, RUN_BOARDS, isWide } from "../wide"

type Box = { x: number; y: number; w: number; h: number } // centred on (x, y)
type Edges = { left: number; right: number; top: number; bottom: number }

// bg-run-farm in landscape: this much bigger, and its top edge this far up.
const FIELD_SCALE = 1.6
const FIELD_TOP = -627

const PORTRAIT = {
    left: 0, // what the header spans
    right: 720,
    hudH: 84, // the one-row wooden header
    hudY: 40, // its centre line
    hud: { lives: 30, filled: 186, score: 344, scoreW: 180, coins: 528, coinsW: 150, pause: 674 },
    tickerY: 108, // the news ticker strip's centre
    tickerH: 40,
    orders: { left: 16, right: 704, top: 136, bottom: Infinity } as Edges,
    // Where a full farm's plot rows (5) reach, on the soil patch: from just inside the patch's
    // back edge to above the effects line (see fieldRows).
    plotsTop: 522,
    plotsBottom: 1002,
    sideTabLeft: 0, // the power-up tab; the grid keeps the same room on the right
    sideTabW: 92,
    sideTop: 380,
    effects: { y: 1016, size: 20 }, // running effects line
    cropBar: { y: 1090, tileW: 216, tileH: 96 },
    barTop: 1186, // the bottom bar
    storage: { x: 154, y: 1234, w: 276, h: 70 } as Box,
    shop: { x: 612, y: 1234, w: 184, h: 66 } as Box,
    // Fertilize and Miracle grow, in the drawer: a sheet over the crop bar, up to the bottom bar.
    drawerTop: 1030,
    tools: { x: 360, y: 1102, w: 300, h: 76, gap: 20 },
    info: null as null | { upgrades: Edges; news: Edges }, // the landscape board's two lists
    debug: { x: 20, y: 1182 }
}

type PlayLayout = typeof PORTRAIT

const BOARD_PAD = 34 // from a board's edge to what is on it
const [ORDERS_BOARD, FARM_BOARD] = RUN_BOARDS.map(({ left, w }) => ({
    left: left - PAGE_MIDDLE + 360 + BOARD_PAD,
    right: left - PAGE_MIDDLE + 360 + w - BOARD_PAD
}))
const FARM_X = (FARM_BOARD.left + FARM_BOARD.right) / 2
const FARM_W = FARM_BOARD.right - FARM_BOARD.left

const WIDE: PlayLayout = {
    left: -158,
    right: 878,
    hudH: 84,
    hudY: 40,
    hud: { lives: -122, filled: 116, score: 342, scoreW: 210, coins: 596, coinsW: 180, pause: 828 },
    tickerY: 110,
    tickerH: 44,
    orders: { ...ORDERS_BOARD, top: 122, bottom: 1222 },
    plotsTop: onField(522),
    plotsBottom: onField(1002),
    sideTabLeft: -184,
    sideTabW: 92,
    sideTop: 190,
    effects: { y: onField(1021), size: 24 },
    cropBar: { y: 1154, tileW: 300, tileH: 132 },
    barTop: 1280,
    storage: { x: FARM_X, y: 104, w: FARM_W, h: 84 },
    shop: { x: FARM_X, y: 202, w: FARM_W, h: 88 },
    drawerTop: 0,
    tools: { x: FARM_X, y: 298, w: FARM_W, h: 80, gap: 12 },
    info: {
        upgrades: { ...FARM_BOARD, top: 352, bottom: 874 },
        news: { ...FARM_BOARD, top: 888, bottom: 1228 }
    },
    debug: { x: -150, y: 1276 }
}

function playLayout(): PlayLayout {
    return isWide() ? WIDE : PORTRAIT
}

// A height on the portrait screen's background, where landscape draws it.
function onField(y: number): number {
    return FIELD_TOP + y * FIELD_SCALE
}

// How much bigger the field is than in portrait.
function fieldScale(): number {
    return isWide() ? FIELD_SCALE : 1
}

// The background's soil patch, measured from bg-run-farm in portrait's game pixels: a trapezoid,
// narrower at the back, so its edges at a back and a front line (straight lines fitted to its
// wavy edge). Plot rows take their width and height (and so their size) from the patch's width
// there.
const FIELD = {
    backY: 520,
    backLeft: 131,
    backRight: 579,
    frontY: 1050,
    frontLeft: 47,
    frontRight: 661
}

// The soil patch's left and right edges at height y (straight lines through the two measured
// rows; past them they carry on).
function fieldEdges(y: number): [left: number, right: number] {
    const scale = fieldScale()
    const t =
        ((isWide() ? (y - FIELD_TOP) / scale : y) - FIELD.backY) / (FIELD.frontY - FIELD.backY)
    const at = (back: number, front: number) => 360 + (back + t * (front - back) - 360) * scale
    return [at(FIELD.backLeft, FIELD.frontLeft), at(FIELD.backRight, FIELD.frontRight)]
}

// The rows of a full farm, back to front: each row's centre y and height. Seen in perspective,
// a row is as tall as a fixed share of the patch's width at its centre, so rows grow toward the
// front; together they fill plotsTop to plotsBottom exactly.
function fieldRows(count: number): { y: number; h: number }[] {
    const { plotsTop, plotsBottom } = playLayout()
    const lay = (share: number) => {
        const rows: { y: number; h: number }[] = []
        let top = plotsTop
        for (let i = 0; i < count; i++) {
            // The height depends on the centre, which depends on the height: settle it.
            let h = 0
            for (let k = 0; k < 8; k++) {
                const [left, right] = fieldEdges(top + h / 2)
                h = share * (right - left)
            }
            rows.push({ y: top + h / 2, h })
            top += h
        }
        return { rows, bottom: top }
    }
    let low = 0
    let high = 1
    for (let k = 0; k < 40; k++) {
        const mid = (low + high) / 2
        if (lay(mid).bottom > plotsBottom) high = mid
        else low = mid
    }
    return lay(low).rows
}

export { FIELD_SCALE, FIELD_TOP, playLayout, fieldScale, fieldEdges, fieldRows }
export type { PlayLayout, Edges }
