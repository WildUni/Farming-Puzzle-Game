// Order tickets in a row under the HUD, one per open order, pinned paper tickets from the art
// pack. Reports clicks by order id. A ticket gets a green ring when there are enough crops to
// fill it. Each shows its tags (orderTitle), one row per crop (icon, amount wanted, amount held),
// its value and time left, and a countdown bar that shrinks with the time left, turns red in
// the last quarter and blue while order timers are frozen; Fog hides the bar. With Sneak peek, a
// dimmed ticket after the others shows the next order. While an order power-up is being aimed,
// the tickets it can fill get a yellow ring and the rest are dimmed.
// Regular orders arrive one at a time, so the board often holds fewer than its most: while one
// is on its way, the next free spot says when (nextArrivalText), and the Sneak peek ticket adds
// the wait under its order. Mixed orders list one row per crop, like a Giant order.
// In portrait up to 3 orders sit in one row of wide tickets. Past that (a rush wave), tickets narrow to 4 a
// row and list their crops side by side, and the rows stack down. A ticket grows when it lists
// more crops (a Giant order); the row takes the height of its tallest ticket.
// Landscape hangs them on the wooden board left of the field: one column of big tickets, then two
// of smaller ones once that is full, then two of narrow ones.
// Tickets slide: a new order's ticket comes in from the left, one that left slides out to the
// left (green when filled, red when failed), and tickets that move glide there.
import { GameObjects, Scene, Tweens } from "phaser"
import type { GameState, Order } from "../../sim/types"
import { canFulfill } from "../../sim/orders"
import {
    isFogged,
    nextOrderText,
    nextArrivalText,
    orderCropRows,
    orderFooterText,
    orderTimeFraction,
    orderTitle,
    isOrderUrgent,
    ordersFrozen
} from "../format"
import { orderChanges } from "../cues"
import { ART, body, ink, light } from "../theme"
import { Slice, addIcon, cropIcon, fitIcon } from "../art"
import { W, WIDE_W, isWide } from "../wide"
import { playLayout } from "./layout"
import type { Edges } from "./layout"
import { largestFont } from "./fitText"

const SIDE = 16
const GAP = 10
const PEG = 24 // room for the peg at the top of the ticket
const TITLE_H = 22
const ROW_H = 38
const FOOT_H = 26
const BAR_H = 14
const PAD = 12
const SLIDE_MS = 260
const GLIDE_MS = 180

// How tickets are laid out: so many a row, their text this much bigger, and with crops side by
// side (compact) or one a line.
type Look = { cols: number; scale: number; compact: boolean }

const PORTRAIT_LOOKS: Look[] = [
    { cols: 3, scale: 1, compact: false },
    { cols: 4, scale: 1, compact: true }
]
// On landscape's tall board, the first that fits.
const WIDE_LOOKS: Look[] = [
    { cols: 1, scale: 1.4, compact: false },
    { cols: 2, scale: 1.1, compact: false },
    { cols: 2, scale: 1, compact: true }
]
const NEXT_ROOM = 130 // kept free under landscape's one column for the next order

// Lines of crops on a ticket: one per crop, or two per line on a narrow ticket.
function cropLines(crops: number, compact: boolean): number {
    return compact ? Math.ceil(crops / 2) : crops
}

// The heights of a ticket's parts that grow with its text.
function partsOf({ compact, scale }: Look): { title: number; row: number; foot: number } {
    return { title: TITLE_H * scale, row: (compact ? 32 : ROW_H) * scale, foot: FOOT_H * scale }
}

function ticketHeight(crops: number, look: Look): number {
    const { title, row, foot } = partsOf(look)
    return PEG + title + cropLines(crops, look.compact) * row + foot + BAR_H + PAD + 8
}

function ticketWidth(area: Edges, cols: number): number {
    return (area.right - area.left - (cols - 1) * GAP) / cols
}

// Top-left corner of ticket `i` given every ticket's height: rows of `cols`, each row as tall as
// its tallest ticket.
function slot(i: number, heights: number[], area: Edges, cols: number): { x: number; y: number } {
    const w = ticketWidth(area, cols)
    const row = Math.floor(i / cols)
    let y = area.top
    for (let r = 0; r < row; r++) {
        y += Math.max(...heights.slice(r * cols, (r + 1) * cols)) + GAP
    }
    return { x: area.left + (i % cols) * (w + GAP), y }
}

// Bottom of the last row of tickets.
function stackBottom(heights: number[], area: Edges, cols: number): number {
    if (heights.length === 0) return area.top
    const last = heights.length - 1
    const rowStart = Math.floor(last / cols) * cols
    return slot(last, heights, area, cols).y + Math.max(...heights.slice(rowStart))
}

// The look for these orders (by how many crops each asks for), and its tickets' heights.
function lookFor(crops: number[], area: Edges, wide: boolean): { look: Look; heights: number[] } {
    const looks = wide ? WIDE_LOOKS : PORTRAIT_LOOKS
    const tried = looks.map((look) => ({ look, heights: crops.map((n) => ticketHeight(n, look)) }))
    const fits = ({ look, heights }: (typeof tried)[number]) =>
        wide
            ? stackBottom(heights, area, look.cols) + (look.cols === 1 ? NEXT_ROOM : 0) <=
              area.bottom
            : crops.length <= look.cols
    return tried.find(fits) ?? tried[tried.length - 1]
}

type Rect = { x: number; y: number; w: number; h: number }

type CropRow = {
    icon: GameObjects.Image
    amount: GameObjects.Text
    have: GameObjects.Text
}

type Card = {
    layout: Rect // where update placed the ticket; offset by dx, dy while it slides
    dx: number
    dy: number
    slide: Tweens.Tween | null
    root: GameObjects.Container
    ticket: Slice
    ring: GameObjects.Graphics
    title: GameObjects.Text
    titleFor: string // the title and width the title was last sized for
    textSize: number // what the rows and the foot were last sized for
    rows: CropRow[]
    coin: GameObjects.Image
    value: GameObjects.Text
    time: GameObjects.Text
    track: Slice
    bar: Slice
    zone: GameObjects.Zone
}

export class OrdersView {
    private scene: Scene
    private onClick: (orderId: number) => void
    private cards: Card[] = []
    private shownIds: number[] = [] // order id on each visible ticket, by ticket index
    private shownOrders: Order[] = [] // the orders the tickets showed last update
    private left = new Map<number, Rect>() // tickets of orders that left on the last update
    private wide = isWide()
    private area = playLayout().orders
    // Where tickets slide to and from: the window's left edge.
    private edge = this.wide ? -(WIDE_W - W) / 2 : 0
    private bottomY = this.area.top
    private peek: Slice
    private peekLabel: GameObjects.Text
    private arrivalLabel: GameObjects.Text

    constructor(scene: Scene, onClick: (orderId: number) => void) {
        this.scene = scene
        this.onClick = onClick
        // Landscape's tickets hang on a board of their own.
        if (this.wide) {
            const { left, right, top } = this.area
            scene.add
                .text((left + right) / 2, top - 38, "Orders", light(36, "#4a2a10"))
                .setOrigin(0.5)
        }
        this.peek = new Slice(scene, "ui-order-ticket", 0, 0, 200, 120).setAlpha(0.55)
        this.peekLabel = scene.add
            .text(0, 0, "", body(this.wide ? 22 : 17, { align: "center" }))
            .setOrigin(0.5, 0)
        this.arrivalLabel = scene.add
            .text(
                0,
                0,
                "",
                this.wide ? light(26, "#3b2410", { align: "center" }) : ink(18, { align: "center" })
            )
            .setOrigin(0.5)
            .setAlpha(0.8)
            .setDepth(4)
    }

    // Bottom of the lowest ticket (the event banner keeps clear of it).
    get bottom(): number {
        return this.bottomY
    }

    // `preview` is the Sneak peek order, or null. `targets` lists the order ids an order
    // power-up can be used on while the player is choosing one, else null.
    update(state: GameState, preview: Order | null = null, targets: number[] | null = null): void {
        // Tickets are kept and hidden rather than destroyed, so the count only ever grows.
        while (this.cards.length < state.orders.length) this.cards.push(this.makeCard())

        // Where each order's ticket was, before the tickets are reused for the new list.
        const before = new Map<number, Rect>()
        this.shownIds.forEach((id, i) => before.set(id, this.cards[i].layout))
        const changes = orderChanges(this.shownOrders, state.orders, state.tick)
        this.left = new Map()
        for (const { id, failed } of changes.removed) {
            const card = this.cards[this.shownIds.indexOf(id)]
            this.left.set(id, before.get(id)!)
            this.slideOut(card, failed)
        }
        const added = new Set(changes.added)
        this.shownOrders = state.orders
        this.shownIds = state.orders.map((o) => o.id)

        const count = state.orders.length
        const { area } = this
        const { look, heights } = lookFor(
            state.orders.map((o) => Object.keys(o.required).length),
            area,
            this.wide
        )
        const { cols } = look
        const w = ticketWidth(area, cols)
        const frozen = ordersFrozen(state)
        const fog = isFogged(state)

        this.cards.forEach((card, i) => {
            const order = state.orders[i]
            card.root.setVisible(order !== undefined)
            card.zone.input!.enabled = order !== undefined
            if (order === undefined) return
            const { x, y } = slot(i, heights, area, cols)
            const h = heights[i]
            const from = before.get(order.id)
            card.layout = { x, y, w, h }
            this.fill(card, order, state, look)
            if (added.has(order.id)) this.slideFrom(card, this.edge - (x + w + SIDE), 0, SLIDE_MS)
            else if (from !== undefined && (from.x !== x || from.y !== y))
                this.slideFrom(card, from.x - x, from.y - y, GLIDE_MS)
            this.place(card)

            const barW = w - 2 * PAD
            const fraction = orderTimeFraction(order, state.tick)
            card.track.setVisible(!fog)
            card.bar.setVisible(!fog && fraction > 0)
            card.bar.resize(Math.max(BAR_H, barW * fraction), BAR_H * 0.75)
            card.bar.setX(PAD + card.bar.w / 2)
            card.bar.setTint(
                frozen ? ART.blue : isOrderUrgent(order, state.tick) ? ART.red : ART.green
            )

            const isTarget = targets !== null && targets.includes(order.id)
            card.root.setAlpha(targets !== null && !isTarget ? 0.45 : 1)
            const ring = isTarget
                ? ART.yellow
                : canFulfill(order, state.inventory)
                  ? ART.green
                  : null
            card.ring.clear()
            if (ring !== null)
                card.ring.lineStyle(5, ring, 1).strokeRoundedRect(1, 4, w - 2, h - 6, 12)
            if (order.rush) card.ticket.setTint(ART.rushTint)
            else card.ticket.clearTint()
        })

        const peeking = preview !== null
        const arrival = nextArrivalText(state)
        this.peek.setVisible(peeking)
        this.peekLabel.setVisible(peeking)
        this.arrivalLabel.setVisible(!peeking && arrival !== null)
        let bottom = stackBottom(heights, area, cols)
        // The free spot after the tickets: in the last row's free place, or under the tickets
        // when that row is full.
        const free =
            count === 0
                ? { x: area.left, y: area.top }
                : count % cols !== 0
                  ? {
                        x: area.left + (count % cols) * (w + GAP),
                        y: slot(count - 1, heights, area, cols).y
                    }
                  : { x: area.left, y: bottom + GAP }
        if (peeking) {
            const wait = arrival === null ? "" : `\n${arrival.replace("Next order ", "")}`
            this.peekLabel.setText(nextOrderText(preview) + wait)
            const ph = PEG + this.peekLabel.height + PAD
            const pw = this.wide ? w : Math.min(w, 220)
            this.peek.resize(pw, ph).setPosition(free.x + pw / 2, free.y + ph / 2)
            this.peekLabel.setPosition(free.x + pw / 2, free.y + PEG)
            bottom = Math.max(bottom, free.y + ph)
        } else if (arrival !== null) {
            // Centred where the next ticket will go, at the height of the row's first ticket.
            const rowH = count % cols !== 0 ? heights[count - 1] : this.wide ? 90 : 60
            this.arrivalLabel
                .setText(arrival.replace(" in ", "\nin "))
                .setPosition(free.x + w / 2, free.y + rowH / 2)
            if (count % cols === 0) bottom = Math.max(bottom, free.y + rowH)
        }
        this.bottomY = bottom
    }

    // Where the ticket of an order that left on the last update was, or undefined. The floating
    // score starts there.
    leftCard(orderId: number): Rect | undefined {
        return this.left.get(orderId)
    }

    // Writes an order onto a ticket and lays its parts out for the ticket's size.
    private fill(card: Card, order: Order, state: GameState, look: Look): void {
        const { scale, compact } = look
        const parts = partsOf(look)
        const { w, h } = card.layout
        card.ticket.resize(w, h).setPosition(w / 2, h / 2)
        card.zone.setPosition(w / 2, h / 2).setSize(w, h)
        card.zone.input!.hitArea.setSize(w, h)
        card.title.setPosition(w / 2, PEG)
        // Restyling redraws the text, so only when something changed: this runs every tick.
        const title = orderTitle(order)
        const titleFor = `${title}|${w}`
        if (card.titleFor !== titleFor) {
            card.titleFor = titleFor
            // One line, as big as fits; at the smallest size a long title wraps.
            const size = largestFont(
                (compact ? 17 : 19) * scale,
                (compact ? 13 : 15) * scale,
                (s) => {
                    card.title.setStyle(ink(s, { wordWrap: { width: 0 } })).setText(title)
                    return card.title.width <= w - 16
                }
            )
            card.title.setStyle(ink(size, { align: "center", wordWrap: { width: w - 16 } }))
        }

        const rows = orderCropRows(order, state)
        while (card.rows.length < rows.length)
            card.rows.push(this.makeRow(card.root, card.textSize))
        const rowH = parts.row
        const iconSize = (compact ? 26 : 32) * scale
        const top = PEG + parts.title
        const textSize = (compact ? 18 : 22) * scale
        if (card.textSize !== textSize) {
            card.textSize = textSize
            for (const row of card.rows) this.sizeRow(row, textSize)
            for (const text of [card.value, card.time]) text.setStyle(ink(18 * scale))
            fitIcon(card.coin, "ui-icon-coin", 22 * scale)
        }
        card.rows.forEach((row, i) => {
            const shown = i < rows.length
            for (const part of [row.icon, row.amount, row.have]) part.setVisible(shown)
            if (!shown) return
            const line = compact ? Math.floor(i / 2) : i
            const half = compact ? i % 2 : 0
            const cellW = compact ? (w - 16) / 2 : w - 16
            const x = 8 + half * cellW
            const y = top + line * rowH + rowH / 2
            fitIcon(row.icon, cropIcon(rows[i].cropId), iconSize).setPosition(
                x + iconSize / 2 + 2,
                y
            )
            row.amount.setText(rows[i].amount).setPosition(x + iconSize + 6, y)
            row.have
                .setVisible(!compact)
                .setText(rows[i].have)
                .setPosition(w - PAD, y)
        })

        const footY = top + cropLines(rows.length, compact) * rowH + parts.foot / 2
        const foot = orderFooterText(order, state)
        card.coin.setPosition(PAD + 10 * scale, footY)
        card.value.setText(foot.value).setPosition(PAD + 24 * scale, footY)
        card.time.setText(foot.time).setPosition(w - PAD, footY)
        const barY = h - PAD - BAR_H / 2
        card.track.resize(w - 2 * PAD, BAR_H).setPosition(w / 2, barY)
        card.bar.setY(barY)
    }

    // Starts the ticket offset by (dx, dy) and eases it back to its layout spot.
    private slideFrom(card: Card, dx: number, dy: number, ms: number): void {
        card.slide?.stop()
        card.dx = dx
        card.dy = dy
        card.slide = this.scene.tweens.add({
            targets: card,
            dx: 0,
            dy: 0,
            duration: ms,
            ease: "Cubic.Out",
            onUpdate: () => this.place(card),
            onComplete: () => {
                card.slide = null
                this.place(card)
            }
        })
    }

    private place(card: Card): void {
        card.root.setPosition(card.layout.x + card.dx, card.layout.y + card.dy)
    }

    // A copy of the ticket slides off to the left and fades, green when filled and red when
    // failed, so the ticket itself can show another order at once.
    private slideOut(card: Card, failed: boolean): void {
        const { w, h } = card.layout
        const x = card.layout.x + card.dx
        const y = card.layout.y + card.dy
        const ghost = new Slice(this.scene, "ui-order-ticket", x + w / 2, y + h / 2, w, h)
            .setTint(failed ? 0xff9a8a : 0xb6f09a)
            .setDepth(5)
        const label = this.scene.add
            .text(x + w / 2, y + h / 2, failed ? "Failed" : "Filled!", ink(24))
            .setOrigin(0.5)
            .setDepth(6)
        this.scene.tweens.add({
            targets: [ghost, label],
            x: `-=${x + w + SIDE - this.edge}`,
            alpha: 0,
            duration: SLIDE_MS,
            ease: "Cubic.In",
            onComplete: () => {
                ghost.destroy()
                label.destroy()
            }
        })
    }

    private sizeRow(row: CropRow, size: number): void {
        row.amount.setStyle(ink(size))
        row.have.setStyle(body(size * 0.82))
    }

    private makeRow(root: GameObjects.Container, size: number): CropRow {
        const row = {
            icon: this.scene.add.image(0, 0, "ui-icon-coin"),
            amount: this.scene.add.text(0, 0, "", ink(22)).setOrigin(0, 0.5),
            have: this.scene.add.text(0, 0, "", body(18)).setOrigin(1, 0.5)
        }
        this.sizeRow(row, size)
        root.add([row.icon, row.amount, row.have])
        return row
    }

    // Tickets are placed by update, since their spot depends on how many are open.
    private makeCard(): Card {
        const i = this.cards.length
        const root = this.scene.add.container(0, 0).setDepth(4)
        const ticket = new Slice(this.scene, "ui-order-ticket", 0, 0, 200, 150)
        const ring = this.scene.add.graphics()
        const title = this.scene.add.text(0, 0, "", ink(15)).setOrigin(0.5, 0)
        const coin = addIcon(this.scene, "ui-icon-coin", 0, 0, 22)
        const value = this.scene.add.text(0, 0, "", ink(18)).setOrigin(0, 0.5)
        const time = this.scene.add.text(0, 0, "", ink(18)).setOrigin(1, 0.5)
        const track = new Slice(this.scene, "ui-bar-track", 0, 0, 100, BAR_H)
        const bar = new Slice(this.scene, "ui-bar-fill", 0, 0, 100, BAR_H * 0.75)
        const zone = this.scene.add
            .zone(0, 0, 200, 150)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => {
                // Hidden tickets can still catch clicks, so check one is showing an order.
                const id = this.shownIds[i]
                if (id !== undefined) this.onClick(id)
            })
        root.add([ticket, ring, title, coin, value, time, track, bar, zone])
        return {
            layout: { x: 0, y: 0, w: 200, h: 150 },
            dx: 0,
            dy: 0,
            slide: null,
            root,
            ticket,
            ring,
            title,
            titleFor: "",
            textSize: 22,
            rows: [],
            coin,
            value,
            time,
            track,
            bar,
            zone
        }
    }
}
