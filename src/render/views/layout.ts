// Where each part of the play screen sits (720 x 1280), after the UI plan's play screen (section
// 6): a one-row header, the news ticker under it, order tickets, the plot grid (up to 15 plots,
// 3 a row) with the power-up tab on the left edge, the effects line, the crop bar, and the
// wooden bottom bar with Storage, Drawer and Shop. The drawer opens over the crop bar. The
// background (bg-run-farm) is a farm with a fence across it and a ploughed soil patch on the
// grass below; the plots are mounds on that patch (see FIELD).
const PLAY = {
    width: 720,
    height: 1280,
    hudH: 84, // the one-row wooden header
    hudY: 40, // its centre line
    tickerY: 108, // the news ticker strip's centre
    tickerH: 40,
    ordersTop: 136,
    // Where a full farm's plot rows (5) reach, on the soil patch: from just inside the patch's
    // back edge to above the effects line (see fieldRows).
    plotsTop: 522,
    plotsBottom: 1002,
    sideTabW: 92, // the power-up tab on the left edge; the grid keeps the same room on the right
    sideTop: 380,
    effectsY: 1016, // running effects line centre
    cropBarY: 1090, // crop bar centre
    drawerTop: 1030, // drawer sheet, over the crop bar, up to the bottom bar
    barTop: 1186, // the bottom bar
    barY: 1234 // its centre line
}

// The background's soil patch, measured from bg-run-farm in game pixels: a trapezoid, narrower
// at the back, so its edges at a back and a front line (straight lines fitted to its wavy edge).
// Plot rows take their width and height (and so their size) from the patch's width there.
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
    const t = (y - FIELD.backY) / (FIELD.frontY - FIELD.backY)
    return [
        FIELD.backLeft + t * (FIELD.frontLeft - FIELD.backLeft),
        FIELD.backRight + t * (FIELD.frontRight - FIELD.backRight)
    ]
}

// The rows of a full farm, back to front: each row's centre y and height. Seen in perspective,
// a row is as tall as a fixed share of the patch's width at its centre, so rows grow toward the
// front; together they fill PLAY.plotsTop to PLAY.plotsBottom exactly.
function fieldRows(count: number): { y: number; h: number }[] {
    const lay = (share: number) => {
        const rows: { y: number; h: number }[] = []
        let top = PLAY.plotsTop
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
        if (lay(mid).bottom > PLAY.plotsBottom) high = mid
        else low = mid
    }
    return lay(low).rows
}

export { PLAY, FIELD, fieldEdges, fieldRows }
