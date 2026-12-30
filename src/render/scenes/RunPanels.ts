// The panels beside the play screen in landscape: the run's upgrades and running effects on the
// left, storage and the farm's news on the right. They only show what a portrait player can also
// look up, and take no action, so neither layout has an edge. Each reads the run from the Game
// scene, which opens and closes them. See specs/ui.md, "Landscape".
import { Scene } from "phaser"
import type { GameObjects } from "phaser"
import type { CropTable, GameState } from "../../sim/types"
import { fertilizerAllowed } from "../../sim/economy"
import { UPGRADES } from "../../sim/upgrades"
import {
    cropName,
    isStorageFull,
    newsEntryText,
    ownedUpgradeText,
    runningLines,
    stackUpgrades,
    storageFill,
    storageText,
    upgradeDescription
} from "../format"
import type { NewsEntry } from "../format"
import { Bar, Slice, addIcon, cropIcon, eventIcon, upgradeIcon } from "../art"
import { ART, COLORS, body, ink } from "../theme"
import { placeColumn } from "../wide"
import type { Column } from "../wide"
import { CONTENT, addBoard, addPlank } from "../views/HubTabBar"
import { ScrollList } from "../views/ScrollList"

type Run = { state: GameState; crops: CropTable; news: NewsEntry[] }

const ROW_H = 96
const ROW_GAP = 10
const BAR_ROOM = 14 // for a list's scroll bar
const EFFECTS_H = 230
const CROP_H = 76
const NEWS_H = 60
const NEWS_ROWS = 6

abstract class RunPanel extends Scene {
    private drawn = "" // what the panel shows now, so it is only redrawn when that changes
    private parts: { destroy(): void }[] = []

    constructor(
        key: string,
        private column: Column,
        private title: string
    ) {
        super(key)
    }

    create() {
        placeColumn(this, this.column)
        addPlank(this, this.title)
        addBoard(this)
        this.drawn = ""
        this.parts = []
        this.begin?.()
    }

    update() {
        const run = this.scene.get("Game") as unknown as Run
        const next = this.contents(run)
        if (next === this.drawn) return
        this.drawn = next
        for (const part of this.parts) part.destroy()
        this.parts = []
        this.draw(run)
    }

    // Makes what stays for the whole run.
    protected begin?(): void
    // Everything the panel shows, as one string.
    protected abstract contents(run: Run): string
    protected abstract draw(run: Run): void

    protected keep(...objects: { destroy(): void }[]): void {
        this.parts.push(...objects)
    }

    protected heading(text: string, y: number): void {
        this.keep(this.add.text(CONTENT.left, y, text, ink(26)).setOrigin(0, 0.5))
    }

    protected note(text: string, y: number): void {
        this.keep(this.add.text(CONTENT.cx, y, text, body(20)).setOrigin(0.5))
    }
}

export class RunLeft extends RunPanel {
    private list: ScrollList

    constructor() {
        super("RunLeft", "left", "Your upgrades")
    }

    private get effectsTop(): number {
        return CONTENT.bottom - EFFECTS_H
    }

    protected begin() {
        this.list = new ScrollList(this, {
            left: CONTENT.left,
            top: CONTENT.top,
            width: CONTENT.width,
            height: this.effectsTop - 20 - CONTENT.top
        })
    }

    protected contents({ state }: Run): string {
        return JSON.stringify([state.upgrades, runningLines(state)])
    }

    protected draw({ state }: Run) {
        this.list.clear()
        const stacks = stackUpgrades(state.upgrades)
        const w = CONTENT.width - BAR_ROOM
        stacks.forEach(({ copy, count }, i) => {
            const y = ROW_H / 2 + i * (ROW_H + ROW_GAP)
            const { left } = CONTENT
            const text = `${ownedUpgradeText(copy)}\n${upgradeDescription(UPGRADES.upgrades[copy.id], copy.tier)}`
            const row: GameObjects.GameObject[] = [
                new Slice(this, "ui-card-parchment", left + w / 2, y, w, ROW_H),
                this.add
                    .rectangle(left + 6, y, 10, ROW_H - 18, COLORS.tier[copy.tier])
                    .setOrigin(0, 0.5),
                addIcon(this, upgradeIcon(copy.id), left + 58, y, 62),
                this.add
                    .text(
                        left + 104,
                        y,
                        text,
                        body(19, { lineSpacing: 2, wordWrap: { width: w - 190 } })
                    )
                    .setOrigin(0, 0.5)
            ]
            if (count > 1) {
                row.push(this.add.text(left + w - 20, y, `×${count}`, ink(26)).setOrigin(1, 0.5))
            }
            this.list.add(...row)
        })
        this.list.setContentHeight(Math.max(0, stacks.length * (ROW_H + ROW_GAP) - ROW_GAP))
        if (stacks.length === 0) this.note("Upgrades you pick or buy show here.", CONTENT.top + 60)

        const top = this.effectsTop
        this.heading("Working now", top + 16)
        const lines = runningLines(state)
        if (lines.length === 0) this.note("Nothing right now.", top + 80)
        lines.slice(0, 5).forEach((line, i) => {
            this.keep(
                this.add
                    .text(CONTENT.left + 10, top + 60 + i * 34, line, body(22))
                    .setOrigin(0, 0.5)
            )
        })
    }
}

export class RunRight extends RunPanel {
    constructor() {
        super("RunRight", "right", "Storage")
    }

    protected contents({ state, news }: Run): string {
        const lines = news.map((entry) => newsEntryText(entry, state))
        return JSON.stringify([state.inventory, storageText(state), state.fertilizer, lines])
    }

    protected draw({ state, crops, news }: Run) {
        const { left, right, width, cx, top } = CONTENT
        const full = isStorageFull(state)
        this.keep(
            addIcon(this, "ui-icon-storage-crate", left + 34, top + 34, 68),
            this.add
                .text(left + 84, top + 16, storageText(state) + (full ? "  FULL" : ""), ink(26))
                .setOrigin(0, 0.5),
            new Bar(this, left + 84, top + 50, width - 90, 18).set(
                storageFill(state),
                full ? ART.red : ART.green
            )
        )

        let y = top + 92 + CROP_H / 2
        const row = (icon: string, name: string, held: number) => {
            this.keep(
                new Slice(this, "ui-card-parchment", cx, y, width, CROP_H),
                addIcon(this, icon, left + 48, y, 56),
                this.add.text(left + 92, y, name, ink(24)).setOrigin(0, 0.5),
                this.add.text(right - 26, y, String(held), ink(30)).setOrigin(1, 0.5)
            )
            y += CROP_H + ROW_GAP
        }
        for (const id of Object.keys(crops).sort()) {
            row(cropIcon(id), cropName(crops[id]), state.inventory[id] ?? 0)
        }
        if (fertilizerAllowed(state) || state.fertilizer > 0) {
            row("ui-icon-fertilizer", "Fertilizer", state.fertilizer)
        }

        // The news sits at the bottom, clear of the longest crop list.
        const newsTop = CONTENT.bottom - 50 - NEWS_ROWS * NEWS_H
        this.heading("Farm news", newsTop + 14)
        if (news.length === 0) this.note("All quiet on the farm.", newsTop + 80)
        news.slice(0, NEWS_ROWS).forEach((entry, i) => {
            const rowY = newsTop + 50 + NEWS_H / 2 + i * NEWS_H
            const text = newsEntryText(entry, state)
            this.keep(
                addIcon(this, eventIcon(entry.id), left + 30, rowY, 46).setAlpha(
                    text.live ? 1 : 0.6
                ),
                this.add
                    .text(left + 66, rowY, text.line, text.live ? ink(22) : body(20))
                    .setOrigin(0, 0.5)
            )
        })
    }
}
