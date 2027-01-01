// The leaderboards: Survival or Timed, the Classic or Buffed board, the top 50 in a scrolling list,
// and the player's own row. In portrait a pop-up behind the hub's trophy; in landscape a page of
// its own (scenes/Leaderboards.ts), with what to show on the left board and the list on the right
// one. See specs/online.md.
import type { GameObjects, Scene } from "phaser"
import type { LeaderboardRow, Online } from "../../app/online"
import type { RankBoard } from "../../sim/submission"
import type { GameMode } from "../../sim/types"
import { BOARD_NAMES, LEADERBOARDS_TEXT, OFFLINE_TEXT, modeName } from "../format"
import { formatCount } from "../placeholders"
import { body, ink } from "../theme"
import { Button } from "./Button"
import { Popup } from "./Popup"
import type { ScrollList } from "./ScrollList"
import { addSkeleton } from "./Skeleton"
import { riseIn } from "./slide"

const TOP_ROWS = 50
const MEDALS = ["#c98a00", "#7d8790", "#a5602a"]
const MODES = ["survival", "timed"] as const
const BOARDS: RankBoard[] = ["standard", "boosted"]
const NOTES: Record<RankBoard, string> = {
    standard: "No pre-loaded power-ups, no crop level bonuses",
    boosted: "Runs with pre-loaded power-ups or levelled crops"
}

// What the leaderboards are drawn on: a pop-up, or a page.
type Host = {
    readonly isOpen: boolean
    add<T extends GameObjects.GameObject>(object: T): T
    addButton(...args: ConstructorParameters<typeof Button>): Button
    addList(area: { left: number; top: number; width: number; height: number }): ScrollList
}
type Row = { cx: number; y: number; step: number; w: number; h: number; font: number }
type Layout = {
    title: { x: number; y: number; size: number }
    modes: Row
    boards: Row
    note: { x: number; y: number; size: number }
    list: { left: number; top: number; width: number; height: number }
    rowH: number
    font: number // a row's
    mine: { left: number; width: number; y: number }
}

export class LeaderboardView {
    private list: ScrollList
    private modeButtons: Button[]
    private boardButtons: Button[]
    private note: GameObjects.Text
    private message: GameObjects.Text
    private mine: GameObjects.Text[] = []
    private asked = 0 // counts loads, so a slow answer can't replace a newer one
    private mode: (typeof MODES)[number]
    private board: RankBoard = "standard"

    constructor(
        private scene: Scene,
        private host: Host,
        private online: Online,
        mode: GameMode,
        private at: Layout
    ) {
        this.mode = mode === "timed" ? "timed" : "survival"
        const { title, note, list } = at
        host.add(
            scene.add.text(title.x, title.y, LEADERBOARDS_TEXT, ink(title.size)).setOrigin(0.5)
        )
        const row = <T>(
            keys: readonly T[],
            r: Row,
            label: (key: T) => string,
            pick: (k: T) => void
        ) =>
            keys.map((key, i) => {
                const x = r.cx + (i - (keys.length - 1) / 2) * r.step
                const onTap = () => {
                    pick(key)
                    void this.load()
                }
                const options = { style: "neutral", fontSize: r.font } as const
                return host.addButton(scene, x, r.y, r.w, r.h, label(key), onTap, options)
            })
        this.modeButtons = row(MODES, at.modes, modeName, (m) => (this.mode = m))
        this.boardButtons = row(
            BOARDS,
            at.boards,
            (b) => BOARD_NAMES[b],
            (b) => (this.board = b)
        )
        this.note = host.add(scene.add.text(note.x, note.y, "", body(note.size)).setOrigin(0.5))
        this.list = host.addList(list)
        const style = body(24, { align: "center", wordWrap: { width: 460 } })
        this.message = host.add(
            scene.add
                .text(list.left + list.width / 2, list.top + list.height * 0.4, "", style)
                .setOrigin(0.5)
        )
        void this.load()
    }

    private async load(): Promise<void> {
        const asked = ++this.asked
        this.modeButtons.forEach((b, i) => b.setSelected(MODES[i] === this.mode))
        this.boardButtons.forEach((b, i) => b.setSelected(BOARDS[i] === this.board))
        this.note.setText(NOTES[this.board])
        this.list.clear().setContentHeight(0).scrollTo(0)
        this.pinMine("")
        this.message.setText("")
        this.addLoadingRows()
        const rows = await this.online.leaderboard(this.mode, this.board)
        if (!this.host.isOpen || asked !== this.asked) return
        this.list.clear()
        if (rows === null) this.message.setText(OFFLINE_TEXT)
        else this.show(rows)
        riseIn(this.scene, [this.list.content, this.message], { dy: 16 })
    }

    // Where the rows will be.
    private addLoadingRows(): void {
        const { left, width, height } = this.list
        const { rowH } = this.at
        const count = Math.min(10, Math.floor(height / rowH))
        const bars = Array.from({ length: count }, (_, i) => {
            const y = i * rowH + rowH * 0.28
            const h = rowH * 0.44
            return [
                { x: left + 26, y, w: 32, h },
                { x: left + 90, y, w: width * (0.3 + 0.08 * (i % 3)), h },
                { x: left + width - 128, y, w: 100, h }
            ]
        })
        this.list.add(addSkeleton(this.scene, bars.flat()))
    }

    private show(rows: LeaderboardRow[]): void {
        const { rowH, mine } = this.at
        const top = rows.filter((r) => r.place <= TOP_ROWS)
        this.message.setText(top.length === 0 ? "No scores yet. Be the first!" : "")
        const { left, width } = this.list
        top.forEach((row, i) => {
            const y = i * rowH + rowH / 2
            if (row.isMe) {
                this.list.add(
                    this.scene.add
                        .rectangle(left, y, width - 14, rowH - 6, 0xf9d028)
                        .setOrigin(0, 0.5)
                )
            }
            const color = row.isMe ? undefined : MEDALS[row.place - 1]
            this.list.add(...this.cells(row, left, width, y, color))
        })
        this.list.setContentHeight(top.length * rowH)

        const me = rows.find((r) => r.isMe)
        const profile = this.online.profile
        if (me !== undefined) {
            this.pinMine("")
            this.mine = this.cells(me, mine.left, mine.width, mine.y).map((t) => this.host.add(t))
        } else if (profile === null || profile.guest) {
            this.pinMine("Add an account on your Profile to be ranked")
        } else if (profile.name === null) {
            this.pinMine("Pick a name on your Profile to be ranked")
        } else this.pinMine("You have no score on this board yet")
    }

    // Place, name and score across a row.
    private cells(
        row: LeaderboardRow,
        x: number,
        w: number,
        y: number,
        color?: string
    ): GameObjects.Text[] {
        const { add } = this.scene
        const { font } = this.at
        const place = color === undefined ? ink(font - 2) : ink(font + 2, { color })
        return [
            add.text(x + 42, y, String(row.place), place).setOrigin(0.5),
            add.text(x + 90, y, row.name, ink(font)).setOrigin(0, 0.5),
            add.text(x + w - 28, y, formatCount(row.score), ink(font)).setOrigin(1, 0.5)
        ]
    }

    // The player's own line, replacing what was there.
    private pinMine(text: string): void {
        for (const t of this.mine) t.setText("")
        if (text === "") return
        const { left, width, y } = this.at.mine
        const line = this.scene.add.text(left + width / 2, y, text, body(20)).setOrigin(0.5)
        this.mine = [this.host.add(line)]
    }
}

// Portrait's pop-up.
export function openLeaderboardPopup(scene: Scene, online: Online, mode: GameMode): void {
    const [w, h] = [640, 900]
    const popup = new Popup(scene, w, h)
    const { cx, top, left } = popup
    const list = { left: left + 40, top: top + 262, width: w - 80, height: 530 }
    new LeaderboardView(scene, popup, online, mode, {
        title: { x: cx, y: top + 56, size: 38 },
        modes: { cx, y: top + 124, step: 280, w: 268, h: 60, font: 20 },
        boards: { cx, y: top + 194, step: 210, w: 200, h: 50, font: 20 },
        note: { x: cx, y: top + 238, size: 17 },
        list,
        rowH: 52,
        font: 24,
        mine: { left: list.left, width: list.width, y: top + h - 72 }
    })
}
