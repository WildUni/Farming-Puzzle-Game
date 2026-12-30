// Which layout a window gets. Phaser-free so it can be unit tested. See specs/ui.md, "Landscape".

type Screen = {
    w: number // the window
    h: number
    phone: boolean // a touch device whose shorter side is a phone's
}

// The window has to be at least this much wider than tall for the three columns.
const WIDE_RATIO = 1.3
// CSS px: a touch device whose screen's shorter side is under this is a phone.
const PHONE_SIDE = 500

// True for the landscape layout. Never on a phone, where its text would be far too small.
function fitsWide({ w, h, phone }: Screen): boolean {
    return !phone && w >= h * WIDE_RATIO
}

function isPhone(touch: boolean, screenW: number, screenH: number): boolean {
    return touch && Math.min(screenW, screenH) < PHONE_SIDE
}

export { fitsWide, isPhone }
