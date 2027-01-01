// Text shown on screen, built from plain state. No Phaser imports so it can be unit tested.
import type {
    AuthResult,
    FeedbackResult,
    NameResult,
    OnlineProfile,
    PlayedRun,
    RunOutcome
} from "../app/online"
import type { AlmanacEntry } from "../app/almanac"
import type { RankBoard } from "../sim/submission"
import type {
    GameMode,
    GameState,
    ModifierStat,
    Order,
    Crop,
    CropTable,
    OwnedUpgrade,
    ActiveEffect,
    PowerUpDef,
    EventDef,
    Tier,
    UpgradeDef,
    UpgradeTarget
} from "../sim/types"
import { TICKS_PER_SECOND, TIERS } from "../sim/game_constants"
import { MODES, upcomingRushWave } from "../sim/modes"
import { timeLeft, ordersBlocked } from "../sim/orders"
import { runLevel } from "../sim/difficulty"
import { MAX_START_POWER_UPS, maxLivesFor, orderRules, rerollPriceFor } from "../sim/main"
import { sellValueFor, storageCap, storageUsed } from "../sim/economy"
import { UPGRADES, copyCount, effectAmount, modifiersFor, scalePct } from "../sim/upgrades"
import {
    isMaxed,
    itemPrice,
    ordersToFreeRestock,
    restockPrice,
    sellBlock,
    sellRefund,
    stockItem
} from "../sim/shop"
import { POWER_UPS, durationFor } from "../sim/powerups"
import { EVENTS, shieldedPlots } from "../sim/events"
import { appliesTo, fogged, raccoonAt } from "../sim/effects"
import { comboPctFor, scoreBreakdown } from "../sim/scoring"
import type { ScoreLineKind } from "../sim/scoring"
import { levelBonus, levelUpCost, xpToNext } from "../sim/crop_levels"
import type { CropProgress } from "../sim/crop_levels"
import type { CropGain } from "../app/saves"

const MAX_HEARTS = 5 // a cap above this shows lives as a count

// Lives as hearts: a full heart per life and an empty one up to the cap `max`, e.g. "♥♥♡".
// Past MAX_HEARTS, "♥ xN".
function heartsText(lives: number, max: number = lives): string {
    const held = Math.max(0, lives)
    const cap = Math.max(held, max)
    if (cap > MAX_HEARTS) return `♥ x${held}`
    if (cap === 0) return "none"
    return "♥".repeat(held) + "♡".repeat(cap - held)
}

// Tier name as shown on a card, e.g. "Rare".
function tierName(tier: Tier): string {
    return tier.charAt(0).toUpperCase() + tier.slice(1)
}

// An upgrade's one-line description with {0}, {1}, ... replaced by each effect's size at `tier`.
function upgradeDescription(def: UpgradeDef, tier: Tier): string {
    return def.text.replace(/\{(\d+)\}/g, (match, i: string) => {
        const n = Number(i)
        return n < def.effects.length ? String(Math.abs(effectAmount(def, n, tier))) : match
    })
}

// How a stat reads in an upgrade's before → after line: its name, and how its value is shown
// ("%": 95%, "s": 2 s, "flag": Off / On, "": a plain number).
type StatLabel = { label: string; unit: "%" | "s" | "flag" | "" }

// Every stat an upgrade can change, so a new stat can't ship without a label (the Record type
// makes a missing one a compile error).
const STAT_LABELS: Record<ModifierStat, StatLabel> = {
    extraPlots: { label: "Extra plots", unit: "" },
    growthPct: { label: "Growth time", unit: "%" },
    yieldBonus: { label: "Extra crops a harvest", unit: "" },
    bumperChance: { label: "Bumper chance", unit: "%" },
    orderTimePct: { label: "Order time", unit: "%" },
    coinsPerOrder: { label: "Bonus coins an order", unit: "" },
    lifePricePct: { label: "Life price", unit: "%" },
    dropChance: { label: "Drop chance", unit: "%" },
    powerUpSlots: { label: "Power-up slots", unit: "" },
    powerUpDurationPct: { label: "Power-up length", unit: "%" },
    warnBonusSeconds: { label: "Extra event warning", unit: "s" },
    goodEventPct: { label: "Good event chance", unit: "%" },
    eventGapPct: { label: "Time between events", unit: "%" },
    rainCutPct: { label: "Rain shower boost", unit: "%" },
    sunnyDurationPct: { label: "Sunny spell length", unit: "%" },
    deliverBonusPct: { label: "Generous customer bonus", unit: "%" },
    frostDurationPct: { label: "Frost length", unit: "%" },
    crowDurationPct: { label: "Crows' stay", unit: "%" },
    moleBlockChance: { label: "Chance to stop Moles", unit: "%" },
    shielded: { label: "Shielded from bad events", unit: "flag" },
    bumperExtra: { label: "Crops a Bumper adds", unit: "" },
    smallOrderChance: { label: "Small order chance", unit: "%" },
    sneakPeek: { label: "See the next order", unit: "flag" },
    pestBan: { label: "Pests kept away", unit: "flag" },
    earlyBirdCoins: { label: "Early bird coins", unit: "" },
    levelPacePct: { label: "Orders a level takes", unit: "%" },
    extraLives: { label: "Extra lives", unit: "" },
    lastStandGrowthPct: { label: "Last-life growth time", unit: "%" },
    secondChance: { label: "Chance to keep a life", unit: "%" },
    secondWindPct: { label: "Order time after a lost life", unit: "%" },
    wormBonusPct: { label: "Worms' extra crops", unit: "%" },
    neighborReplant: { label: "Neighbor replants", unit: "flag" },
    cloverExtraPlots: { label: "Extra clover plots", unit: "" },
    waterBonusSeconds: { label: "Extra time a watering", unit: "s" },
    birdPlotsPct: { label: "Plots Birds seed", unit: "%" },
    rotPct: { label: "Rot's share", unit: "%" },
    fogDurationPct: { label: "Fog length", unit: "%" },
    emergencyTimePct: { label: "Emergency order time", unit: "%" },
    crashPricePct: { label: "Price in a crash", unit: "%" },
    mixKeepPct: { label: "Mix-up crops kept", unit: "%" },
    raccoonDurationPct: { label: "Raccoon's wait", unit: "%" },
    fakeReveal: { label: "Fakes labelled", unit: "flag" },
    storageBonus: { label: "Extra storage", unit: "" },
    fertilizerUnlocked: { label: "Fertilizer", unit: "flag" },
    comboMissesForgiven: { label: "Misses forgiven", unit: "" },
    comboStepBonusPct: { label: "Combo step bonus", unit: "%" },
    comboStartPct: { label: "Combo head start", unit: "%" },
    rushValuePct: { label: "Rush pay bonus", unit: "%" },
    finalePct: { label: "Finale bonus", unit: "%" },
    doubleDeliveryPct: { label: "Double delivery bonus", unit: "%" },
    sellPricePct: { label: "Sell price", unit: "%" },
    miracleGrow: { label: "Miracle grow", unit: "flag" },
    miracleRechargeSeconds: { label: "Miracle grow recharge", unit: "s" },
    quickSoilSeconds: { label: "Growth time cut", unit: "s" },
    autoHarvest: { label: "Harvests itself", unit: "flag" },
    interestPct: { label: "Interest", unit: "%" },
    shopPricePct: { label: "Shop prices", unit: "%" },
    freeRestockBonus: { label: "Extra free restocks", unit: "" },
    restockOrdersCut: { label: "Orders saved a restock", unit: "" },
    restockBankBonus: { label: "Extra banked restocks", unit: "" },
    tierLuck: { label: "Tier luck", unit: "" }
}

// Between a stat's before and after values. No-break spaces keep "95% → 90%" together when a
// card wraps the line, so it breaks after the label instead of after the arrow.
const ARROW = " → "

function statValueText(value: number, unit: StatLabel["unit"]): string {
    switch (unit) {
        case "%":
            return `${value}%`
        case "s":
            return `${value} s`
        case "flag":
            return value > 0 ? "On" : "Off"
        case "":
            return String(value)
    }
}

// What picking (or buying) one more copy of `def` at `tier` changes: one "Growth time 95% → 90%"
// line per stat it moves, worked out from the run's totals before and after (so caps show: a
// stat already at its limit gives no line). A targeted upgrade is shown from the run-wide totals,
// as if its plot or crop had no copies yet. Instant upgrades (Promotion) change no stat.
function upgradeStatLines(
    def: UpgradeDef,
    tier: Tier,
    upgrades: readonly OwnedUpgrade[]
): string[] {
    const before = modifiersFor(upgrades)
    const after = modifiersFor([...upgrades, { id: def.id, tier, target: null }])
    const stats = [...new Set(def.effects.map((e) => e.stat))]
    return stats
        .filter((stat) => before[stat] !== after[stat])
        .map((stat) => {
            const { label, unit } = STAT_LABELS[stat]
            return `${label} ${statValueText(before[stat], unit)}${ARROW}${statValueText(after[stat], unit)}`
        })
}

// Text on an upgrade pick card: name (drawn on the tier-coloured ribbon, so the tier needs no
// words), what it does at that tier, what it changes (upgradeStatLines), and the copy count
// after picking it.
function upgradeCardText(def: UpgradeDef, tier: Tier, upgrades: readonly OwnedUpgrade[]): string {
    const copies = `${copyCount(upgrades, def.id) + 1} / ${def.maxCopies}`
    return [
        def.name,
        upgradeDescription(def, tier),
        ...upgradeStatLines(def, tier, upgrades),
        copies
    ].join("\n")
}

// Title of the target step after a targeted card is clicked.
function targetTitle(def: UpgradeDef): string {
    return def.target === "plot" ? "Choose a plot" : "Choose a crop"
}

// Label on a target button: plots are counted from 1, crops show their id.
function targetText(target: UpgradeTarget): string {
    return typeof target === "number" ? `Plot ${target + 1}` : String(target)
}

// Summary on the game-over panel. Levels are shown counted from 1.
// Both modes list filled and failed orders; Survival also lists how long the run lasted
// (Timed always lasts the same time) and the level reached.
// Label of each end-of-run score line on the summary.
const SCORE_LINE_LABELS: Record<ScoreLineKind, string> = {
    bestCombo: "Best combo bonus",
    failedOrders: "Failed orders",
    coins: "Coins left"
}

// The score part of the summary: order points, each end-of-run line that changed the score
// ("Best combo bonus +140", "Failed orders -15"), then the final score.
function scoreLines(state: GameState): string[] {
    const { orderPoints, lines, total } = scoreBreakdown(state)
    const extra = lines
        .filter((line) => line.points !== 0)
        .map((line) => {
            const sign = line.points > 0 ? "+" : "-"
            return `${SCORE_LINE_LABELS[line.kind]} ${sign}${Math.abs(line.points)}`
        })
    return [`Order points ${orderPoints}`, ...extra, `Final score ${total}`]
}

function gameOverText(state: GameState): string {
    const lines = [
        ...scoreLines(state),
        `Orders filled ${state.ordersCompleted}`,
        `Orders failed ${state.ordersFailed}`
    ]
    if (state.mode === "survival") {
        lines.push(
            `Time survived ${formatClock(state.tick)}`,
            `Level reached ${runLevel(state) + 1}`
        )
    } else if (state.mode === "timed") {
        lines.push(`Best combo ${state.bestCombo}`)
    }
    return lines.join("\n")
}

// Title on the end-of-run panel: Survival ends when lives run out, Timed when the clock does.
function gameOverTitle(state: GameState): string {
    return state.mode === "timed" ? "Time's up" : "Game over"
}

// Modes the menu offers, in order. Puzzle joins once it has levels.
const PLAYABLE_MODES: GameMode[] = ["survival", "timed"]

// The mode's name; a Classic run's is "Classic Survival" or "Classic Timed".
function modeName(mode: GameMode, standard = false): string {
    const name = mode === "survival" ? "Survival" : mode === "timed" ? "Timed" : "Puzzle"
    return standard && mode !== "puzzle" ? `Classic ${name}` : name
}

// Mode-picker button: the name, then a one-line description.
function modeButtonText(mode: GameMode): string {
    switch (mode) {
        case "survival":
            return "Survival\nLast as long as you can"
        case "timed":
            return `Timed\nBest score in ${formatClock(MODES.timed.runTicks)}`
        case "puzzle":
            return "Puzzle\nSolve handmade levels"
    }
}

// A mode card's description: the second line of its mode-picker text.
function modeDescription(mode: GameMode): string {
    return modeButtonText(mode).split("\n")[1]
}

// The pre-run sheet's two lines of rules for a mode, and a third for a Classic run.
function modeRulesText(mode: GameMode, standard = false): string {
    const rules = baseRulesText(mode)
    return standard
        ? `${rules}
${CLASSIC_RULES_TEXT}`
        : rules
}

const CLASSIC_RULES_TEXT = "Classic: no power-ups and no crop level bonuses."

function baseRulesText(mode: GameMode): string {
    switch (mode) {
        case "survival":
            return "Fill orders before their timers run out.\nA failed order costs a life; the run ends with the last one."
        case "timed":
            return `Score all you can in ${formatClock(MODES.timed.runTicks)}.\nFill orders in a row to build a combo.`
        case "puzzle":
            return "Plan first, then play in real time.\nFill the level's orders in time."
    }
}

// Rows on the hub that are shown locked until they exist, top to bottom: the Daily Challenge
// above the playable modes, Puzzle below them.
const LOCKED_HUB_ROWS = ["Daily Challenge", "Puzzle"] as const

// The pre-run sheet's note under the seed field, and its error when no crop is picked.
// The note above Start on the pre-run sheet, for a Buffed or a Classic run.
function runKindNote(standard: boolean): string {
    return standard
        ? "Classic runs keep their own high scores"
        : "Crop levels and power-ups help in Buffed runs"
}
// The power-up slots' caption on the pre-run sheet.
function powerUpSlotsNote(standard: boolean): string {
    return standard ? "Not in Classic" : `Tap a slot · bring up to ${MAX_START_POWER_UPS}`
}

// How many crops a run brings: picked on the pre-run sheet's crop page.
const CROPS_TO_BRING = 3
const CROPS_FULL_TEXT = "Unpick a crop first"

// Crops a run must bring: CROPS_TO_BRING, or every crop when there are fewer.
function cropsNeeded(total: number): number {
    return Math.min(CROPS_TO_BRING, total)
}

// The picks the pre-run sheet opens with: the last picks when they are still a full set of
// known crops (in `ids` order), else the first cropsNeeded of `ids`.
function defaultCropPicks(ids: string[], last: string[] | null = null): string[] {
    const needed = cropsNeeded(ids.length)
    const kept = ids.filter((id) => last?.includes(id) ?? false)
    return kept.length === needed ? kept : ids.slice(0, needed)
}

// Tapping a crop on the crop page: unpicks a picked one, picks one while there is room. null
// when every pick is taken (the page then says CROPS_FULL_TEXT). Kept in `ids` order.
function toggleCropPick(ids: string[], picks: string[], id: string): string[] | null {
    if (picks.includes(id)) return picks.filter((p) => p !== id)
    if (picks.length >= cropsNeeded(ids.length)) return null
    return ids.filter((i) => i === id || picks.includes(i))
}

// The crop page's count line: "2 / 3 picked", or "Ready: 3 crops" once the set is full.
function cropPickText(picked: number, needed: number): string {
    return picked === needed ? `Ready: ${needed} crops` : `${picked} / ${needed} picked`
}

// How many more of a power-up can go in `slot` on the pre-run sheet: the number owned, less
// the copies already in the other slots.
function powerUpsLeft(
    owned: Record<string, number>,
    slots: (string | null)[],
    id: string,
    slot: number
): number {
    const used = slots.filter((s, i) => i !== slot && s === id).length
    return Math.max(0, (owned[id] ?? 0) - used)
}

// The power-up page's line on one power-up: how many are owned, and how many are still free.
function powerUpOwnedText(owned: number, left: number): string {
    return left === owned ? `Owned ×${owned}` : `Owned ×${owned} · ${left} left`
}

// The Settings pop-up's Reset save data button, its confirm step and what it says after.
const RESET_SAVE_TEXT = "Reset save data"
const RESET_CONFIRM_TEXT = "Tap again to reset"
const RESET_DONE_TEXT = "Save data cleared"

// The landing page once everything has loaded, and when a file failed to load.
const CONNECTING_TEXT = "Connecting..."
const GOOGLE_FAILED_TEXT = "Google login didn't work. Try again"
const TAP_TO_PLAY_TEXT = "Tap to play"
const LOAD_FAILED_TEXT = "Couldn't load the farm"

// The toast for the hub's trophy button when no server is set up.
const LEADERBOARD_SOON_TEXT = "Leaderboards coming soon"

// The hub's bottom tabs, in order. Only Hub has a page so far.
const HUB_TABS = ["Hub", "Inventory", "Store", "Profile"] as const
// The same pages in the landscape menu, and the buttons under them.
const WIDE_HUB_TABS = ["Play", "Inventory", "Store", "Profile", "Leaderboards"] as const
const LEADERBOARDS_TEXT = "Leaderboards"
const HOW_TO_TEXT = "How to play"

const COMING_SOON_TEXT = "Coming soon"

// The news ticker's line when there is no news, warning, event or rush wave to show.
const TICKER_IDLE_TEXT = "All quiet on the farm"

// Placeholder in the seed field: a blank seed picks one at random.
const SEED_PLACEHOLDER = "Seed: random"

// Under a mode button on the mode select: the saved high score, if there is one.
function modeBestText(best: number | undefined): string {
    return best === undefined ? "No best yet" : `Best ${best}`
}

// A hub mode card's best line: the Buffed best, then the Classic one when there is one.
function hubBestText(best: number | undefined, standardBest: number | undefined): string {
    if (standardBest === undefined) return modeBestText(best)
    const classic = `Classic ${standardBest}`
    return best === undefined ? classic : `Buffed ${best} · ${classic}`
}

// Last line of the end-of-run summary. A debugged run is not saved, so it shows nothing.
function bestScoreText(best: number, newBest: boolean, debugged: boolean): string {
    if (debugged) return "Not saved (debugged run)"
    return newBest ? "New best!" : `Best ${best}`
}

// The sound toggle on the mode select.
function soundButtonText(soundOn: boolean): string {
    return soundOn ? "Sound: on" : "Sound: off"
}

// Whole ticks as m:ss, rounding partial seconds up so 0:00 only shows at the very end.
function formatClock(ticks: number): string {
    const seconds = Math.max(0, Math.ceil(ticks / TICKS_PER_SECOND))
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}:${s.toString().padStart(2, "0")}`
}

// Timed mode counts down to the end of the run; other modes count up.
function timerText(state: GameState): string {
    return state.mode === "timed"
        ? formatClock(MODES.timed.runTicks - state.tick)
        : formatClock(state.tick)
}

// True while Fog hides growth and order timers.
function isFogged(state: GameState): boolean {
    return fogged(state.activeEffects, state.tick)
}

// An order ticket's crop rows: the crop, how many it wants, and how many are held.
function orderCropRows(
    order: Order,
    state: GameState
): { cropId: string; amount: string; have: string }[] {
    return Object.entries(order.required).map(([cropId, amount]) => ({
        cropId,
        amount: `x${amount}`,
        have: `have ${state.inventory[cropId] ?? 0}`
    }))
}

// The foot of an order ticket: what it pays and the time left ("?:??" in fog).
function orderFooterText(order: Order, state: GameState): { value: string; time: string } {
    const time = isFogged(state) ? "?:??" : formatClock(timeLeft(order, state.tick))
    return { value: String(order.value), time }
}

// First line of an order card. "GIANT x3" marks a Giant order and how many orders it merged,
// "RUSH" a rush wave order, "SMALL" one Small order halved, "MIXED" one a Mix-up changed, and
// "TIP +10" the extra coins Generous customer added to it.
function orderTitle(order: Order): string {
    const giant = order.giant === null ? "" : `GIANT x${order.giant.orders}`
    const tip = order.tip > 0 ? `TIP +${order.tip}` : ""
    const tags = [
        giant,
        order.rush ? "RUSH" : "",
        order.small ? "SMALL" : "",
        order.mixed ? "MIXED" : "",
        tip
    ].filter((t) => t !== "")
    return tags.length === 0 ? `Order #${order.id}` : `Order #${order.id}  ${tags.join(" ")}`
}

// When the next regular order arrives, for the board's free spot: "Next order in 0:05". null
// when nothing is waiting to arrive: the run is over, new orders are blocked (Giant order), the
// board is full, or the next order comes on the next step (an empty board, or its time is up).
function nextArrivalText(state: GameState): string | null {
    if (state.status === "ended" || ordersBlocked(state)) return null
    const regular = state.orders.filter((o) => !o.rush).length
    if (regular === 0 || regular >= orderRules(state).maxOpenOrders) return null
    const wait = state.nextOrderAt - state.tick
    return wait <= 1 ? null : `Next order in ${formatClock(wait)}`
}

// Text on the Sneak peek card: the order that comes next, with its crops and value.
function nextOrderText(order: Order): string {
    const lines = Object.entries(order.required).map(([cropId, amount]) => `${cropId} x${amount}`)
    const title = order.small ? "Next order  SMALL" : "Next order"
    return `${title}\n${lines.join("\n")}\nvalue ${order.value}`
}

// Rows for the stats table, in display order. Inventory lists every crop, even at 0.
function statRows(state: GameState, crops: CropTable): [string, string][] {
    const survival: [string, string][] =
        state.mode === "survival"
            ? [
                  ["Level", String(runLevel(state) + 1)],
                  ["Lives", heartsText(state.lives, maxLivesFor(state))],
                  ["Coins", String(state.coins)]
              ]
            : []
    const timed: [string, string][] =
        state.mode === "timed"
            ? [
                  ["Combo", comboText(state)],
                  ["Coins", String(state.coins)]
              ]
            : []
    return [
        ["Mode", modeName(state.mode)],
        [state.mode === "timed" ? "Time left" : "Time", timerText(state)],
        ["Score", String(state.score)],
        ...timed,
        ...survival,
        ["Filled", String(state.ordersCompleted)],
        ["Failed", String(state.ordersFailed)],
        ...Object.keys(crops)
            .sort()
            .map((id): [string, string] => [id, String(state.inventory[id] ?? 0)])
    ]
}

// Combo row: the multiplier the next filled order gets, then the time left to keep the streak.
// "x1" with no streak.
function comboText(state: GameState): string {
    const mult = `x${comboPctFor(state) / 100}`
    if (state.combo === 0) return mult
    return `${mult} ${formatClock(state.comboEndsAt - state.tick)}`
}

// The sections the Inventory page's toggle switches between.
const INVENTORY_SECTIONS = ["Crops", "Power-ups"] as const

// Under the feedback box for a player who is signed out: the server only takes it from a player.
const FEEDBACK_GUEST_TEXT = "Sending this signs you in as a guest."

function feedbackResultText(result: FeedbackResult | "empty"): string {
    switch (result) {
        case "ok":
            return "Thank you! We read every message."
        case "empty":
            return "Write something first"
        case "limited":
            return "That's a lot of feedback for one day. Try again tomorrow."
        case "offline":
            return "Couldn't send it. Your text is still here, so try again."
    }
}

export { FEEDBACK_GUEST_TEXT, feedbackResultText }

const TURN_PHONE_TEXT = "Turn your phone upright to play"

export { TURN_PHONE_TEXT }

// The crop pop-up's stat table: each stat in a Buffed run (with the crop's level bonus) and in
// a Classic run (base values). Grow time is cut the way the sim cuts it (scalePct).
type CropRunStat = { label: string; classic: string; standard: string }

function cropRunStats(crop: Crop, level: number): CropRunStat[] {
    const { growthPct, extraCrops } = levelBonus(level)
    const fertilizer = `${crop.fertilizerCost} → 1`
    return [
        {
            label: "Grows in",
            classic: formatClock(scalePct(crop.growTicks, growthPct)),
            standard: formatClock(crop.growTicks)
        },
        { label: "Yield", classic: String(crop.yield + extraCrops), standard: String(crop.yield) },
        { label: "Value each", classic: String(crop.value), standard: String(crop.value) },
        { label: "Fertilizer", classic: fertilizer, standard: fertilizer }
    ]
}

// The question before equipping a skin: "Equip Ruby carrot?".
function equipSkinText(skinName: string, crop: Crop): string {
    return `Equip ${skinName} ${crop.id}?`
}

// The Power-ups tab when the player owns none.
const NO_POWER_UPS_TEXT =
    "No power-ups yet.\nThey drop from harvests during a run,\nor find them in the Store."

// A crop's id as a title: "carrot" -> "Carrot".
function cropName(crop: Crop): string {
    return crop.id.charAt(0).toUpperCase() + crop.id.slice(1)
}

// An Inventory crop card's level line.
function cropLevelText(progress: CropProgress): string {
    return `Level ${progress.level}`
}

// XP toward the next level, or that the crop is maxed.
function cropXpText(progress: CropProgress): string {
    const need = xpToNext(progress.level)
    return need === null ? "Max level" : `${progress.xp} / ${need} XP`
}

// What a crop's level does in a Buffed run.
function levelBonusText(level: number): string {
    const { growthPct, extraCrops } = levelBonus(level)
    if (growthPct === 100 && extraCrops === 0) return "No level bonus yet"
    const parts = [`Grows ${100 - growthPct}% faster`]
    if (extraCrops > 0) parts.push(`+${extraCrops} per harvest`)
    return parts.join(" · ")
}

// The level-up button on an Inventory crop card: its meta currency price, or Max level.
function levelUpText(progress: CropProgress): string {
    const cost = levelUpCost(progress)
    return cost === null ? "Max level" : `Level up · ${cost}`
}

const LEVEL_UP_SHORT_TEXT = "Not enough meta currency"

// An end-of-run XP line: "Carrot +54 XP", with the new level when it went up.
function xpGainText(gain: CropGain, crops: CropTable): string {
    const name = crops[gain.cropId] === undefined ? gain.cropId : cropName(crops[gain.cropId])
    const up = gain.after.level > gain.before.level ? ` · Level ${gain.after.level}!` : ""
    return `${name} +${gain.xp} XP${up}`
}

// The stat pills on an Inventory crop card: grow time, crops per harvest, order value each.
function cropStatsText(crop: Crop): string[] {
    return [
        `Grows in ${formatClock(crop.growTicks)}`,
        `Yield ${crop.yield}`,
        `Value ${crop.value} each`,
        `Fertilizer: ${crop.fertilizerCost} → 1`
    ]
}

export {
    formatClock,
    timerText,
    comboText,
    orderTitle,
    orderCropRows,
    orderFooterText,
    nextOrderText,
    nextArrivalText,
    statRows,
    cropName,
    cropStatsText,
    INVENTORY_SECTIONS
}
export { isFogged }

// Share of an order's own time limit still left, from 1 (just opened) to 0 (last tick).
function orderTimeFraction(order: Order, now: number): number {
    return Math.min(1, timeLeft(order, now) / order.timeLimit)
}

// True in the last quarter of an order's time, when its countdown bar turns red.
function isOrderUrgent(order: Order, now: number): boolean {
    return orderTimeFraction(order, now) <= 0.25
}

const MAX_SEED = 2 ** 32 - 1

// Seed typed on the landing page. Blank means "pick one at random" (undefined);
// anything other than a whole number from 0 to MAX_SEED is rejected (null).
function parseSeed(text: string): number | undefined | null {
    const trimmed = text.trim()
    if (trimmed === "") return undefined
    if (!/^\d+$/.test(trimmed)) return null
    const seed = Number(trimmed)
    return seed <= MAX_SEED ? seed : null
}

// Line shown in the debug overlay.
function debugText(state: GameState, seed: number, paused: boolean, debugged = false): string {
    const pause = (paused ? "  PAUSED" : "") + (debugged ? "  DEBUGGED" : "")
    return `tick ${state.tick}  seed ${seed}  ${state.mode}${pause}\nR restart  L log  P pause`
}

export { orderTimeFraction, isOrderUrgent, parseSeed, debugText, MAX_SEED }
export { heartsText, gameOverText, gameOverTitle }
export { tierName, upgradeDescription, upgradeCardText, upgradeStatLines, STAT_LABELS }
export { targetTitle, targetText }
export { PLAYABLE_MODES, modeName, modeButtonText, modeBestText, bestScoreText, soundButtonText }
export { hubBestText, runKindNote, powerUpSlotsNote, CLASSIC_RULES_TEXT }
export { cropLevelText, cropXpText, levelBonusText, levelUpText, LEVEL_UP_SHORT_TEXT, xpGainText }
export { cropRunStats, equipSkinText, NO_POWER_UPS_TEXT }
export type { CropRunStat }
export { WIDE_HUB_TABS, LEADERBOARDS_TEXT, HOW_TO_TEXT }
export { modeDescription, LOCKED_HUB_ROWS, HUB_TABS, COMING_SOON_TEXT, SEED_PLACEHOLDER }
export { TICKER_IDLE_TEXT, modeRulesText, LEADERBOARD_SOON_TEXT }
export { CROPS_TO_BRING, CROPS_FULL_TEXT, cropsNeeded, defaultCropPicks, toggleCropPick }
export { cropPickText, powerUpsLeft, powerUpOwnedText, skinRow }
export { GROWTH_RING_FRAMES, growthRingFrame }
export { RESET_SAVE_TEXT, RESET_CONFIRM_TEXT, RESET_DONE_TEXT, TAP_TO_PLAY_TEXT, LOAD_FAILED_TEXT }
export { CONNECTING_TEXT, GOOGLE_FAILED_TEXT }

// The Run history tab's mode filter, in order.
const HISTORY_FILTERS = ["All", "Survival", "Timed"] as const
type HistoryFilter = (typeof HISTORY_FILTERS)[number]

// The runs a filter shows, in the order given (the server sends them newest first).
function filterRuns(runs: PlayedRun[], filter: HistoryFilter): PlayedRun[] {
    return filter === "All" ? runs : runs.filter((r) => r.mode === filter.toLowerCase())
}

// A run history row's detail line: "4:12 · 31 orders", with "Classic" in front for one.
function runDetailText(run: PlayedRun): string {
    const orders = `${run.filled} ${run.filled === 1 ? "order" : "orders"}`
    return `${run.standard ? "Classic · " : ""}${formatClock(run.ticks)} · ${orders}`
}

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")

// When a run was played, by the player's own calendar days: "Today", "Yesterday",
// "3 days ago" up to 6, then "Dec 9", with the year when it isn't this one.
function runWhenText(playedAt: string, now: Date): string {
    const at = new Date(playedAt)
    const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000
    const ago = day(now) - day(at)
    if (ago <= 0) return "Today"
    if (ago === 1) return "Yesterday"
    if (ago < 7) return `${ago} days ago`
    const date = `${MONTHS[at.getMonth()]} ${at.getDate()}`
    return at.getFullYear() === now.getFullYear() ? date : `${date}, ${at.getFullYear()}`
}

// Shown in place of the rows when a filter has no runs.
function noRunsText(filter: HistoryFilter): string {
    const kind = filter === "All" ? "" : `${filter} `
    return `No ${kind}runs yet.\nFinish one and it shows up here.`
}

const LOADING_RUNS_TEXT = "Loading your runs..."
const NO_SERVER_HISTORY_TEXT = "Run history needs an online connection"

export { HISTORY_FILTERS, filterRuns, runDetailText, runWhenText, noRunsText }
export { LOADING_RUNS_TEXT, NO_SERVER_HISTORY_TEXT }

// The tutorial: a tour of the hub pages. Each step sits on one page and lights up one spot of
// it (null: the whole page is dimmed). See views/TutorialView.ts.
type TutorialPage = "hub" | "inventory" | "store" | "profile"
type TutorialStep = { page: TutorialPage; spot: string | null; title: string; body: string }

const TUTORIAL_STEPS: TutorialStep[] = [
    {
        page: "hub",
        spot: null,
        title: "Welcome to Plot Rush!",
        body: "Grow crops, fill orders and beat your best score. Take a quick look around the farm first?"
    },
    {
        page: "hub",
        spot: "modes",
        title: "Pick a mode",
        body: `Survival lasts as long as your lives do. Timed is a race for points in ${formatClock(MODES.timed.runTicks)}. Pick one, choose your crops and start.`
    },
    {
        page: "hub",
        spot: "trophy",
        title: "Leaderboards",
        body: "Tap the trophy to see the best farmers. Sign up and pick a username to be ranked."
    },
    {
        page: "inventory",
        spot: "crop",
        title: "Inventory: your crops",
        body: "Crops earn XP when you deliver them in a run. Tap a crop's picture to see its stats and level it up."
    },
    {
        page: "inventory",
        spot: "tabs",
        title: "Inventory: power-ups",
        body: `The Power-ups tab shows what you own. Bring up to ${MAX_START_POWER_UPS} into a Buffed run.`
    },
    {
        page: "store",
        spot: "tabs",
        title: "Store",
        body: "Browse skins, crops, power-ups and coins here. Nothing is on sale yet, so just look around."
    },
    {
        page: "profile",
        spot: "tabs",
        title: "Profile: your record",
        body: "See your stats, every recent run and the almanac. Tap the card at the top for your account."
    },
    {
        page: "hub",
        spot: "help",
        title: "Ready to farm!",
        body: "The ? button explains how a run works, and can show you around again."
    }
]

// The labels of a tutorial step's two buttons, left and right.
function tutorialButtons(index: number): [string, string] {
    if (index === 0) return ["Skip", "Show me"]
    if (index === TUTORIAL_STEPS.length - 1) return ["How to play", "Done"]
    return ["Back", "Next"]
}

const SHOW_AROUND_TEXT = "Show me around"

export { TUTORIAL_STEPS, tutorialButtons, SHOW_AROUND_TEXT }
export type { TutorialPage, TutorialStep, HistoryFilter }

type HowToPanel = { title: string; body: string }

// The How to play screen's panels, in order.
const HOW_TO_PANELS: HowToPanel[] = [
    {
        title: "Orders",
        body: [
            "Pick a crop in the crop bar, then tap an empty plot to plant it. Tap a ready plot to harvest it.",
            "Order cards list the crops a customer wants. When you hold enough, the card is outlined: tap it to fill the order for points and coins.",
            "Each order has a timer. In Survival a missed order costs a life; in Timed it breaks your combo."
        ].join("\n\n")
    },
    {
        title: "Storage",
        body: [
            "Harvested crops go into storage, and storage has a limit. Crops past the limit are lost, so don't harvest more than you can use.",
            "The storage bar along the bottom shows how full it is. In the shop's Storage section, sell crops you don't need for coins, or turn them into fertilizer once you have the upgrade. Then tap Fertilize to speed up a plot."
        ].join("\n\n")
    },
    {
        title: "Upgrades and the shop",
        body: [
            "Every few filled orders you pick one of three upgrades. Rarer tiers are stronger; you can reroll the offer for coins.",
            "Spend coins in the shop on more upgrades, power-ups and lives. You can sell an upgrade back for part of its price.",
            "Power-ups wait in their slots until you tap them."
        ].join("\n\n")
    },
    {
        title: "Events",
        body: [
            "Now and then an event hits the farm. A banner warns you before it starts, and the news ticker gives you an early hint.",
            "Good events speed growth or bring generous customers. Bad ones bring crows, frost, raccoons and price crashes: tap crows and raccoons away.",
            "Upgrades can soften or block the bad ones."
        ].join("\n\n")
    }
]

// Page count under a How to play panel, counted from 1.
function howToPageText(index: number): string {
    return `${index + 1} / ${HOW_TO_PANELS.length}`
}

export { HOW_TO_PANELS, howToPageText }
export type { HowToPanel }

// Text on a power-up slot button: the name, then what it does with {seconds} filled in from
// durationFor, so Long-lasting shows the longer time.
function powerUpButtonText(def: PowerUpDef, upgrades: readonly OwnedUpgrade[]): string {
    const ticks = durationFor(def, upgrades)
    const seconds = ticks === null ? "" : String(Math.ceil(ticks / TICKS_PER_SECOND))
    return `${def.name}\n${def.text.replace(/\{seconds\}/g, seconds)}`
}

// What an event does, for its almanac page.
function eventDescription(def: EventDef): string {
    const seconds = (def.durationTicks ?? 0) / TICKS_PER_SECOND
    const plots = (n: number) => (n === 1 ? "1 plot" : `up to ${n} plots`)
    const { effect } = def
    switch (effect.kind) {
        case "cutGrowth":
            return `Growing crops are ${effect.ticks / TICKS_PER_SECOND} s closer to ready`
        case "growthRate":
            return effect.pct === 0
                ? `Crops stop growing for ${seconds} s`
                : `Crops grow at ${effect.pct}% speed for ${seconds} s`
        case "orderRate":
            return `Order timers run at ${effect.pct}% speed for ${seconds} s`
        case "tipOrder":
            return `One open order pays ${effect.coins} more coins`
        case "harvestBonus":
            return `Every harvest gives ${effect.crops} more for ${seconds} s`
        case "harvestAll":
            return "Every ready crop is harvested for you"
        case "luckyClover":
            return `The next harvest on ${plots(effect.plots)} is doubled`
        case "scarecrow":
            return `Crows and birds stay away for ${effect.seconds} s`
        case "blockHarvest":
            return `Crows sit on ${plots(effect.plots)} for ${seconds} s. Tap them to scare them off`
        case "stealCrop":
            return "Moles take the crop on one plot"
        case "seedPlots":
            return `Birds plant random crops on ${plots(effect.plots)} left empty`
        case "addOrder":
            return `An extra order comes in with ${effect.timePct}% of the usual time`
        case "rotStorage":
            return `Storage loses ${effect.pct}% of each crop`
        case "fog":
            return `Growth and order timers are hidden for ${seconds} s`
        case "drought":
            return `Crops stop growing for ${seconds} s. Tap a plot to water it for ${effect.waterSeconds} s`
        case "sellRate":
            return `Crops sell for ${effect.pct}% of their price for ${seconds} s`
        case "mixOrder":
            return "One open order now asks for a second crop too"
        case "raccoon":
            return `Shoo it within ${seconds} s, or it takes ${effect.pct}% of your storage`
        case "fakeStock":
            return `The shop sells fake upgrades that stop working after ${effect.orders} orders`
        default:
            return ""
    }
}

const UNSEEN_NAME = "???"
const UNSEEN_TEXT = "Not seen yet. Keep playing to find it"

// An almanac page: the entry's name, what it is, and what it does. An upgrade with tiers shows
// its Common numbers.
function almanacPage(entry: AlmanacEntry): { name: string; kind: string; text: string } {
    const { id, name } = entry
    switch (entry.kind) {
        case "powerup": {
            const def = POWER_UPS.powerUps[id]
            const text = powerUpButtonText(def, []).slice(def.name.length + 1)
            const kind = def.durationTicks === null ? "Instant" : "Lasting"
            return { name, kind: `${kind} power-up`, text }
        }
        case "event": {
            const def = EVENTS.events[id]
            const kind = def.kind === "good" ? "Good event" : "Bad event"
            return { name, kind, text: eventDescription(def) }
        }
        case "upgrade": {
            const def = UPGRADES.upgrades[id]
            const kind =
                def.tier === null
                    ? "Upgrade · Common to Legendary"
                    : `${tierName(def.tier)} upgrade`
            return { name, kind, text: upgradeDescription(def, def.tier ?? "common") }
        }
    }
}

export { eventDescription, almanacPage, UNSEEN_NAME, UNSEEN_TEXT }

// Lasting effects still to run a tick: an effect on its endsAt tick has done its last one.
function runningEffects(state: GameState): ActiveEffect[] {
    return state.activeEffects.filter((a) => a.endsAt > state.tick)
}

// The running effects started by power-ups. Event effects show on the event banner instead.
function shownEffects(state: GameState): ActiveEffect[] {
    return runningEffects(state).filter((a) => a.source in POWER_UPS.powerUps)
}

// "Order freeze 7s": the effect's source name and whole seconds left, rounding up.
function activeEffectText(effect: ActiveEffect, now: number): string {
    const def = POWER_UPS.powerUps[effect.source]
    const name = def === undefined ? effect.source : def.name
    return `${name} ${Math.ceil((effect.endsAt - now) / TICKS_PER_SECOND)}s`
}

// True while an effect stops order timers, so their countdown bars can be drawn frozen.
function ordersFrozen(state: GameState): boolean {
    return runningEffects(state).some((a) => a.effect.kind === "orderRate" && a.effect.pct === 0)
}

// Seconds from `now` until `tick`, rounded up.
function secondsUntil(tick: number, now: number): number {
    return Math.ceil((tick - now) / TICKS_PER_SECOND)
}

// Text on the event banner: "Frost in 4s" or "Moles → Plot 2 in 4s" during the warning,
// "Frost 6s" while a lasting event runs. null when there is nothing to show, including during
// the event's news (newsText shows then instead).
function eventBannerText(state: GameState): string | null {
    const event = state.event
    if (event === null || state.tick < event.warnAt) return null
    const { name } = EVENTS.events[event.id]
    if (state.tick < event.startsAt) {
        const where = event.plot === null ? "" : ` → ${targetText(event.plot)}`
        return `${name}${where} in ${secondsUntil(event.startsAt, state.tick)}s`
    }
    if (state.tick < event.endsAt) return `${name} ${secondsUntil(event.endsAt, state.tick)}s`
    return null
}

// Text on the rush wave banner (Timed): "Rush wave in 3s" during a wave's warning, then
// "Rush wave! 2 left" while any of its orders are open. null otherwise, and once the run ends.
function rushBannerText(state: GameState): string | null {
    if (state.mode !== "timed" || state.status === "ended") return null
    const upcoming = upcomingRushWave(state.tick)
    if (upcoming !== null) return `Rush wave in ${secondsUntil(upcoming.startsAt, state.tick)}s`
    const left = state.orders.filter((o) => o.rush).length
    return left > 0 ? `Rush wave! ${left} left` : null
}

// The news ticker: "NEWS  Cold snap on the way" from an event's announcement until its warning
// starts. null for events without news, and outside that stretch.
function newsText(state: GameState): string | null {
    const event = state.event
    if (event === null || state.tick >= event.warnAt) return null
    const news = EVENTS.events[event.id].news
    return news === null ? null : `NEWS  ${news.headline}`
}

// "Scarecrow 45s" while Scarecrow keeps Crows and Birds away, else null.
function scarecrowText(state: GameState): string | null {
    if (state.tick >= state.scarecrowUntil) return null
    return `Scarecrow ${secondsUntil(state.scarecrowUntil, state.tick)}s`
}

// Everything lasting the player has going, a line each: power-ups' effects and Scarecrow.
function runningLines(state: GameState): string[] {
    const lines = shownEffects(state).map((a) => activeEffectText(a, state.tick))
    const scarecrow = scarecrowText(state)
    return scarecrow === null ? lines : [...lines, scarecrow]
}

// The events the player has been told about this run, newest first (landscape's Farm news).
type NewsEntry = { id: string; announcedAt: number; startsAt: number }

// Adds the current event to the log once its warning names it. The news before that only hints
// at it, so it isn't logged yet.
function farmNews(log: NewsEntry[], state: GameState): NewsEntry[] {
    const { event } = state
    if (event === null || eventBannerText(state) === null) return log
    if (log.some((e) => e.announcedAt === event.announcedAt)) return log
    const { id, announcedAt, startsAt } = event
    return [{ id, announcedAt, startsAt }, ...log]
}

// One line of the log: the banner's text while the event is on, then its name and when it came.
function newsEntryText(entry: NewsEntry, state: GameState): { line: string; live: boolean } {
    const banner = eventBannerText(state)
    if (banner !== null && state.event?.announcedAt === entry.announcedAt) {
        return { line: banner, live: true }
    }
    const { name } = EVENTS.events[entry.id]
    return { line: `${name} · at ${formatClock(entry.startsAt)}`, live: false }
}

export { runningLines, farmNews, newsEntryText }
export type { NewsEntry }

// True when the banner's event is a good one, for its colour.
function eventIsGood(state: GameState): boolean {
    return state.event !== null && EVENTS.events[state.event.id].kind === "good"
}

type PlotOverlay =
    | "target"
    | "blocked"
    | "frozen"
    | "fast"
    | "worms"
    | "shield"
    | "fertilized"
    | "clover"
    | "dry"
    | "wet"
    | "seeds"

// Markers drawn on each plot: the plot a plot event will hit, harvest blocked, growth stopped or
// slowed, growth sped up, extra crops from Worms, Greenhouse protection, a fertilized crop, a
// Lucky clover mark, a crop Drought holds (dry) or a tap watered (wet), and Birds' seeds.
function plotOverlays(state: GameState): PlotOverlay[][] {
    const { event, tick } = state
    const shielded = shieldedPlots(state)
    const working = state.activeEffects.filter((a) => a.startedAt <= tick && tick < a.endsAt)
    return state.plots.map((_, i) => {
        const marks: PlotOverlay[] = []
        if (event !== null && event.plot === i && tick < event.startsAt) marks.push("target")
        const here = working.filter((a) => appliesTo(a, i))
        if (here.some((a) => a.effect.kind === "blockHarvest")) marks.push("blocked")
        if (here.some((a) => a.effect.kind === "growthRate" && a.effect.pct < 100)) {
            marks.push("frozen")
        }
        if (here.some((a) => a.effect.kind === "growthRate" && a.effect.pct > 100)) {
            marks.push("fast")
        }
        if (here.some((a) => a.effect.kind === "harvestBonus")) marks.push("worms")
        if (shielded.includes(i)) marks.push("shield")
        const plot = state.plots[i]
        if (plot.state === "growing" && plot.fertilized === true) marks.push("fertilized")
        if (state.cloverPlots.includes(i)) marks.push("clover")
        if (plot.state === "growing" && here.some((a) => a.effect.kind === "drought")) {
            const wet = state.activeEffects.some(
                (a) => a.effect.kind === "water" && a.endsAt > tick && appliesTo(a, i)
            )
            marks.push(wet ? "wet" : "dry")
        }
        if (plot.state === "growing" && plot.seeded === true) marks.push("seeds")
        return marks
    })
}

export { powerUpButtonText, shownEffects, activeEffectText, ordersFrozen }
// The raccoon button over the storage bar: "Raccoon in the barn!" and the whole seconds until it
// leaves (rounding up) while one is in the barn, else null.
function raccoonText(state: GameState): string | null {
    const raccoon = raccoonAt(state.activeEffects, state.tick)
    if (raccoon === null) return null
    return `Raccoon in the barn!\nTap to shoo  ${secondsUntil(raccoon.endsAt, state.tick)}s`
}

export { eventBannerText, eventIsGood, rushBannerText, plotOverlays, newsText, scarecrowText }
export { raccoonText }
export type { PlotOverlay }

// The storage bar's label: crops held out of the cap, e.g. "Storage 12 / 25".
function storageText(state: GameState): string {
    return `Storage ${storageUsed(state)} / ${storageCap(state)}`
}

// How full storage is, from 0 to 1, for the storage bar.
function storageFill(state: GameState): number {
    const cap = storageCap(state)
    return cap === Infinity ? 0 : Math.min(1, storageUsed(state) / cap)
}

// True when storage is full and harvests are refused; the bar turns red.
function isStorageFull(state: GameState): boolean {
    return storageUsed(state) >= storageCap(state)
}

// Label on the Sell button: how many, and the coins they pay (with Premium produce).
function sellButtonText(state: GameState, crop: Crop, amount: number): string {
    return `Sell ${amount}\n+${sellValueFor(state, crop, amount)} coins`
}

// Label on a crop row's Sell all button on the shop page: everything held and what it pays.
function sellAllText(state: GameState, crop: Crop, held: number): string {
    return `Sell all\n+${sellValueFor(state, crop, held)} coins`
}

// Label on a crop row's Compost button on the shop page: how many of the crop make one
// fertilizer, or that the Compost upgrade is needed first.
function compostText(crop: Crop, allowed = true): string {
    return allowed ? `Compost\n${crop.fertilizerCost} → 1` : "Compost\nneeds upgrade"
}

// Label on the Fertilize button: how many are held.
function fertilizeText(state: GameState): string {
    return `Fertilize\n${state.fertilizer} held`
}

// Label on the upgrade pick screen's reroll button: the next reroll's price.
function rerollText(state: GameState): string {
    return `Reroll\n${rerollPriceFor(state)} coins`
}

export { storageText, storageFill, isStorageFull, sellButtonText }
export { fertilizeText, rerollText, sellAllText, compostText }

// Label on the Miracle grow button: ready, or the time left on its recharge.
function miracleGrowText(state: GameState): string {
    const left = state.miracleReadyAt - state.tick
    return left > 0 ? `Miracle grow\n${formatClock(left)}` : "Miracle grow\nready"
}

export { miracleGrowText }

// ---------------------------------------------------------------------------------------------
// Shop (see specs/ui.md)

// Text on a shop stock card, its first line the name the ribbon shows: an upgrade like a pick
// card (Promotion has no copy count or stat line), a power-up's button text, or a life with the
// hearts after buying (or Lives full).
function shopItemText(state: GameState, slot: number): string {
    const item = stockItem(state, slot)
    if (item === null) return ""
    switch (item.kind) {
        case "upgrade": {
            const def = UPGRADES.upgrades[item.id]
            if (def.kind === "instant") {
                return `${def.name}\n${upgradeDescription(def, item.tier)}`
            }
            const text = upgradeCardText(def, item.tier, state.upgrades)
            // Keen eye reveals the Fake merchant's cards; without it they look real.
            const revealed =
                item.fakeOrders !== undefined && modifiersFor(state.upgrades).fakeReveal > 0
            return revealed ? `${text}\nFAKE` : text
        }
        case "powerUp":
            return `${powerUpButtonText(POWER_UPS.powerUps[item.id], state.upgrades)}\nPower-up`
        case "life": {
            const max = maxLivesFor(state)
            if (state.lives >= max) return "Life\nLives full"
            return `Life\n${heartsText(state.lives + 1, max)}`
        }
    }
}

// Label on a stock card's buy button: the price now, SOLD, or Maxed for an upgrade that can't
// be bought any more.
function shopPriceText(state: GameState, slot: number, crops: CropTable): string {
    const item = stockItem(state, slot)
    if (item === null) return ""
    if (item.sold) return "SOLD"
    if (isMaxed(state, slot, crops)) return "Maxed"
    return `Buy ${itemPrice(state, slot)}`
}

// One owned copy in the shop's list: name, tier, and its plot or crop when targeted. A fake copy
// (Fake merchant) adds FAKE.
function ownedUpgradeText(copy: OwnedUpgrade): string {
    const name = `${UPGRADES.upgrades[copy.id].name} (${tierName(copy.tier)})`
    if (copy.fakeOrdersLeft !== undefined) return `${name} FAKE`
    return copy.target === null ? name : `${name} · ${targetText(copy.target)}`
}

// Owned copies with alike ones (same name, tier and target) counted together, in pick order.
function stackUpgrades(upgrades: OwnedUpgrade[]): { copy: OwnedUpgrade; count: number }[] {
    const stacks = new Map<string, { copy: OwnedUpgrade; count: number }>()
    for (const copy of upgrades) {
        const key = ownedUpgradeText(copy)
        const stack = stacks.get(key)
        if (stack === undefined) stacks.set(key, { copy, count: 1 })
        else stack.count++
    }
    return [...stacks.values()]
}

export { stackUpgrades }

// Label on an owned copy's sell button: the refund, or why it can't be sold.
function sellRefundText(state: GameState, index: number): string {
    switch (sellBlock(state, index)) {
        case null:
            return `Sell +${sellRefund(state.upgrades[index])}`
        case "required": {
            const id = state.upgrades[index].id
            const needer = state.upgrades.find((u) => UPGRADES.upgrades[u.id].requires.includes(id))
            return `Needed by ${UPGRADES.upgrades[needer!.id].name}`
        }
        case "storage":
            return "Barn too full"
        case "fake": {
            const left = state.upgrades[index].fakeOrdersLeft!
            return `Fake: ${left} ${left === 1 ? "order" : "orders"} left`
        }
        default:
            return "Can't sell"
    }
}

// Label on the shop's Restock button: free with the banked count, or the price.
function restockText(state: GameState): string {
    const banked = state.shop.freeRestocks
    if (banked > 0) return `Restock\nfree (${banked} left)`
    return `Restock\n${restockPrice(state)} coins`
}

// Progress to the next free restock: the filled orders still needed, or full.
function freeRestockText(state: GameState): string {
    const left = ordersToFreeRestock(state)
    if (left === null) return "Free restocks full"
    return `Next free restock in ${left} ${left === 1 ? "order" : "orders"}`
}

// The play screen's Shop button: Shop, with the banked free restocks when there are any.
function shopButtonText(state: GameState): string {
    const banked = state.shop.freeRestocks
    return banked > 0 ? `Shop\n${banked} free` : "Shop"
}

// A Promotion target button: the copy and its tier now and after.
function promotionTargetText(copy: OwnedUpgrade): string {
    const next = TIERS[Math.min(TIERS.indexOf(copy.tier) + 1, TIERS.length - 1)]
    return `${UPGRADES.upgrades[copy.id].name}\n${tierName(copy.tier)} → ${tierName(next)}`
}

export { shopItemText, shopPriceText, ownedUpgradeText, sellRefundText }
export { restockText, freeRestockText, shopButtonText, promotionTargetText }

// A crop's skin slots in its Inventory row, when `fit` slots fit: every skin when they all
// fit, else fit - 1 of them and a last slot for the `more` left out (opens them all).
function skinRow(count: number, fit: number): { shown: number; more: number } {
    if (count <= fit) return { shown: count, more: 0 }
    const shown = Math.max(0, fit - 1)
    return { shown, more: count - shown }
}

// Frames of the growth ring on a growing plot (fx-progress-ring-1 … 8), each 1/8 fuller.
const GROWTH_RING_FRAMES = 8

// The growth ring frame for growth `p` (0 … 1): the eighths begun, from 1 at the start to 8 once
// past seven eighths.
function growthRingFrame(p: number): number {
    return Math.min(GROWTH_RING_FRAMES, Math.max(1, Math.ceil(p * GROWTH_RING_FRAMES)))
}

// ---------------------------------------------------------------------------------------------
// Online: accounts, checked runs and leaderboards

const STARTING_RUN_TEXT = "Getting the farm ready..."
// On the loading screen before a run, in turn.
const RUN_TIPS = [
    "Harvest crops to fill orders.",
    "Crops past your storage limit are lost.",
    "Sell crops you don't need in the shop.",
    "Tap crows and raccoons to chase them off.",
    "Rarer upgrades are stronger. Coins reroll the offer."
]
const OFFLINE_TEXT = "Can't reach the server"
const CHECKING_RUN_TEXT = "Checking your run..."
const OFFLINE_RUN_TEXT = "Played offline: no XP or ranking"
const CUSTOM_SEED_TEXT = "Custom seed: no XP or ranking"
const CUSTOM_SEED_NOTE = "Runs on a seed you type earn no XP and aren't ranked"

const BOARD_NAMES: Record<RankBoard, string> = { standard: "Classic", boosted: "Buffed" }

// The last summary line once the server answered (null: the run waits on the device).
function runOutcomeText(outcome: RunOutcome | null, profile: OnlineProfile | null): string {
    if (outcome === null) return "Saved. Will be checked when online"
    if (outcome.status === "rejected") {
        return outcome.reason === "outdated"
            ? "Not ranked: the game was updated"
            : "Not ranked: the run couldn't be checked"
    }
    if (outcome.board === null) return "Run checked"
    if (profile === null || profile.guest) return "Checked. Add an account to be ranked"
    if (profile.name === null) return "Checked. Pick a name to be ranked"
    return `On the ${BOARD_NAMES[outcome.board]} leaderboard`
}

function nameResultText(result: NameResult): string {
    switch (result) {
        case "ok":
            return "Name saved"
        case "taken":
            return "That name is taken"
        case "blocked":
            return "That name isn't allowed"
        case "invalid":
            return "Use 3 to 16 letters, numbers or spaces"
        case "guest":
            return "Add an account first"
        case "offline":
            return OFFLINE_TEXT
    }
}

export { STARTING_RUN_TEXT, OFFLINE_TEXT, CHECKING_RUN_TEXT, OFFLINE_RUN_TEXT, BOARD_NAMES }
export { CUSTOM_SEED_TEXT, CUSTOM_SEED_NOTE, RUN_TIPS }
const MIN_PASSWORD = 8

// What's wrong with a typed email address or password, or null when both look fine.
function emailProblem(email: string): string | null {
    return /^\S+@\S+\.\S+$/.test(email) ? null : "Type your email address"
}

function passwordProblem(password: string): string | null {
    if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters`
    // The server can't tell longer passwords apart.
    return new TextEncoder().encode(password).length > 72 ? "That password is too long" : null
}

function authResultText(result: AuthResult): string {
    switch (result) {
        case "ok":
            return ""
        case "taken":
            return "That email already has an account. Log in instead"
        case "wrong":
            return "Wrong email or password"
        case "unverified":
            return "Verify your email first"
        case "weak":
            return "Pick a stronger password"
        case "invalid":
            return "That email address can't be used"
        case "limited":
            return "Too many tries. Wait a few minutes"
        case "offline":
            return OFFLINE_TEXT
        case "failed":
            return "Something went wrong. Try again"
    }
}

export { runOutcomeText, nameResultText, emailProblem, passwordProblem, authResultText }
