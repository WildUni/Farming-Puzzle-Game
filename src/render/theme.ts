// Visual constants shared by the views: spacing, colors and text styles.
import type { Tier } from "../sim/types"

type TextStyle = Phaser.Types.GameObjects.Text.TextStyle

const MARGIN = 20

const COLORS = {
    shade: 0x000000, // dims what is behind a pop-up or the pause screen
    // Frame of an upgrade card, by tier.
    tier: {
        common: 0x8a8a8a,
        uncommon: 0x3c9a3c,
        rare: 0x2f6fd6,
        epic: 0x8e3fc7,
        legendary: 0xe08a12
    } satisfies Record<Tier, number>
}

// The dev builds' line of run details on the play screen.
const DEBUG_TEXT: TextStyle = {
    fontFamily: "monospace",
    fontSize: 13,
    color: "#ffffff",
    backgroundColor: "#000000aa",
    padding: { x: 6, y: 4 }
}

// The Plot Rush art style's colours (see the art style guide): dark brown ink on cream and
// parchment, cream with a dark outline on wood and green, selected yellow, growing green.
const ART = {
    ink: "#4b260e",
    softInk: "#6b4626",
    cream: "#fff8e6",
    page: 0xf7ead0, // hub page background
    yellow: 0xfeca04, // selected
    green: 0x4fb404, // growing, ready, go
    red: 0xd8342c,
    blue: 0x4cb3f0,
    purple: 0x9b6cd9, // power-ups
    grey: 0x9a948a, // disabled tint
    rushTint: 0xffc890, // a rush order's ticket
    frozenTint: 0xbfe6ff
}

const FONT = "Arial Black, Arial"

// No outline. Spelled out because Phaser's setStyle keeps any field the new style leaves out:
// a button going from blue (outlined light text) back to cream would keep the outline.
const NO_STROKE: TextStyle = { stroke: "#000000", strokeThickness: 0 }

// Heading text in dark brown, for cream, parchment and yellow.
function ink(fontSize: number, extra: TextStyle = {}): TextStyle {
    return {
        fontFamily: FONT,
        fontStyle: "normal",
        fontSize,
        color: ART.ink,
        ...NO_STROKE,
        ...extra
    }
}

// Body text in dark brown, lighter weight.
function body(fontSize: number, extra: TextStyle = {}): TextStyle {
    return {
        fontFamily: "Arial",
        fontStyle: "bold",
        fontSize,
        color: ART.softInk,
        ...NO_STROKE,
        ...extra
    }
}

// Cream text with a dark outline, for wood, green, blue and the board.
function light(fontSize: number, stroke = "#3b2410", extra: TextStyle = {}): TextStyle {
    return {
        fontFamily: FONT,
        fontStyle: "normal",
        fontSize,
        color: ART.cream,
        stroke,
        strokeThickness: Math.max(3, Math.round(fontSize / 6)),
        ...extra
    }
}

export { MARGIN, COLORS, DEBUG_TEXT, ART, ink, body, light }
export type { TextStyle }
