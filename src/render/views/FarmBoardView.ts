// The two lists on the wooden board beside the field in landscape: the run's upgrades and the
// farm's news. They only show what a portrait player can also look up, and take no action, so
// neither layout has an edge. Portrait doesn't have them. See specs/ui.md, "Landscape".
import type { GameObjects, Scene } from "phaser"
import type { GameState } from "../../sim/types"
import { UPGRADES } from "../../sim/upgrades"
import { newsEntryText, ownedUpgradeText, stackUpgrades, upgradeDescription } from "../format"
import type { NewsEntry } from "../format"
import { Slice, addIcon, eventIcon, upgradeIcon } from "../art"
import { COLORS, body, ink } from "../theme"
import { playLayout } from "./layout"
import type { Edges } from "./layout"
import { ScrollList } from "./ScrollList"

const PAD = 18
const HEADING_H = 50
const ROW_H = 92
const ROW_GAP = 8
const BAR_ROOM = 14 // for the list's scroll bar
const NEWS_H = 44
const NEWS_ROWS = 6

export class FarmBoardView {
    private scene: Scene
    private at = playLayout().info
    private list: ScrollList | null = null
    private drawn = "" // what is shown now, so it is only redrawn when that changes
    private news: { destroy(): void }[] = []
    private empty: GameObjects.Text | null = null

    constructor(scene: Scene) {
        this.scene = scene
        if (this.at === null) return
        const { upgrades, news } = this.at
        this.addCard(upgrades, "Your upgrades")
        this.addCard(news, "Farm news")
        this.list = new ScrollList(scene, {
            left: upgrades.left + PAD,
            top: upgrades.top + HEADING_H,
            width: upgrades.right - upgrades.left - 2 * PAD,
            height: upgrades.bottom - upgrades.top - HEADING_H - 16
        })
        this.empty = this.note("Upgrades you pick or buy show here.", upgrades)
    }

    update(state: GameState, news: NewsEntry[]): void {
        if (this.at === null) return
        const lines = news.slice(0, NEWS_ROWS).map((entry) => newsEntryText(entry, state))
        const next = JSON.stringify([state.upgrades, lines])
        if (next === this.drawn) return
        this.drawn = next
        this.drawUpgrades(state)
        for (const part of this.news) part.destroy()
        this.news = lines.length === 0 ? [this.note("Nothing so far.", this.at.news)] : []
        lines.forEach((text, i) => {
            const { left, top } = this.at!.news
            const y = top + HEADING_H + NEWS_H / 2 + i * NEWS_H
            this.news.push(
                addIcon(this.scene, eventIcon(news[i].id), left + PAD + 20, y, 38).setAlpha(
                    text.live ? 1 : 0.6
                ),
                this.scene.add
                    .text(left + PAD + 52, y, text.line, text.live ? ink(21) : body(20))
                    .setOrigin(0, 0.5)
            )
        })
    }

    // The list listens to the scene's pointer, so a rebuilt screen has to let go of it.
    destroy(): void {
        this.list?.destroy()
    }

    private addCard({ left, right, top, bottom }: Edges, title: string): void {
        const [w, h] = [right - left, bottom - top]
        new Slice(this.scene, "ui-card-parchment", left + w / 2, top + h / 2, w, h)
        this.scene.add.text(left + PAD, top + 28, title, ink(23)).setOrigin(0, 0.5)
    }

    private note(text: string, { left, right, top }: Edges): GameObjects.Text {
        return this.scene.add
            .text((left + right) / 2, top + HEADING_H + 34, text, body(20))
            .setOrigin(0.5)
    }

    // A row per upgrade, alike copies counted together.
    private drawUpgrades(state: GameState): void {
        const { scene } = this
        const list = this.list!.clear()
        const stacks = stackUpgrades(state.upgrades)
        const { left } = list
        const w = list.width - BAR_ROOM
        stacks.forEach(({ copy, count }, i) => {
            const y = ROW_H / 2 + i * (ROW_H + ROW_GAP)
            const room = w - 86 - (count > 1 ? 64 : 12)
            const wrap = { wordWrap: { width: room } }
            const name = scene.add.text(left + 86, 0, ownedUpgradeText(copy), ink(18, wrap))
            const about = scene.add.text(
                left + 86,
                0,
                upgradeDescription(UPGRADES.upgrades[copy.id], copy.tier),
                body(18, wrap)
            )
            name.setY(y - (name.height + about.height) / 2)
            about.setY(name.y + name.height)
            list.add(
                new Slice(scene, "ui-card-parchment", left + w / 2, y, w, ROW_H),
                scene.add
                    .rectangle(left + 6, y, 10, ROW_H - 18, COLORS.tier[copy.tier])
                    .setOrigin(0, 0.5),
                addIcon(scene, upgradeIcon(copy.id), left + 50, y, 56),
                name,
                about
            )
            if (count > 1)
                list.add(scene.add.text(left + w - 14, y, `×${count}`, ink(25)).setOrigin(1, 0.5))
        })
        list.setContentHeight(Math.max(0, stacks.length * (ROW_H + ROW_GAP) - ROW_GAP))
        this.empty!.setVisible(stacks.length === 0)
    }
}
