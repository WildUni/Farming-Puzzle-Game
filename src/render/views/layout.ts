// Where each part of the play screen sits (720 x 1280), after the UI plan's play screen (section
// 6): a one-row header, the news ticker under it, order tickets, the plot grid (up to 15 plots,
// 3 a row) with the power-up tab on the left edge, the effects line, the crop bar, and the
// wooden bottom bar with Storage, Drawer and Shop. The drawer opens over the crop bar.
const PLAY = {
    width: 720,
    height: 1280,
    hudH: 84, // the one-row wooden header
    hudY: 40, // its centre line
    tickerY: 108, // the news ticker strip's centre
    tickerH: 40,
    ordersTop: 136,
    plotsTop: 352, // the plot grid's top, unless the order tickets reach lower
    plotsBottom: 1000,
    sideTabW: 92, // the power-up tab on the left edge; the grid keeps the same room on the right
    sideTop: 380,
    effectsY: 1016, // running effects line centre
    cropBarY: 1090, // crop bar centre
    drawerTop: 1030, // drawer sheet, over the crop bar, up to the bottom bar
    barTop: 1186, // the bottom bar
    barY: 1234 // its centre line
}

export { PLAY }
