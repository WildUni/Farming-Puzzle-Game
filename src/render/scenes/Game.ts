import { Scene, GameObjects } from "phaser"
import type { Action, CropTable, GameMode, GameState, LogEntry } from "../../sim/types"
import { createGame, applyAction, step, nextOrderPreview, miracleTargets } from "../../sim/main"
import { TICKS_PER_SECOND } from "../../sim/game_constants"
import {
    bestScoreText,
    CHECKING_RUN_TEXT,
    debugText,
    CUSTOM_SEED_TEXT,
    OFFLINE_RUN_TEXT,
    runOutcomeText,
    xpGainText,
    farmNews
} from "../format"
import type { NewsEntry } from "../format"
import { awardXp, boardFor, cropLevels, recordScore } from "../../app/saves"
import { runXp } from "../../sim/crop_levels"
import { finalScore } from "../../sim/scoring"
import { getSave, putSave } from "../saves"
import { discover, online, watchScene } from "../online"
import type { GameData } from "../online"
import type { RunTicket } from "../../app/online"
import { seenIn } from "../../app/almanac"
import { DEBUG_TEXT, light } from "../theme"
import { addCover } from "../art"
import { isWide, onSideways, placeColumn } from "../wide"
import { playLayout } from "../views/layout"
import { riseIn } from "../views/slide"
import { curtainBusy, goTo, playRun } from "./Curtain"
import { OrdersView } from "../views/OrdersView"
import { StatsView } from "../views/StatsView"
import { PlotsView } from "../views/PlotsView"
import { CropBar } from "../views/CropBar"
import { PauseView } from "../views/PauseView"
import { GameOverView } from "../views/GameOverView"
import { UpgradePickView } from "../views/UpgradePickView"
import { PowerUpBar } from "../views/PowerUpBar"
import { NewsTicker } from "../views/NewsTicker"
import { DebugPanel } from "../views/DebugPanel"
import { DrawerView } from "../views/DrawerView"
import { FarmBoardView } from "../views/FarmBoardView"
import { RaccoonView } from "../views/RaccoonView"
import { ShopButtonView } from "../views/ShopButtonView"
import type { ShopData } from "./Shop"
import { POWER_UPS, powerUpTargets } from "../../sim/powerups"
import { fertilizerTargets } from "../../sim/economy"
import { isShopOpen } from "../../sim/shop"
import { cues } from "../cues"
import type { Cue } from "../cues"

const MS_PER_TICK = 1000 / TICKS_PER_SECOND
const MAX_CATCH_UP_TICKS = 5 // a background tab doesn't jump ahead when it comes back
const GAP = 12
const SHAKE_MS = 280
const SHAKE_STRENGTH = 0.012

// Owns one run: holds the GameState, advances it on a fixed tick, turns clicks into
// actions, and hands each new state to the views.
export class Game extends Scene {
    private crops: CropTable
    private seed: number
    private mode: GameMode
    private standard: boolean
    private picked: string[] | null // the crops brought, or null for every crop
    private preloaded: string[] = [] // the power-ups brought
    private customSeed: boolean // typed by the player: no XP and no ranking
    private ticket: RunTicket | null // set when the server started this run and will check it
    private state: GameState
    private news: NewsEntry[] = [] // the events so far, for landscape's Farm news
    private shown: GameState | null // the state last drawn, for working out the juice cues
    private log: LogEntry[]
    private elapsed: number
    private paused: boolean
    private selectedCrop: string // the crop bar's selection; an empty plot click plants it
    private choosingSlot: number | null // power-up slot whose plot or order target is being picked
    private fertilizing: boolean // the plot to fertilize is being picked
    private miracling: boolean // the plot for Miracle grow is being picked

    private farm: GameObjects.Image | null // the background, in portrait
    private orders: OrdersView
    private stats: StatsView
    private plots: PlotsView
    private cropBar: CropBar
    private pause: PauseView
    private gameOver: GameOverView
    private upgradePick: UpgradePickView
    private powerUpBar: PowerUpBar
    private ticker: NewsTicker
    private drawer: DrawerView
    private raccoon: RaccoonView
    private shopButton: ShopButtonView
    private farmBoard: FarmBoardView
    private debugPanel: DebugPanel | null // dev builds only
    private debugged: boolean // the debug menu changed this run, so its log won't replay
    private seen: Set<string> // the almanac so far
    private bestLine: string | null // the summary's high-score line, set once when the run ends
    private debug: GameObjects.Text | null // dev builds only

    constructor() {
        super("Game")
    }

    // The seed and mode come from the mode select, or from a restart.
    init(data: Partial<GameData>) {
        this.seed = data.seed ?? 0
        this.mode = data.mode ?? "survival"
        this.standard = data.standard ?? false
        this.picked = data.crops ?? null
        this.preloaded = data.powerUps ?? []
        this.customSeed = data.customSeed ?? false
        this.ticket = data.ticket ?? null
    }

    create() {
        // The run carries on when the window changes shape, on a screen made anew.
        placeColumn(this, "run", () => {
            this.clearViews()
            this.makeViews()
            this.render()
        })
        // A phone turned sideways hides the game.
        onSideways(this, () => !this.paused && this.togglePause())

        // Only the crops brought on the pre-run sheet: the crop bar shows them and orders ask
        // for them alone.
        const all = this.registry.get("crops") as CropTable
        const ids = (this.ticket?.crops ?? this.picked ?? Object.keys(all)).filter(
            (id) => id in all
        )
        this.crops = Object.fromEntries(
            (ids.length > 0 ? ids : Object.keys(all)).map((id) => [id, all[id]])
        )
        // The saved crop levels come along; a Classic run ignores them. A run the server
        // started uses exactly the config the server will replay it with.
        this.news = []
        this.state = createGame(
            this.seed,
            this.ticket?.config ?? {
                mode: this.mode,
                allowPowerUps: true,
                allowEvents: true,
                standard: this.standard,
                cropLevels: cropLevels(getSave(this)),
                startPowerUps: this.preloaded
            }
        )
        this.shown = null
        this.log = []
        this.elapsed = 0
        this.paused = false
        this.choosingSlot = null
        this.fertilizing = false
        this.miracling = false
        this.debugged = false
        this.seen = new Set(getSave(this).seen)
        this.bestLine = null
        this.selectedCrop = Object.keys(this.crops).sort()[0]

        this.debugPanel = import.meta.env.DEV
            ? new DebugPanel(this.crops, (change) => this.applyDebug(change))
            : null
        this.events.once("shutdown", () => {
            this.debugPanel?.destroy()
            this.scene.stop("Shop")
        })
        this.makeViews()

        const keys = this.input.keyboard!
        keys.on("keydown-P", () => this.togglePause())
        keys.on("keydown-ESC", () => {
            if (this.choosingSlot !== null || this.fertilizing || this.miracling)
                this.stopChoosing()
            else this.togglePause()
        })
        if (import.meta.env.DEV) {
            keys.on("keydown-R", () => this.scene.restart(this.runData(this.seed)))
            keys.on("keydown-L", () => this.printLog())
            keys.on("keydown-BACKTICK", () => this.debugPanel?.toggle())
        }

        this.render()
        // Within the time the doors take to open.
        riseIn(
            this,
            this.children.list.filter((o) => o !== this.farm),
            { wait: 60, stagger: 130 }
        )
    }

    // Everything on the screen, for the layout the window has now (playLayout). In landscape the
    // Backdrop scene draws the field behind it.
    private makeViews(): void {
        this.farm = isWide() ? null : addCover(this, "bg-run-farm")
        this.orders = new OrdersView(this, (id) => this.onOrderClick(id))
        this.stats = new StatsView(this, this.crops)
        this.plots = new PlotsView(this, (i) => this.onPlotClick(i))
        this.cropBar = new CropBar(this, this.crops, (cropId) => this.onCropPick(cropId))
        this.stats.update(this.state) // builds the table so its height is known
        this.upgradePick = new UpgradePickView(
            this,
            this.crops,
            (upgradeId, target) =>
                this.act(
                    target === null
                        ? { type: "chooseUpgrade", upgradeId }
                        : { type: "chooseUpgrade", upgradeId, target }
                ),
            () => this.act({ type: "rerollOffer" })
        )
        this.powerUpBar = new PowerUpBar(this, (slot) => this.onPowerUpClick(slot))
        this.ticker = new NewsTicker(this)
        this.drawer = new DrawerView(
            this,
            () => this.toggleFertilizing(),
            () => this.toggleMiracle()
        )
        this.shopButton = new ShopButtonView(this, () => this.openShop())
        this.farmBoard = new FarmBoardView(this)
        this.raccoon = new RaccoonView(this, () => this.act({ type: "shooRaccoon" }))
        this.pause = new PauseView(this, {
            onToggle: () => this.togglePause(),
            onRestart: () => this.restartNewSeed(),
            onQuit: () => void goTo(this, "MainMenu", this.menuData())
        })
        this.gameOver = new GameOverView(
            this,
            () => this.restartNewSeed(),
            () => void goTo(this, "MainMenu", this.menuData())
        )
        this.debug = import.meta.env.DEV
            ? this.add
                  .text(playLayout().debug.x, playLayout().debug.y, "", DEBUG_TEXT)
                  .setOrigin(0, 1)
                  .setAlpha(0.7)
                  .setDepth(1000)
            : null
    }

    private clearViews(): void {
        this.tweens.killAll()
        this.time.removeAllEvents()
        this.farmBoard.destroy()
        for (const object of [...this.children.list]) object.destroy()
    }

    // Fixed-tick loop: step() once per MS_PER_TICK of real time. Paused, or while an
    // upgrade offer or the shop is open, the counter stops.
    update(_time: number, delta: number) {
        if (curtainBusy(this)) return // the run starts once the doors are open
        if (this.paused || this.state.status === "ended") return
        if (this.state.upgradeOffer !== null || isShopOpen(this.state)) {
            this.elapsed = 0
            return
        }

        this.elapsed = Math.min(this.elapsed + delta, MAX_CATCH_UP_TICKS * MS_PER_TICK)
        while (this.elapsed >= MS_PER_TICK && this.state.status === "running") {
            this.state = step(this.state, this.crops)
            this.elapsed -= MS_PER_TICK
        }
        if (
            this.state.status === "ended" ||
            this.state.upgradeOffer !== null ||
            isShopOpen(this.state)
        ) {
            this.choosingSlot = null
            this.fertilizing = false
            this.miracling = false
        }
        this.render()
    }

    private render(): void {
        this.news = farmNews(this.news, this.state)
        // Drop target mode once nothing can be targeted (the last growing crop turned ready).
        if (this.choosingSlot !== null && this.targets() === null) this.choosingSlot = null
        if (this.fertilizing && fertilizerTargets(this.state).length === 0) this.fertilizing = false
        if (this.miracling && miracleTargets(this.state).length === 0) this.miracling = false
        const aiming = this.choosingSlot === null ? null : this.choosingDef()?.target
        const plotTargets =
            aiming === "plot"
                ? this.targets()
                : this.fertilizing
                  ? fertilizerTargets(this.state)
                  : this.miracling
                    ? miracleTargets(this.state)
                    : null
        this.orders.update(
            this.state,
            nextOrderPreview(this.state, this.crops),
            aiming === "order" ? this.targets() : null
        )
        this.stats.update(this.state)
        // Landscape's tickets are beside the field, not above it.
        const top = isWide() ? 0 : this.orders.bottom + GAP
        this.plots.update(this.state, null, plotTargets, top)
        // The crop bar and the drawer are off while something covers the board.
        const boardFree =
            !this.paused &&
            this.state.status === "running" &&
            this.state.upgradeOffer === null &&
            !isShopOpen(this.state)
        this.drawer.update(this.state, boardFree, this.fertilizing, this.miracling)
        this.cropBar.update(this.state.inventory, this.selectedCrop, boardFree, !this.drawer.isOpen)
        this.raccoon.update(this.state, boardFree)
        this.shopButton.update(this.state, this.paused)
        this.farmBoard.update(this.state, this.news)
        this.powerUpBar.update(this.state, this.choosingSlot)
        this.ticker.update(this.state)
        this.pause.update(this.paused)
        this.upgradePick.update(this.state)
        if (this.state.status === "ended" && this.bestLine === null) this.saveScore()
        this.gameOver.update(this.state, this.bestLine ?? "")
        if (this.shown !== null) this.playCues(cues(this.shown, this.state))
        this.shown = this.state
        this.noteDiscoveries()
        this.debug?.setText(debugText(this.state, this.seed, this.paused, this.debugged))
        this.debugPanel?.update(this.state)
    }

    // Adds what the player sees for the first time to the almanac. The debug menu can show
    // anything, so a run it changed adds nothing.
    private noteDiscoveries(): void {
        if (this.debugged) return
        const found = seenIn(this.state).filter((key) => !this.seen.has(key))
        if (found.length === 0) return
        for (const key of found) this.seen.add(key)
        discover(this, found)
    }

    // Juice for what changed since the last render. See specs/ui.md, "Juice".
    private playCues(list: Cue[]): void {
        for (const cue of list) {
            switch (cue.kind) {
                case "harvest":
                    this.plots.pop(cue.plot, cue.cropId)
                    break
                case "score":
                    this.floatScore(cue.points, cue.orderId)
                    break
                case "lifeLost":
                    this.cameras.main.shake(SHAKE_MS, SHAKE_STRENGTH)
                    break
            }
        }
    }

    // "+N" floats up from the filled order's card (or the Score row) and fades.
    private floatScore(points: number, orderId: number | null): void {
        const card = orderId === null ? undefined : this.orders.leftCard(orderId)
        const at =
            card === undefined
                ? this.stats.scorePoint
                : { x: card.x + card.w / 2, y: card.y + card.h / 2 }
        const text = this.add
            .text(at.x, at.y, `+${points}`, light(42, "#4a2a10", { color: "#ffe14d" }))
            .setOrigin(0.5)
            .setDepth(140) // above the board, below the upgrade pick
        this.tweens.add({
            targets: text,
            y: at.y - 70,
            alpha: 0,
            duration: 900,
            ease: "Cubic.Out",
            onComplete: () => text.destroy()
        })
    }

    // Once per run, when it ends: saves the final score if it beats the board's best (the
    // mode's, or its Classic one), and gives each crop delivered its XP (runXp). A run changed
    // by the debug menu saves neither. The summary's last lines show the best and the XP.
    private saveScore(): void {
        const score = finalScore(this.state)
        const board = boardFor(this.mode, this.standard)
        const result = recordScore(getSave(this), board, score)
        this.bestLine = bestScoreText(result.best, result.newBest, this.debugged)
        if (this.debugged) return
        // An online player's XP is the server's to give: a run it didn't start earns none.
        if (online !== null && online.linked && this.ticket === null) {
            putSave(this, result.save)
            this.bestLine += `\n${OFFLINE_RUN_TEXT}`
            return
        }
        const earned = this.customSeed ? {} : runXp(this.state, score)
        const { save, gains } = awardXp(result.save, earned)
        putSave(this, save)
        const all = this.registry.get("crops") as CropTable
        const lines = gains.map((gain) => xpGainText(gain, all))
        if (this.customSeed) lines.push(CUSTOM_SEED_TEXT)
        if (lines.length > 0) this.bestLine = [this.bestLine, ...lines].join("\n")
        if (online !== null && this.ticket !== null) void this.sendRun(this.ticket, score)
    }

    // Sends the finished run to be checked, and says how it went under the summary.
    private async sendRun(ticket: RunTicket, score: number): Promise<void> {
        const line = this.bestLine
        this.bestLine = `${line}\n${CHECKING_RUN_TEXT}`
        const shown = watchScene(this)
        const outcome = await online!.submitRun({
            runId: ticket.runId,
            log: this.log,
            finalTick: this.state.tick,
            score
        })
        if (!shown()) return
        this.bestLine = `${line}\n${runOutcomeText(outcome, online!.profile)}`
        this.gameOver.update(this.state, this.bestLine)
    }

    // The scene data for another run of this kind on `seed`.
    private runData(seed: number): GameData {
        return {
            seed,
            mode: this.mode,
            standard: this.standard,
            crops: this.picked,
            powerUps: this.preloaded,
            customSeed: this.customSeed,
            ticket: null
        }
    }

    // The hub's data: the mode just played, Buffed or Classic, and what the run brought (so
    // the pre-run sheet opens with the same picks).
    private menuData(): {
        mode: GameMode
        standard: boolean
        crops: string[] | null
        powerUps: string[]
    } {
        return {
            mode: this.mode,
            standard: this.standard,
            crops: this.picked,
            powerUps: this.preloaded
        }
    }

    // Restart on the game-over panel and the pause menu: a fresh run on a new random seed.
    private restartNewSeed(): void {
        const { mode, standard, preloaded: powerUps } = this
        const crops = this.picked ?? Object.keys(this.crops)
        void playRun(this, { mode, standard, seed: null, crops, powerUps })
    }

    private togglePause(): void {
        if (this.state.status === "ended") return
        this.paused = !this.paused
        if (this.paused) {
            this.choosingSlot = null
            this.fertilizing = false
            this.miracling = false
        }
        this.render()
    }

    // Prints what's needed to replay this run: the seed and every logged action.
    private printLog(): void {
        if (this.debugged) {
            console.warn("This run was changed by the debug menu, so this log won't replay.")
        }
        console.log(`Action log (seed ${this.seed}, tick ${this.state.tick}):`)
        console.log(JSON.stringify({ seed: this.seed, log: this.log }))
    }

    // Debug menu changes skip applyAction and the log, so the run is marked debugged.
    private applyDebug(change: (state: GameState) => GameState | null): boolean {
        const next = change(this.state)
        if (next === null) return false
        this.state = next
        this.debugged = true
        this.render()
        return true
    }

    // Every player move goes through here so it is checked by the sim and logged for replay.
    private act(action: Action): boolean {
        if (this.paused) return false
        const next = applyAction(this.state, action, this.crops)
        if (next === null) return false
        this.log.push({ tick: this.state.tick, action })
        this.state = next
        this.render()
        return true
    }

    // The definition of the power-up being aimed, or null.
    private choosingDef() {
        if (this.choosingSlot === null) return null
        return POWER_UPS.powerUps[this.state.powerUps[this.choosingSlot]] ?? null
    }

    // Plots or order ids the power-up being aimed can go on, or null when not choosing (or none
    // are valid).
    private targets(): number[] | null {
        if (this.choosingSlot === null) return null
        const targets = powerUpTargets(this.state, this.choosingSlot)
        return targets.length > 0 ? targets : null
    }

    // Untargeted power-up: use it. Plot or order power-up: start (or cancel) choosing its target.
    private onPowerUpClick(slot: number): void {
        if (this.paused) return
        const def = POWER_UPS.powerUps[this.state.powerUps[slot]]
        if (def === undefined) return
        if (def.target === null) {
            this.stopChoosing()
            this.act({ type: "usePowerUp", slot })
            return
        }
        this.fertilizing = false
        this.miracling = false
        this.choosingSlot = this.choosingSlot === slot ? null : slot
        this.render()
    }

    private stopChoosing(): void {
        this.choosingSlot = null
        this.fertilizing = false
        this.miracling = false
        this.render()
    }

    // The Miracle grow button: start (or cancel) choosing the growing plot to finish.
    private toggleMiracle(): void {
        if (this.paused) return
        this.choosingSlot = null
        this.fertilizing = false
        this.miracling = !this.miracling
        this.render()
    }

    // The drawer's Fertilize button: start (or cancel) choosing the plot to fertilize.
    private toggleFertilizing(): void {
        if (this.paused) return
        this.choosingSlot = null
        this.miracling = false
        this.fertilizing = !this.fertilizing
        this.render()
    }

    // Plot with crows: scare them off. Empty plot: plant the crop bar's crop. Ready plot: harvest
    // it. Growing plot: nothing.
    // While a power-up's target is being chosen, a click picks (or cancels) instead.
    private onPlotClick(plot: number): void {
        if (
            this.paused ||
            this.state.status === "ended" ||
            this.state.upgradeOffer !== null ||
            isShopOpen(this.state)
        ) {
            return
        }
        if (this.choosingSlot !== null) {
            const slot = this.choosingSlot
            const aimsAtPlot = this.choosingDef()?.target === "plot"
            this.choosingSlot = null
            if (aimsAtPlot && powerUpTargets(this.state, slot).includes(plot)) {
                this.act({ type: "usePowerUp", slot, target: plot })
            }
            this.render()
            return
        }
        if (this.miracling) {
            this.miracling = false
            if (miracleTargets(this.state).includes(plot)) {
                this.act({ type: "useMiracleGrow", plot })
            }
            this.render()
            return
        }
        if (this.fertilizing) {
            this.fertilizing = false
            if (fertilizerTargets(this.state).includes(plot)) {
                this.act({ type: "useFertilizer", plot })
            }
            this.render()
            return
        }
        // Crows on this plot: the click scares them off instead of harvesting.
        if (this.act({ type: "scareCrows", plot })) return
        switch (this.state.plots[plot].state) {
            case "empty":
                this.act({ type: "plant", plot, cropId: this.selectedCrop })
                return
            case "ready":
                this.act({ type: "harvest", plot })
                return
            case "growing":
                // Birds' seeds are dug up; during a Drought any other crop is watered.
                if (!this.act({ type: "digUp", plot })) this.act({ type: "waterPlot", plot })
                return
        }
    }

    // applyAction refuses the delivery if the inventory is short, so no check is needed here.
    // While an order power-up is being aimed, a click fills that order (or cancels) instead.
    private onOrderClick(orderId: number): void {
        this.fertilizing = false
        this.miracling = false
        if (this.choosingSlot !== null) {
            const slot = this.choosingSlot
            const aimsAtOrder = this.choosingDef()?.target === "order"
            this.choosingSlot = null
            if (aimsAtOrder && powerUpTargets(this.state, slot).includes(orderId)) {
                this.act({ type: "usePowerUp", slot, target: orderId })
            }
            this.render()
            return
        }
        this.act({ type: "deliver", orderId })
    }

    // The crop bar: select a crop. It stays selected until another is clicked.
    private onCropPick(cropId: string): void {
        this.selectedCrop = cropId
        this.render()
    }

    // The Shop button: sends openShop, then launches the shop page over this scene and pauses
    // this one (the clock is stopped anyway, and the page takes every click).
    private openShop(): void {
        if (!this.act({ type: "openShop" })) return
        this.stopChoosing()
        const data: ShopData = {
            crops: this.crops,
            state: () => this.state,
            act: (action) => this.act(action),
            close: () => this.closeShop()
        }
        this.scene.launch("Shop", data)
        this.scene.pause()
    }

    // The shop page's Close: sends closeShop, closes the page, and the clock resumes.
    private closeShop(): void {
        if (!this.act({ type: "closeShop" })) return
        this.scene.stop("Shop")
        this.scene.resume()
        this.elapsed = 0
        this.render()
    }
}
