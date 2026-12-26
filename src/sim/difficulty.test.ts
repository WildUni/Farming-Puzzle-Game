import { describe, it, expect } from "vitest"
import {
    validateDifficulty,
    DIFFICULTY,
    levelFor,
    rowFor,
    orderRulesFor,
    eventGapTicks,
    lifePrice
} from "./difficulty"
import type { DifficultyConfig } from "./difficulty"
import { MAX_PLOTS, ORDER_TICKS, TICKS_PER_SECOND } from "./game_constants"
import shipped from "../data/difficulty.json"
import shippedCrops from "../data/crops.json"
import { UPGRADES } from "./upgrades"

// A small valid config, so tests don't depend on the tuned numbers.
const config: DifficultyConfig = {
    coinsPerOrder: 4,
    lifePrice: { base: 10, growth: 1.5 },
    ordersPerLevel: 3,
    levels: [
        {
            orderTimeMultiplier: 1.5,
            maxOpenOrders: 1,
            minAmount: 2,
            maxAmount: 4,
            eventGapSeconds: 30,
            orderIntervalSeconds: 20,
            mixChancePct: 0
        },
        {
            orderTimeMultiplier: 1,
            maxOpenOrders: 2,
            minAmount: 3,
            maxAmount: 6,
            eventGapSeconds: 20,
            orderIntervalSeconds: 10,
            mixChancePct: 25
        },
        {
            orderTimeMultiplier: 0.5,
            maxOpenOrders: 3,
            minAmount: 5,
            maxAmount: 9,
            eventGapSeconds: 10,
            orderIntervalSeconds: 5,
            mixChancePct: 50
        }
    ],
    endless: {
        orderTimeStep: 0.1,
        minOrderTimeMultiplier: 0.2,
        amountEveryLevels: 2,
        openOrderEveryLevels: 3,
        maxOpenOrdersCap: 4,
        intervalStepSeconds: 1,
        minIntervalSeconds: 3,
        mixStepPct: 10,
        maxMixChancePct: 70,
        eventGapStepSeconds: 2,
        minEventGapSeconds: 6
    }
}

// Deep copy of `config` with one change made by `edit`.
function broken(edit: (c: Record<string, unknown> & DifficultyConfig) => void): unknown {
    const copy = structuredClone(config) as Record<string, unknown> & DifficultyConfig
    edit(copy)
    return copy
}

describe("validateDifficulty", () => {
    it("accepts the shipped difficulty.json", () => {
        expect(() => validateDifficulty(shipped)).not.toThrow()
        expect(DIFFICULTY).toEqual(shipped)
    })

    it("accepts a valid config and returns it", () => {
        expect(validateDifficulty(config)).toEqual(config)
    })

    it.each<[string, unknown]>([
        ["not an object", null],
        ["coinsPerOrder negative", broken((c) => (c.coinsPerOrder = -1))],
        ["coinsPerOrder text", broken((c) => (c.coinsPerOrder = "4" as unknown as number))],
        ["lifePrice missing", broken((c) => delete (c as Partial<DifficultyConfig>).lifePrice)],
        ["lifePrice.base 0", broken((c) => (c.lifePrice.base = 0))],
        ["lifePrice.base fractional", broken((c) => (c.lifePrice.base = 2.5))],
        ["lifePrice.growth below 1", broken((c) => (c.lifePrice.growth = 0.9))],
        ["ordersPerLevel 0", broken((c) => (c.ordersPerLevel = 0))],
        ["levels empty", broken((c) => (c.levels = []))],
        ["levels not a list", broken((c) => (c.levels = {} as unknown as []))],
        ["multiplier 0", broken((c) => (c.levels[1].orderTimeMultiplier = 0))],
        ["multiplier rounds to 0 ticks", broken((c) => (c.levels[1].orderTimeMultiplier = 0.0001))],
        ["maxOpenOrders 0", broken((c) => (c.levels[0].maxOpenOrders = 0))],
        ["minAmount 0", broken((c) => (c.levels[0].minAmount = 0))],
        ["maxAmount below minAmount", broken((c) => (c.levels[2].maxAmount = 4))],
        ["maxAmount fractional", broken((c) => (c.levels[2].maxAmount = 9.5))],
        ["eventGapSeconds 0", broken((c) => (c.levels[0].eventGapSeconds = 0))],
        ["orderIntervalSeconds 0", broken((c) => (c.levels[1].orderIntervalSeconds = 0))],
        [
            "orderIntervalSeconds fractional",
            broken((c) => (c.levels[1].orderIntervalSeconds = 1.5))
        ],
        [
            "orderIntervalSeconds missing",
            broken(
                (c) => delete (c.levels[0] as Partial<(typeof c.levels)[0]>).orderIntervalSeconds
            )
        ],
        ["mixChancePct negative", broken((c) => (c.levels[1].mixChancePct = -1))],
        ["endless missing", broken((c) => delete (c as Partial<DifficultyConfig>).endless)],
        ["endless.orderTimeStep negative", broken((c) => (c.endless.orderTimeStep = -0.1))],
        ["endless.minOrderTimeMultiplier 0", broken((c) => (c.endless.minOrderTimeMultiplier = 0))],
        ["endless.amountEveryLevels 0", broken((c) => (c.endless.amountEveryLevels = 0))],
        ["endless.openOrderEveryLevels 0", broken((c) => (c.endless.openOrderEveryLevels = 0))],
        ["endless.maxOpenOrdersCap 0", broken((c) => (c.endless.maxOpenOrdersCap = 0))],
        ["endless.minIntervalSeconds 0", broken((c) => (c.endless.minIntervalSeconds = 0))],
        ["endless.maxMixChancePct above 100", broken((c) => (c.endless.maxMixChancePct = 101))],
        ["endless.mixStepPct fractional", broken((c) => (c.endless.mixStepPct = 2.5))],
        ["endless.minEventGapSeconds 0", broken((c) => (c.endless.minEventGapSeconds = 0))],
        ["mixChancePct above 100", broken((c) => (c.levels[1].mixChancePct = 101))],
        [
            "mixChancePct missing",
            broken((c) => delete (c.levels[0] as Partial<(typeof c.levels)[0]>).mixChancePct)
        ],
        [
            "eventGapSeconds missing",
            broken((c) => delete (c.levels[0] as Partial<(typeof c.levels)[0]>).eventGapSeconds)
        ]
    ])("throws for %s", (_, raw) => {
        expect(() => validateDifficulty(raw)).toThrow(Error)
    })

    it("names the bad field in the error", () => {
        expect(() => validateDifficulty(broken((c) => (c.levels[2].minAmount = 0)))).toThrow(
            /levels\[2\]\.minAmount/
        )
    })
})

describe("levelFor", () => {
    it("starts at 0 and goes up every ordersPerLevel filled orders", () => {
        expect(levelFor(0, config)).toBe(0)
        expect(levelFor(2, config)).toBe(0)
        expect(levelFor(3, config)).toBe(1)
        expect(levelFor(5, config)).toBe(1)
        expect(levelFor(6, config)).toBe(2)
    })

    it("never stops: levels go on past the last row", () => {
        expect(levelFor(9, config)).toBe(3)
        expect(levelFor(1000, config)).toBe(333)
    })

    it("uses the shipped config by default", () => {
        expect(levelFor(0)).toBe(0)
        expect(levelFor(DIFFICULTY.ordersPerLevel)).toBe(1)
        expect(levelFor(100 * DIFFICULTY.ordersPerLevel)).toBe(100)
    })
})

describe("orderRulesFor", () => {
    it("matches each row, with orderTicks rounded from ORDER_TICKS", () => {
        config.levels.forEach((row, level) => {
            expect(orderRulesFor(level, config)).toEqual({
                maxOpenOrders: row.maxOpenOrders,
                orderTicks: Math.round(ORDER_TICKS * row.orderTimeMultiplier),
                minAmount: row.minAmount,
                maxAmount: row.maxAmount,
                intervalTicks: row.orderIntervalSeconds * TICKS_PER_SECOND,
                mixChancePct: row.mixChancePct
            })
        })
        expect(orderRulesFor(0, config).orderTicks).toBe(900)
    })

    it("keeps getting harder past the last row, one endless step a level", () => {
        // Last row: 0.5x, 3 open, 5-9, gap 10 s, every 5 s, 50% mixed.
        expect(rowFor(2, config)).toEqual(config.levels[2])
        expect(rowFor(3, config)).toEqual({
            orderTimeMultiplier: 0.4,
            maxOpenOrders: 3,
            minAmount: 5,
            maxAmount: 9,
            eventGapSeconds: 8,
            orderIntervalSeconds: 4,
            mixChancePct: 60
        })
        expect(rowFor(5, config)).toEqual({
            orderTimeMultiplier: 0.2,
            maxOpenOrders: 4,
            minAmount: 6,
            maxAmount: 10,
            eventGapSeconds: 6,
            orderIntervalSeconds: 3,
            mixChancePct: 70
        })
    })

    it("stops each value at its limit except the amounts, which rise forever", () => {
        const far = rowFor(2 + 1000, config)
        expect(far.orderTimeMultiplier).toBe(0.2)
        expect(far.maxOpenOrders).toBe(4)
        expect(far.orderIntervalSeconds).toBe(3)
        expect(far.eventGapSeconds).toBe(6)
        expect(far.mixChancePct).toBe(70)
        expect(far.minAmount).toBe(5 + 500)
        expect(far.maxAmount).toBe(9 + 500)
    })

    it("never eases a value the last row already has past its limit", () => {
        const loose = {
            ...config,
            endless: { ...config.endless, maxOpenOrdersCap: 1, minIntervalSeconds: 9 }
        }
        expect(rowFor(10, loose).maxOpenOrders).toBe(3)
        expect(rowFor(10, loose).orderIntervalSeconds).toBe(5)
    })

    it("orderRulesFor and eventGapTicks read the endless rows", () => {
        expect(orderRulesFor(3, config).orderTicks).toBe(Math.round(ORDER_TICKS * 0.4))
        expect(orderRulesFor(3, config).minAmount).toBe(5)
        expect(orderRulesFor(4, config).minAmount).toBe(6)
        expect(eventGapTicks(3, config)).toBe(8 * TICKS_PER_SECOND)
    })
})

describe("lifePrice", () => {
    it("follows round(base x growth^n) from the config", () => {
        const { base, growth } = DIFFICULTY.lifePrice
        for (let n = 0; n < 10; n++) {
            expect(lifePrice(n)).toBe(Math.round(base * growth ** n))
        }
    })

    it("gives 10, 15, 23, 34, 51 for base 10 and growth 1.5", () => {
        expect([0, 1, 2, 3, 4].map((n) => lifePrice(n, config))).toEqual([10, 15, 23, 34, 51])
    })

    it("never goes down", () => {
        for (let n = 1; n < 20; n++) expect(lifePrice(n)).toBeGreaterThanOrEqual(lifePrice(n - 1))
    })
})

describe("shipped curve", () => {
    it("never gets easier from one level to the next, endless levels included", () => {
        for (let level = 1; level < DIFFICULTY.levels.length + 60; level++) {
            const prev = orderRulesFor(level - 1)
            const cur = orderRulesFor(level)
            expect(cur.orderTicks).toBeLessThanOrEqual(prev.orderTicks)
            expect(cur.maxOpenOrders).toBeGreaterThanOrEqual(prev.maxOpenOrders)
            expect(cur.minAmount).toBeGreaterThanOrEqual(prev.minAmount)
            expect(cur.maxAmount).toBeGreaterThanOrEqual(prev.maxAmount)
            expect(cur.intervalTicks).toBeLessThanOrEqual(prev.intervalTicks)
            expect(cur.mixChancePct).toBeGreaterThanOrEqual(prev.mixChancePct)
        }
    })

    it("starts with single-crop orders and brings in mixed ones as the level rises", () => {
        expect(orderRulesFor(0).mixChancePct).toBe(0)
        expect(orderRulesFor(DIFFICULTY.levels.length - 1).mixChancePct).toBeGreaterThan(0)
    })

    // Dec 8, 2026: Survival ramped too fast. Each step of the curve is now small, and a level
    // takes more filled orders, so the hardest row comes later.
    it("ramps slowly: at least 6 filled orders a level, and small steps between levels", () => {
        expect(DIFFICULTY.ordersPerLevel).toBeGreaterThanOrEqual(6)
        const rows = DIFFICULTY.levels
        for (let level = 1; level < rows.length; level++) {
            const prev = rows[level - 1]
            const cur = rows[level]
            expect(prev.orderTimeMultiplier - cur.orderTimeMultiplier).toBeLessThanOrEqual(0.15001)
            expect(cur.maxOpenOrders - prev.maxOpenOrders).toBeLessThanOrEqual(1)
            expect(cur.minAmount - prev.minAmount).toBeLessThanOrEqual(1)
            expect(cur.maxAmount - prev.maxAmount).toBeLessThanOrEqual(1)
        }
    })

    it("takes longer to reach the hardest row than the old curve (30 filled orders)", () => {
        const ordersToTop = DIFFICULTY.ordersPerLevel * (DIFFICULTY.levels.length - 1)
        expect(ordersToTop).toBeGreaterThan(30)
        // The first two levels still give at least 80 s an order, with at most 2 open.
        for (const level of [0, 1]) {
            expect(orderRulesFor(level).orderTicks).toBeGreaterThanOrEqual(80 * TICKS_PER_SECOND)
            expect(orderRulesFor(level).maxOpenOrders).toBeLessThanOrEqual(2)
        }
    })

    it("allows two or more open orders by the last level", () => {
        expect(orderRulesFor(DIFFICULTY.levels.length - 1).maxOpenOrders).toBeGreaterThanOrEqual(2)
    })
})

describe("shipped endless levels", () => {
    // Dec 8, 2026: a strong farm could hold the last row forever. Endless levels keep raising
    // the amounts and cutting the time, so no farm can keep up for ever.
    it("ask for more crops than the biggest farm can grow in the time given, eventually", () => {
        // A generous bound on what any farm can grow in one order's time: all MAX_PLOTS plots on
        // the fastest crop at the lowest growth time any upgrade allows, every harvest at the
        // biggest yield any bonus allows (yield bonus, crop level, Bumper, doubled by Lucky
        // clover).
        const fastest = Math.min(...shippedCrops.map((c) => c.growTicks))
        const growTicks = Math.max(1, Math.floor((fastest * UPGRADES.stats.growthPct.min) / 100))
        const most = Math.max(...shippedCrops.map((c) => c.yield))
        const perHarvest =
            2 * (most + UPGRADES.stats.yieldBonus.max + 3 + UPGRADES.stats.bumperExtra.max)
        const canGrow = (orderTicks: number) =>
            MAX_PLOTS * Math.ceil(orderTicks / growTicks) * perHarvest
        const last = DIFFICULTY.levels.length - 1
        let level = last
        while (level < last + 5000) {
            const rules = orderRulesFor(level)
            if (rules.minAmount * rules.maxOpenOrders > canGrow(rules.orderTicks)) break
            level += 1
        }
        expect(level).toBeLessThan(last + 5000)
    })

    it("are harder than the last row on every count after a few levels", () => {
        const last = orderRulesFor(DIFFICULTY.levels.length - 1)
        const later = orderRulesFor(DIFFICULTY.levels.length - 1 + 8)
        expect(later.orderTicks).toBeLessThan(last.orderTicks)
        expect(later.minAmount).toBeGreaterThan(last.minAmount)
        expect(later.maxOpenOrders).toBeGreaterThan(last.maxOpenOrders)
        expect(later.intervalTicks).toBeLessThan(last.intervalTicks)
        expect(later.mixChancePct).toBeGreaterThan(last.mixChancePct)
    })
})

describe("eventGapTicks", () => {
    it("follows each row, and uses the last row past the end", () => {
        expect(eventGapTicks(0, config)).toBe(30 * TICKS_PER_SECOND)
        expect(eventGapTicks(2, config)).toBe(10 * TICKS_PER_SECOND)
        expect(eventGapTicks(9, config)).toBe(6 * TICKS_PER_SECOND)
    })

    it("never goes up from one shipped level to the next, endless levels included", () => {
        const gaps = Array.from({ length: DIFFICULTY.levels.length + 30 }, (_, i) =>
            eventGapTicks(i)
        )
        for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeLessThanOrEqual(gaps[i - 1])
    })
})
