// Visual constants shared by the views: spacing, colors and text styles.
import type { GameObjects, Scene } from "phaser"
import type { Plot, Tier } from "../sim/types"

type TextStyle = Phaser.Types.GameObjects.Text.TextStyle

const MARGIN = 20

const COLORS = {
    background: 0x9ccc65,
    card: 0xfff4d6,
    cardStroke: 0x5a3e1b,
    ready: 0x2e9e3a, // outline on an order card that can be filled now
    table: 0xffffff,
    tableStroke: 0x333333,
    plot: { empty: 0x8b5a2b, growing: 0x6b8e23, ready: 0xe8b923 } satisfies Record<
        Plot["state"],
        number
    >,
    plotStroke: 0x2e1f0e,
    highlight: 0xffffff,
    button: 0x4e7d2a,
    buttonHover: 0x659c38,
    buttonDisabled: 0x7a7a6e, // a button that can't be used right now
    barTrack: 0x3b2a14, // empty part of a progress or countdown bar
    barFill: 0x7fd34e, // growth and countdown bar
    barUrgent: 0xd8342c, // countdown bar in an order's last quarter
    barFrozen: 0x6fc8ff, // countdown bar while order timers are stopped
    powerUp: 0x2f6fd6, // a held power-up's slot button
    powerUpHover: 0x4a86e8,
    slotEmpty: 0x5f6b52, // a slot with no power-up in it
    eventGood: 0x2e8b3a, // event banner for a good event
    eventBad: 0xb3362c, // event banner for a bad event
    news: 0x34495e, // the news ticker, in the event banner's place
    rush: 0xe07b12, // rush wave banner
    rushCard: 0xffd8a8, // order card of a rush wave order
    eventTarget: 0xff3b30, // outline on the plot a plot event will hit
    frozenTint: 0x9fd8ff, // plot under a slowing or stopping effect
    sunnyTint: 0xffd54a, // plot under a speeding-up effect
    shade: 0x000000, // dims the board while paused
    // Frame of an upgrade card, by tier.
    tier: {
        common: 0x8a8a8a,
        uncommon: 0x3c9a3c,
        rare: 0x2f6fd6,
        epic: 0x8e3fc7,
        legendary: 0xe08a12
    } satisfies Record<Tier, number>
}

const TEXT: Record<"body" | "label" | "title" | "debug", TextStyle> = {
    body: { fontFamily: "Arial", fontSize: 16, color: "#222222" },
    label: {
        fontFamily: "Arial",
        fontSize: 20,
        color: "#ffffff",
        align: "center",
        stroke: "#000000",
        strokeThickness: 3
    },
    title: {
        fontFamily: "Arial",
        fontSize: 20,
        color: "#ffffff",
        stroke: "#000000",
        strokeThickness: 3
    },
    debug: {
        fontFamily: "monospace",
        fontSize: 16,
        color: "#ffffff",
        backgroundColor: "#000000aa",
        padding: { x: 6, y: 4 }
    }
}

// Background image scaled to cover the whole canvas, keeping its aspect ratio.
function addBackground(scene: Scene): GameObjects.Image {
    const { width, height } = scene.scale
    const bg = scene.add.image(width / 2, height / 2, "background")
    return bg.setScale(Math.max(width / bg.width, height / bg.height))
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
    orange: 0xf08a24,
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

export { MARGIN, COLORS, TEXT, ART, FONT, addBackground, ink, body, light }
export type { TextStyle }
