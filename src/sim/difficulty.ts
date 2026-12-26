// Survival tuning: coins, life prices and the difficulty curve.
// Every number comes from src/data/difficulty.json. See specs/difficulty.md.
import type { GameState, OrderRules } from "./types"
import { modifiersFor, scalePct } from "./upgrades"
import { MODES } from "./modes"
import { ORDER_TICKS, TICKS_PER_SECOND } from "./game_constants"
import rawDifficulty from "../data/difficulty.json"

type LevelRow = {
    orderTimeMultiplier: number
    maxOpenOrders: number
    minAmount: number
    maxAmount: number
    eventGapSeconds: number
    orderIntervalSeconds: number // seconds between one regular order arriving and the next
    mixChancePct: number // % chance a new order asks for two crops
}

// How levels past the last row keep getting harder, one step per level. There is no last level:
// amounts rise forever, so every run ends however strong the farm.
type EndlessRules = {
    orderTimeStep: number // the time multiplier drops by this much a level...
    minOrderTimeMultiplier: number // ...but never below this
    amountEveryLevels: number // minAmount and maxAmount rise by 1 every this many levels
    openOrderEveryLevels: number // maxOpenOrders rises by 1 every this many levels...
    maxOpenOrdersCap: number // ...up to this
    intervalStepSeconds: number // orderIntervalSeconds drops by this much a level...
    minIntervalSeconds: number // ...but never below this
    mixStepPct: number // mixChancePct rises by this much a level...
    maxMixChancePct: number // ...up to this
    eventGapStepSeconds: number // eventGapSeconds drops by this much a level...
    minEventGapSeconds: number // ...but never below this
}

type DifficultyConfig = {
    coinsPerOrder: number
    lifePrice: { base: number; growth: number }
    ordersPerLevel: number
    levels: LevelRow[]
    endless: EndlessRules
}

function isObject(v: unknown): v is Record<string, unknown> {
    return typeof v === "object" && v !== null && !Array.isArray(v)
}

function fail(field: string, rule: string): never {
    throw new Error(`difficulty config: ${field} must be ${rule}`)
}

function wholeAtLeast(
    obj: Record<string, unknown>,
    key: string,
    min: number,
    path: string
): number {
    const v = obj[key]
    if (typeof v !== "number" || !Number.isInteger(v) || v < min) {
        fail(path, `a whole number >= ${min}`)
    }
    return v
}

// Checks a parsed JSON value and returns it typed. Throws naming the bad field.
function validateDifficulty(raw: unknown): DifficultyConfig {
    if (!isObject(raw)) fail("config", "an object")

    const coinsPerOrder = wholeAtLeast(raw, "coinsPerOrder", 0, "coinsPerOrder")
    const ordersPerLevel = wholeAtLeast(raw, "ordersPerLevel", 1, "ordersPerLevel")

    const price = raw.lifePrice
    if (!isObject(price)) fail("lifePrice", "an object")
    const base = wholeAtLeast(price, "base", 1, "lifePrice.base")
    const growth = price.growth
    if (typeof growth !== "number" || !Number.isFinite(growth) || growth < 1) {
        fail("lifePrice.growth", "a number >= 1")
    }

    const rows = raw.levels
    if (!Array.isArray(rows) || rows.length === 0) fail("levels", "a non-empty list")
    const levels = rows.map((row: unknown, i): LevelRow => {
        const at = `levels[${i}]`
        if (!isObject(row)) fail(at, "an object")
        const mult = row.orderTimeMultiplier
        if (typeof mult !== "number" || !Number.isFinite(mult) || mult <= 0) {
            fail(`${at}.orderTimeMultiplier`, "a number > 0")
        }
        if (Math.round(ORDER_TICKS * mult) < 1) {
            fail(`${at}.orderTimeMultiplier`, "large enough to give at least 1 tick")
        }
        const maxOpenOrders = wholeAtLeast(row, "maxOpenOrders", 1, `${at}.maxOpenOrders`)
        const minAmount = wholeAtLeast(row, "minAmount", 1, `${at}.minAmount`)
        const maxAmount = wholeAtLeast(row, "maxAmount", minAmount, `${at}.maxAmount`)
        const eventGapSeconds = wholeAtLeast(row, "eventGapSeconds", 1, `${at}.eventGapSeconds`)
        const orderIntervalSeconds = wholeAtLeast(
            row,
            "orderIntervalSeconds",
            1,
            `${at}.orderIntervalSeconds`
        )
        const mixChancePct = wholeAtLeast(row, "mixChancePct", 0, `${at}.mixChancePct`)
        if (mixChancePct > 100) fail(`${at}.mixChancePct`, "at most 100")
        return {
            orderTimeMultiplier: mult,
            maxOpenOrders,
            minAmount,
            maxAmount,
            eventGapSeconds,
            orderIntervalSeconds,
            mixChancePct
        }
    })

    return {
        coinsPerOrder,
        lifePrice: { base, growth },
        ordersPerLevel,
        levels,
        endless: validateEndless(raw.endless)
    }
}

function validateEndless(raw: unknown): EndlessRules {
    if (!isObject(raw)) fail("endless", "an object")
    const step = raw.orderTimeStep
    if (typeof step !== "number" || !Number.isFinite(step) || step < 0) {
        fail("endless.orderTimeStep", "a number >= 0")
    }
    const minMult = raw.minOrderTimeMultiplier
    if (typeof minMult !== "number" || !Number.isFinite(minMult) || minMult <= 0) {
        fail("endless.minOrderTimeMultiplier", "a number > 0")
    }
    if (Math.round(ORDER_TICKS * minMult) < 1) {
        fail("endless.minOrderTimeMultiplier", "large enough to give at least 1 tick")
    }
    const whole = (key: string, min: number) => wholeAtLeast(raw, key, min, `endless.${key}`)
    const maxMixChancePct = whole("maxMixChancePct", 0)
    if (maxMixChancePct > 100) fail("endless.maxMixChancePct", "at most 100")
    return {
        orderTimeStep: step,
        minOrderTimeMultiplier: minMult,
        amountEveryLevels: whole("amountEveryLevels", 1),
        openOrderEveryLevels: whole("openOrderEveryLevels", 1),
        maxOpenOrdersCap: whole("maxOpenOrdersCap", 1),
        intervalStepSeconds: whole("intervalStepSeconds", 0),
        minIntervalSeconds: whole("minIntervalSeconds", 1),
        mixStepPct: whole("mixStepPct", 0),
        maxMixChancePct,
        eventGapStepSeconds: whole("eventGapStepSeconds", 0),
        minEventGapSeconds: whole("minEventGapSeconds", 1)
    }
}

const DIFFICULTY: DifficultyConfig = validateDifficulty(rawDifficulty)

// Level counted from 0, from the number of filled orders. Endless: no last level.
function levelFor(ordersCompleted: number, config: DifficultyConfig = DIFFICULTY): number {
    return Math.floor(ordersCompleted / config.ordersPerLevel)
}

// Rounds away float noise from the time multiplier steps (0.45 - 3 x 0.02).
function round3(n: number): number {
    return Math.round(n * 1000) / 1000
}

// The row for a level: the config's row, or past the last row the last row moved `n` endless
// steps on (n = level - last). Each value only moves the harder way, and never past its limit;
// a limit already passed by the last row leaves that value as it is.
function rowFor(level: number, config: DifficultyConfig = DIFFICULTY): LevelRow {
    const lastIndex = config.levels.length - 1
    const last = config.levels[lastIndex]
    if (level <= lastIndex) return config.levels[level]
    const n = level - lastIndex
    const e = config.endless
    const down = (from: number, step: number, min: number) =>
        Math.min(from, Math.max(min, from - n * step))
    const up = (from: number, step: number, max: number) =>
        Math.max(from, Math.min(max, from + n * step))
    const amountUp = Math.floor(n / e.amountEveryLevels)
    return {
        orderTimeMultiplier: round3(
            down(last.orderTimeMultiplier, e.orderTimeStep, e.minOrderTimeMultiplier)
        ),
        maxOpenOrders: Math.max(
            last.maxOpenOrders,
            Math.min(
                e.maxOpenOrdersCap,
                last.maxOpenOrders + Math.floor(n / e.openOrderEveryLevels)
            )
        ),
        minAmount: last.minAmount + amountUp,
        maxAmount: last.maxAmount + amountUp,
        eventGapSeconds: down(last.eventGapSeconds, e.eventGapStepSeconds, e.minEventGapSeconds),
        orderIntervalSeconds: down(
            last.orderIntervalSeconds,
            e.intervalStepSeconds,
            e.minIntervalSeconds
        ),
        mixChancePct: up(last.mixChancePct, e.mixStepPct, e.maxMixChancePct)
    }
}

// A Survival run's level: levelFor on the filled orders, slowed by Steady pace (levelPacePct).
function runLevel(state: GameState, config: DifficultyConfig = DIFFICULTY): number {
    const pace = modifiersFor(state.upgrades).levelPacePct
    return levelFor(Math.floor((state.ordersCompleted * 100) / pace), config)
}

// What a level means for new orders. Levels past the last row use rowFor's endless steps.
function orderRulesFor(level: number, config: DifficultyConfig = DIFFICULTY): OrderRules {
    const row = rowFor(level, config)
    return {
        maxOpenOrders: row.maxOpenOrders,
        orderTicks: Math.round(ORDER_TICKS * row.orderTimeMultiplier),
        minAmount: row.minAmount,
        maxAmount: row.maxAmount,
        intervalTicks: row.orderIntervalSeconds * TICKS_PER_SECOND,
        mixChancePct: row.mixChancePct
    }
}

// Ticks between one event ending and the next announcement at a level (endless past the end).
function eventGapTicks(level: number, config: DifficultyConfig = DIFFICULTY): number {
    return rowFor(level, config).eventGapSeconds * TICKS_PER_SECOND
}

// Price of the next life after `livesBought` purchases: round(base x growth^n).
function lifePrice(livesBought: number, config: DifficultyConfig = DIFFICULTY): number {
    const { base, growth } = config.lifePrice
    return Math.round(base * growth ** livesBought)
}

// Price of the run's next life, with the lifePricePct upgrade modifier applied. buyLife and the
// shop's life slot both charge this.
function lifePriceFor(state: GameState): number {
    return scalePct(lifePrice(state.livesBought), modifiersFor(state.upgrades).lifePricePct)
}

// Most lives a Survival run can hold: MODES.survival.maxLives plus Extra heart's extraLives.
function maxLivesFor(state: GameState): number {
    return MODES.survival.maxLives + modifiersFor(state.upgrades).extraLives
}

export {
    validateDifficulty,
    DIFFICULTY,
    levelFor,
    rowFor,
    runLevel,
    orderRulesFor,
    eventGapTicks,
    lifePrice,
    lifePriceFor,
    maxLivesFor
}
export type { DifficultyConfig, LevelRow, EndlessRules }
