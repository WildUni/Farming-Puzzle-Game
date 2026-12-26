import { describe, it, expect } from "vitest"
import {
    createOrder,
    canFulfill,
    fulfill,
    isExpired,
    timeLeft,
    fitAmounts,
    giantOpen,
    ordersBlocked,
    orderValue
} from "./orders"
import { createGame } from "./main"
import { buildCropTable } from "./plot"
import { seedRNG, nextValue } from "./mulberry"
import {
    ORDER_TICKS,
    ORDER_MIN_AMOUNT,
    ORDER_MAX_AMOUNT,
    DEFAULT_ORDER_RULES
} from "./game_constants"
import type { Crop, Order, OrderRules } from "./types"

const cropList: Crop[] = [
    { id: "garlic", growTicks: 80, yield: 2, value: 2, fertilizerCost: 4 },
    { id: "carrot", growTicks: 150, yield: 2, value: 8, fertilizerCost: 2 },
    { id: "pumpkin", growTicks: 250, yield: 5, value: 12, fertilizerCost: 1 }
]
const crops = buildCropTable(cropList)

const SEEDS = Array.from({ length: 300 }, (_, i) => i)

describe("createOrder", () => {
    it("uses the given id and expires ORDER_TICKS after now", () => {
        const [order] = createOrder(7, 100, seedRNG(1), crops)
        expect(order.id).toBe(7)
        expect(order.expiresAt).toBe(100 + ORDER_TICKS)
    })

    it("asks for exactly one crop that exists in the table", () => {
        for (const seed of SEEDS) {
            const [order] = createOrder(0, 0, seedRNG(seed), crops)
            const ids = Object.keys(order.required)
            expect(ids).toHaveLength(1)
            expect(crops).toHaveProperty(ids[0])
        }
    })

    it("keeps the amount in range and prices it as amount x crop value", () => {
        for (const seed of SEEDS) {
            const [order] = createOrder(0, 0, seedRNG(seed), crops)
            const [cropId, amount] = Object.entries(order.required)[0]
            expect(Number.isInteger(amount)).toBe(true)
            expect(amount).toBeGreaterThanOrEqual(ORDER_MIN_AMOUNT)
            expect(amount).toBeLessThanOrEqual(ORDER_MAX_AMOUNT)
            expect(order.value).toBe(amount * crops[cropId].value)
        }
    })

    it("produces every crop and every amount across many seeds", () => {
        const seenCrops = new Set<string>()
        const seenAmounts = new Set<number>()
        for (const seed of SEEDS) {
            const [order] = createOrder(0, 0, seedRNG(seed), crops)
            const [cropId, amount] = Object.entries(order.required)[0]
            seenCrops.add(cropId)
            seenAmounts.add(amount)
        }
        expect([...seenCrops].sort()).toEqual(Object.keys(crops).sort())
        for (let a = ORDER_MIN_AMOUNT; a <= ORDER_MAX_AMOUNT; a++) {
            expect(seenAmounts.has(a)).toBe(true)
        }
    })

    it("is deterministic", () => {
        expect(createOrder(3, 50, seedRNG(42), crops)).toEqual(
            createOrder(3, 50, seedRNG(42), crops)
        )
    })

    it("advances the RNG state exactly twice", () => {
        const start = seedRNG(42)
        const [, afterOne] = nextValue(start)
        const [, afterTwo] = nextValue(afterOne)
        const [, returned] = createOrder(0, 0, start, crops)
        expect(returned).toBe(afterTwo)
    })

    it("does not depend on the order of the crop list", () => {
        const reversed = buildCropTable([...cropList].reverse())
        for (const seed of SEEDS) {
            expect(createOrder(0, 0, seedRNG(seed), reversed)).toEqual(
                createOrder(0, 0, seedRNG(seed), crops)
            )
        }
    })

    it("throws for an empty crop table", () => {
        expect(() => createOrder(0, 0, seedRNG(1), {})).toThrow()
    })

    it("records its time limit", () => {
        const [order] = createOrder(0, 100, seedRNG(1), crops)
        expect(order.timeLimit).toBe(ORDER_TICKS)
    })
})

describe("createOrder with rules", () => {
    const rules: OrderRules = {
        maxOpenOrders: 3,
        orderTicks: 250,
        minAmount: 7,
        maxAmount: 9,
        intervalTicks: 50,
        mixChancePct: 0
    }

    it("uses the rules' time limit", () => {
        const [order] = createOrder(0, 100, seedRNG(1), crops, rules)
        expect(order.expiresAt).toBe(350)
        expect(order.timeLimit).toBe(250)
    })

    it("keeps the amount in the rules' range and reaches every value", () => {
        const seen = new Set<number>()
        for (const seed of SEEDS) {
            const [order] = createOrder(0, 0, seedRNG(seed), crops, rules)
            const [cropId, amount] = Object.entries(order.required)[0]
            expect(amount).toBeGreaterThanOrEqual(7)
            expect(amount).toBeLessThanOrEqual(9)
            expect(order.value).toBe(amount * crops[cropId].value)
            seen.add(amount)
        }
        expect([...seen].sort()).toEqual([7, 8, 9])
    })

    it("still uses exactly two draws", () => {
        const start = seedRNG(42)
        const [, afterOne] = nextValue(start)
        const [, afterTwo] = nextValue(afterOne)
        expect(createOrder(0, 0, start, crops, rules)[1]).toBe(afterTwo)
    })

    it("defaults to DEFAULT_ORDER_RULES", () => {
        for (const seed of SEEDS.slice(0, 20)) {
            expect(createOrder(1, 5, seedRNG(seed), crops)).toEqual(
                createOrder(1, 5, seedRNG(seed), crops, DEFAULT_ORDER_RULES)
            )
        }
    })
})

describe("createOrder: mixed orders", () => {
    const mixRules: OrderRules = { ...DEFAULT_ORDER_RULES, minAmount: 2, maxAmount: 6 }
    const always = { ...mixRules, mixChancePct: 100 }

    // The state `n` draws after `start`.
    function advanced(start: number, n: number): number {
        let s = start
        for (let i = 0; i < n; i++) s = nextValue(s)[1]
        return s
    }

    it("with mixChancePct 100, asks for two different crops adding up to an amount in range", () => {
        for (const seed of SEEDS) {
            const [order] = createOrder(0, 0, seedRNG(seed), crops, always)
            const entries = Object.entries(order.required)
            expect(entries).toHaveLength(2)
            expect(entries[0][0]).not.toBe(entries[1][0])
            const total = entries.reduce((sum, [, n]) => sum + n, 0)
            expect(total).toBeGreaterThanOrEqual(2)
            expect(total).toBeLessThanOrEqual(6)
            for (const [cropId, n] of entries) {
                expect(crops[cropId]).toBeDefined()
                expect(n).toBeGreaterThanOrEqual(1)
            }
        }
    })

    it("keeps the first crop and the total of the single-crop order the same draws would give", () => {
        for (const seed of SEEDS.slice(0, 50)) {
            const [single] = createOrder(0, 0, seedRNG(seed), crops, mixRules)
            const [mixed] = createOrder(0, 0, seedRNG(seed), crops, always)
            const [cropId, amount] = Object.entries(single.required)[0]
            expect(mixed.required[cropId]).toBeGreaterThanOrEqual(1)
            const total = Object.values(mixed.required).reduce((a, b) => a + b, 0)
            expect(total).toBe(amount)
        }
    })

    it("is worth amount x value added up over its crops", () => {
        for (const seed of SEEDS) {
            const [order] = createOrder(0, 0, seedRNG(seed), crops, always)
            const expected = Object.entries(order.required).reduce(
                (sum, [c, n]) => sum + n * crops[c].value,
                0
            )
            expect(order.value).toBe(expected)
            expect(orderValue(order.required, crops)).toBe(expected)
        }
    })

    it("asks only for crops in the table it is given (the crops brought into the run)", () => {
        const brought = buildCropTable([cropList[0], cropList[2]])
        for (const seed of SEEDS) {
            const [order] = createOrder(0, 0, seedRNG(seed), brought, always)
            expect(Object.keys(order.required).sort()).toEqual(["garlic", "pumpkin"])
        }
    })

    it("shows up at roughly mixChancePct, and never at 0", () => {
        const some = { ...mixRules, mixChancePct: 30 }
        let mixedCount = 0
        for (const seed of SEEDS) {
            const [order] = createOrder(0, 0, seedRNG(seed), crops, some)
            if (Object.keys(order.required).length === 2) mixedCount += 1
            const [plain] = createOrder(0, 0, seedRNG(seed), crops, mixRules)
            expect(Object.keys(plain.required)).toHaveLength(1)
        }
        expect(mixedCount).toBeGreaterThan(SEEDS.length * 0.15)
        expect(mixedCount).toBeLessThan(SEEDS.length * 0.45)
    })

    it("draws three times when the roll misses and five when it hits", () => {
        const some = { ...mixRules, mixChancePct: 50 }
        let hits = 0
        let misses = 0
        for (const seed of SEEDS.slice(0, 60)) {
            const start = seedRNG(seed)
            const [order, after] = createOrder(0, 0, start, crops, some)
            const mixed = Object.keys(order.required).length === 2
            expect(after).toBe(advanced(start, mixed ? 5 : 3))
            if (mixed) hits += 1
            else misses += 1
        }
        expect(hits).toBeGreaterThan(0)
        expect(misses).toBeGreaterThan(0)
    })

    it("never mixes, and draws twice, with one crop or an amount of 1", () => {
        const one = buildCropTable([cropList[0]])
        const start = seedRNG(9)
        const [order, after] = createOrder(0, 0, start, one, always)
        expect(Object.keys(order.required)).toEqual(["garlic"])
        expect(after).toBe(advanced(start, 2))
        const ones = { ...always, minAmount: 1, maxAmount: 1 }
        const [single, afterSingle] = createOrder(0, 0, start, crops, ones)
        expect(Object.keys(single.required)).toHaveLength(1)
        expect(afterSingle).toBe(advanced(start, 2))
    })

    it("is not marked mixed (that tag is the Mix-up event's)", () => {
        const [order] = createOrder(0, 0, seedRNG(3), crops, always)
        expect(order.mixed).toBe(false)
    })
})

const garlicOrder: Order = {
    id: 0,
    required: { garlic: 3 },
    value: 6,
    expiresAt: 600,
    timeLimit: 600,
    small: false,
    rush: false,
    tip: 0,
    mixed: false,
    giant: null
}
const mixedOrder: Order = {
    id: 1,
    required: { garlic: 2, carrot: 1 },
    value: 12,
    expiresAt: 600,
    timeLimit: 600,
    small: false,
    rush: false,
    tip: 0,
    mixed: false,
    giant: null
}

describe("canFulfill", () => {
    it("is true with exactly enough or more", () => {
        expect(canFulfill(garlicOrder, { garlic: 3 })).toBe(true)
        expect(canFulfill(garlicOrder, { garlic: 10, carrot: 1 })).toBe(true)
    })

    it("is false when short or when the crop is missing", () => {
        expect(canFulfill(garlicOrder, { garlic: 2 })).toBe(false)
        expect(canFulfill(garlicOrder, { carrot: 5 })).toBe(false)
        expect(canFulfill(garlicOrder, {})).toBe(false)
    })

    it("checks every crop in the order", () => {
        expect(canFulfill(mixedOrder, { garlic: 2, carrot: 1 })).toBe(true)
        expect(canFulfill(mixedOrder, { garlic: 2 })).toBe(false)
        expect(canFulfill(mixedOrder, { carrot: 1 })).toBe(false)
    })
})

describe("fulfill", () => {
    it("subtracts the required amounts and keeps other crops", () => {
        expect(fulfill(garlicOrder, { garlic: 5, pumpkin: 2 })).toEqual({ garlic: 2, pumpkin: 2 })
    })

    it("removes crops that drop to zero", () => {
        expect(fulfill(garlicOrder, { garlic: 3, carrot: 1 })).toEqual({ carrot: 1 })
        expect(fulfill(mixedOrder, { garlic: 2, carrot: 1 })).toEqual({})
    })

    it("returns null when short", () => {
        expect(fulfill(garlicOrder, { garlic: 2 })).toBeNull()
        expect(fulfill(mixedOrder, { garlic: 5 })).toBeNull()
    })

    it("never changes the inventory passed in", () => {
        const inventory = { garlic: 5, carrot: 1 }
        fulfill(garlicOrder, inventory)
        fulfill(garlicOrder, { garlic: 1 })
        expect(inventory).toEqual({ garlic: 5, carrot: 1 })
    })
})

describe("isExpired and timeLeft", () => {
    it("is open through expiresAt and expired from the tick after", () => {
        expect(isExpired(garlicOrder, 599)).toBe(false)
        expect(isExpired(garlicOrder, 600)).toBe(false)
        expect(isExpired(garlicOrder, 601)).toBe(true)
        expect(isExpired(garlicOrder, 700)).toBe(true)
    })

    it("counts down to zero and stays there", () => {
        expect(timeLeft(garlicOrder, 0)).toBe(600)
        expect(timeLeft(garlicOrder, 599)).toBe(1)
        expect(timeLeft(garlicOrder, 600)).toBe(0)
        expect(timeLeft(garlicOrder, 700)).toBe(0)
    })
})

describe("fitAmounts", () => {
    it("leaves amounts at or under the limit alone", () => {
        expect(fitAmounts({ carrot: 3, garlic: 2 }, 5)).toEqual({ carrot: 3, garlic: 2 })
        expect(fitAmounts({ carrot: 300 }, Infinity)).toEqual({ carrot: 300 })
    })

    it("shrinks in proportion to exactly the limit, keeping at least 1 of each crop", () => {
        expect(fitAmounts({ carrot: 40 }, 25)).toEqual({ carrot: 25 })
        expect(fitAmounts({ carrot: 21, garlic: 21 }, 22)).toEqual({ carrot: 11, garlic: 11 })
        expect(fitAmounts({ carrot: 60, garlic: 1 }, 25)).toEqual({ carrot: 24, garlic: 1 })
    })

    it("gives crops left over from rounding to ties by crop id, whatever the key order", () => {
        expect(fitAmounts({ garlic: 20, carrot: 20 }, 25)).toEqual({ carrot: 13, garlic: 12 })
    })

    it("never asks for more than before, and always adds up to the limit", () => {
        for (let a = 1; a <= 30; a += 1) {
            for (let b = 1; b <= 30; b += 1) {
                const before = { carrot: a, garlic: b, pumpkin: 17 }
                const after = fitAmounts(before, 25)
                const total = after.carrot + after.garlic + after.pumpkin
                expect(total).toBe(Math.min(25, a + b + 17))
                expect(after.carrot).toBeLessThanOrEqual(a)
                expect(after.garlic).toBeLessThanOrEqual(b)
                expect(Math.min(after.carrot, after.garlic, after.pumpkin)).toBeGreaterThan(0)
            }
        }
    })
})

describe("giantOpen / ordersBlocked", () => {
    const plain = garlicOrder
    const giant = { ...garlicOrder, id: 2, giant: { orders: 2, coinsPct: 150 } }
    const survival = createGame(1, { mode: "survival", allowPowerUps: true, allowEvents: false })
    const timed = createGame(1, { mode: "timed", allowPowerUps: true, allowEvents: false })

    it("giantOpen is true only with a giant order open", () => {
        expect(giantOpen({ ...survival, orders: [plain] })).toBe(false)
        expect(giantOpen({ ...survival, orders: [plain, giant] })).toBe(true)
    })

    it("blocks with a giant order open, and in Timed while the penalty runs", () => {
        expect(ordersBlocked({ ...survival, orders: [giant] })).toBe(true)
        expect(ordersBlocked({ ...timed, orders: [giant] })).toBe(true)
        expect(ordersBlocked({ ...timed, tick: 9, giantPenaltyUntil: 10 })).toBe(true)
        expect(ordersBlocked({ ...timed, tick: 10, giantPenaltyUntil: 10 })).toBe(false)
        expect(ordersBlocked({ ...survival, tick: 9, giantPenaltyUntil: 10 })).toBe(false)
    })
})
