// The leaderboard pop-up behind the hub's trophy: Survival or Timed, the Standard or Boosted
// board, the top 50 in a scrolling list, and the player's own row pinned under it. See
// specs/online.md.
import type { GameObjects, Scene } from "phaser"
import type { LeaderboardRow, Online } from "../../app/online"
import type { RankBoard } from "../../sim/submission"
import type { GameMode } from "../../sim/types"
import { BOARD_NAMES, OFFLINE_TEXT, modeName } from "../format"
import { formatCount } from "../placeholders"
import { body, ink } from "../theme"
import type { Button } from "./Button"
import { Popup } from "./Popup"
import type { ScrollList } from "./ScrollList"

const W = 640
const H = 900
const ROW_H = 52
const TOP_ROWS = 50
const MEDALS = ["#c98a00", "#7d8790", "#a5602a"]
const MODES = ["survival", "timed"] as const
const BOARDS: RankBoard[] = ["standard", "boosted"]
const NOTES: Record<RankBoard, string> = {
    standard: "No pre-loaded power-ups, no crop level bonuses",
    boosted: "Runs with pre-loaded power-ups or levelled crops"
}

export class LeaderboardView {
    private popup: Popup
    private list: ScrollList
    private modeButtons: Button[]
    private boardButtons: Button[]
    private note: GameObjects.Text
    private message: GameObjects.Text
    private mine: GameObjects.Text[] = []
    private asked = 0 // counts loads, so a slow answer can't replace a newer one

    constructor(
        private scene: Scene,
        private online: Online,
        mode: GameMode,
        private board: RankBoard = "standard"
    ) {
        this.mode = mode === "timed" ? "timed" : "survival"
        const popup = (this.popup = new Popup(scene, W, H))
        const { cx, top, left } = popup
        popup.add(scene.add.text(cx, top + 56, "Leaderboard", ink(38)).setOrigin(0.5))
        this.modeButtons = MODES.map((m, i) =>
            popup.addButton(scene, cx - 140 + i * 280, top + 124, 268, 60, modeName(m), () => {
                this.mode = m
                void this.load()
            })
        )
        this.boardButtons = BOARDS.map((b, i) =>
            popup.addButton(scene, cx - 105 + i * 210, top + 194, 200, 50, BOARD_NAMES[b], () => {
                this.board = b
                void this.load()
            })
        )
        for (const b of [...this.modeButtons, ...this.boardButtons]) b.setStyle("neutral")
        this.note = popup.add(scene.add.text(cx, top + 238, "", body(17)).setOrigin(0.5))
        this.list = popup.addList({ left: left + 40, top: top + 262, width: W - 80, height: 530 })
        this.message = popup.add(
            scene.add
                .text(cx, top + 500, "", body(22, { align: "center", wordWrap: { width: 460 } }))
                .setOrigin(0.5)
        )
        void this.load()
    }

    private mode: (typeof MODES)[number]

    private async load(): Promise<void> {
        const asked = ++this.asked
        this.modeButtons.forEach((b, i) => b.setSelected(MODES[i] === this.mode))
        this.boardButtons.forEach((b, i) => b.setSelected(BOARDS[i] === this.board))
        this.note.setText(NOTES[this.board])
        this.list.clear().setContentHeight(0).scrollTo(0)
        this.pinMine("")
        this.message.setText("Loading...")
        const rows = await this.online.leaderboard(this.mode, this.board)
        if (!this.popup.isOpen || asked !== this.asked) return
        if (rows === null) this.message.setText(OFFLINE_TEXT)
        else this.show(rows)
    }

    private show(rows: LeaderboardRow[]): void {
        const top = rows.filter((r) => r.place <= TOP_ROWS)
        this.message.setText(top.length === 0 ? "No scores yet. Be the first!" : "")
        top.forEach((row, i) => {
            const y = i * ROW_H + ROW_H / 2
            const x = this.list.left
            if (row.isMe) {
                const w = this.list.width - 14
                this.list.add(
                    this.scene.add.rectangle(x, y, w, ROW_H - 6, 0xf9d028).setOrigin(0, 0.5)
                )
            }
            this.list.add(
                ...this.cells(
                    row,
                    x,
                    this.list.width,
                    y,
                    row.isMe ? undefined : MEDALS[row.place - 1]
                )
            )
        })
        this.list.setContentHeight(top.length * ROW_H)

        const me = rows.find((r) => r.isMe)
        const profile = this.online.profile
        if (me !== undefined) {
            const y = this.popup.top + H - 72
            this.pinMine("")
            this.mine = this.cells(me, this.list.left, this.list.width, y).map((t) =>
                this.popup.add(t)
            )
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
        const add = this.scene.add
        const place = color === undefined ? ink(22) : ink(26, { color })
        return [
            add.text(x + 42, y, String(row.place), place).setOrigin(0.5),
            add.text(x + 90, y, row.name, ink(24)).setOrigin(0, 0.5),
            add.text(x + w - 28, y, formatCount(row.score), ink(24)).setOrigin(1, 0.5)
        ]
    }

    // The line under the list, replacing what was there.
    private pinMine(text: string): void {
        for (const t of this.mine) t.setText("")
        if (text === "") return
        const y = this.popup.top + H - 72
        const line = this.scene.add.text(this.popup.cx, y, text, body(20)).setOrigin(0.5)
        this.mine = [this.popup.add(line)]
    }
}
