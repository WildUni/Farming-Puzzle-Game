// Where each part of the play screen sits (720 x 1280), after the Plot Rush wireframe: the HUD
// bar on top, order tickets under it, the event banner, the plot grid between the power-up tab
// (left) and the life / Miracle grow tab (right), the effects line, the crop bar, the drawer,
// and the wooden bottom bar with Storage, Drawer and Shop.
const PLAY = {
    width: 720,
    height: 1280,
    hudH: 116, // the wooden HUD bar
    ordersTop: 124,
    bannerY: 356, // event / news banner centre
    bannerStackedY: 308, // rush banner while the event banner also shows
    bannerW: 560,
    plotsTop: 410,
    plotsBottom: 858,
    sideTabW: 92, // the side tabs either side of the plots
    sideTop: 440,
    effectsY: 872, // running effects line centre
    cropBarY: 948, // crop bar centre
    drawerTop: 1050, // drawer sheet, between the crop bar and the bottom bar
    barTop: 1186, // the bottom bar
    barY: 1234 // its centre line
}

export { PLAY }
