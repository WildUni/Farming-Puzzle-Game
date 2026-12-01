import { describe, it, expect } from "vitest"
import {
    CROP_LEVELS,
    validateCropLevels,
    clampLevel,
    levelBonus,
    cropLevelBonus,
    xpToNext,
    addXp,
    runXp,
    levelUpCost,
    buyLevel
} from "./crop_levels"
import type { CropLevelConfig } from "./crop_levels"
import { createGame } from "./main"
import shipped from "../data/crop_levels.json"

// Small numbers so the sums are easy to check.
const rules: CropLevelConfig = {
    maxLevel: 9,
    growthCutPctPerLevel: 4,
    extraCropEveryLevels: 3,
    xpPerLevel: 100,
    xpPerOrder: 10,
    scorePerXp: 100,
    metaPerXp: 2
}

const game = (overrides = {}) => ({
    ...createGame(1, { mode: "survival", allowPowerUps: false, allowEvents: false }),
    ...overrides
})

describe("validateCropLevels", () => {
    it("accepts the shipped crop_levels.json, with a max level of 9", () => {
        expect(validateCropLevels(shipped)).toEqual(CROP_LEVELS)
        expect(CROP_LEVELS.maxLevel).toBe(9)
    })

    it.each([
        ["not an object", null],
        ["maxLevel 0", { ...shipped, maxLevel: 0 }],
        ["extraCropEveryLevels 0", { ...shipped, extraCropEveryLevels: 0 }],
        ["xpPerLevel missing", { ...shipped, xpPerLevel: undefined }],
        ["scorePerXp 0", { ...shipped, scorePerXp: 0 }],
        ["a negative xpPerOrder", { ...shipped, xpPerOrder: -1 }],
        ["a fractional metaPerXp", { ...shipped, metaPerXp: 1.5 }],
        ["a growth cut that reaches 100%", { ...shipped, growthCutPctPerLevel: 13 }]
    ])("rejects %s", (_, raw) => {
        expect(() => validateCropLevels(raw)).toThrow(/crop levels config/)
    })
})

describe("levels and their bonus", () => {
    it("clamps levels to 1 … maxLevel", () => {
        expect(clampLevel(0, rules)).toBe(1)
        expect(clampLevel(4.7, rules)).toBe(4)
        expect(clampLevel(20, rules)).toBe(9)
        expect(clampLevel(NaN, rules)).toBe(1)
    })

    it("level 1 gives nothing; each level cuts growth; every 3 levels add a crop", () => {
        expect(levelBonus(1, rules)).toEqual({ growthPct: 100, extraCrops: 0 })
        expect(levelBonus(2, rules)).toEqual({ growthPct: 96, extraCrops: 0 })
        expect(levelBonus(3, rules)).toEqual({ growthPct: 92, extraCrops: 1 })
        expect(levelBonus(6, rules)).toEqual({ growthPct: 80, extraCrops: 2 })
        expect(levelBonus(9, rules)).toEqual({ growthPct: 68, extraCrops: 3 })
        expect(levelBonus(12, rules)).toEqual(levelBonus(9, rules))
    })

    it("a run's bonus comes from its crop levels, and is none in Standard", () => {
        const levelled = game({ cropLevels: { carrot: 6 } })
        expect(cropLevelBonus(levelled, "carrot")).toEqual(levelBonus(6))
        expect(cropLevelBonus(levelled, "garlic")).toEqual(levelBonus(1))
        expect(cropLevelBonus({ ...levelled, standard: true }, "carrot")).toEqual(levelBonus(1))
    })
})

describe("XP", () => {
    it("xpToNext is xpPerLevel × level, and null at the max", () => {
        expect(xpToNext(1, rules)).toBe(100)
        expect(xpToNext(8, rules)).toBe(800)
        expect(xpToNext(9, rules)).toBeNull()
    })

    it("addXp levels up as many times as the XP covers and keeps the rest", () => {
        expect(addXp({ level: 1, xp: 40 }, 50, rules)).toEqual({ level: 1, xp: 90 })
        expect(addXp({ level: 1, xp: 40 }, 60, rules)).toEqual({ level: 2, xp: 0 })
        expect(addXp({ level: 1, xp: 0 }, 350, rules)).toEqual({ level: 3, xp: 50 })
    })

    it("addXp stops at the max level with 0 XP, and ignores negative XP", () => {
        expect(addXp({ level: 8, xp: 700 }, 5000, rules)).toEqual({ level: 9, xp: 0 })
        expect(addXp({ level: 9, xp: 0 }, 100, rules)).toEqual({ level: 9, xp: 0 })
        expect(addXp({ level: 2, xp: 10 }, -50, rules)).toEqual({ level: 2, xp: 10 })
    })

    it("runXp: xpPerOrder per order delivered in, plus 1 per scorePerXp points", () => {
        const state = game({ cropOrders: { carrot: 3, garlic: 1, pumpkin: 0 } })
        expect(runXp(state, 1250, rules)).toEqual({ carrot: 42, garlic: 22 })
        expect(runXp(game(), 5000, rules)).toEqual({})
    })
})

describe("levelling up with meta currency", () => {
    it("costs the missing XP × metaPerXp, and nothing more at the max level", () => {
        expect(levelUpCost({ level: 1, xp: 0 }, rules)).toBe(200)
        expect(levelUpCost({ level: 3, xp: 120 }, rules)).toBe(360)
        expect(levelUpCost({ level: 9, xp: 0 }, rules)).toBeNull()
    })

    it("buyLevel raises the level by one, clears the XP and takes the cost", () => {
        expect(buyLevel({ level: 3, xp: 120 }, 400, rules)).toEqual({
            progress: { level: 4, xp: 0 },
            meta: 40
        })
    })

    it("buyLevel is refused when meta is short or the crop is maxed", () => {
        expect(buyLevel({ level: 3, xp: 120 }, 359, rules)).toBeNull()
        expect(buyLevel({ level: 9, xp: 0 }, 10_000, rules)).toBeNull()
    })
})
