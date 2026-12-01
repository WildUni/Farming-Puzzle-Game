// Crop levels: each crop has a level from 1 to maxLevel, kept between runs. A level speeds the
// crop's growth and, every few levels, adds a crop to each harvest. Crops earn XP from the runs
// they are used in, or can be levelled up with meta currency from the Inventory. Standard runs
// ignore levels. Every number comes from src/data/crop_levels.json. See specs/crop_levels.md.
import type { GameState } from "./types"
import rawCropLevels from "../data/crop_levels.json"

type CropLevelConfig = {
    maxLevel: number // levels run from 1 to this
    growthCutPctPerLevel: number // growth time cut, in %, for each level above 1
    extraCropEveryLevels: number // one more crop per harvest every this many levels
    xpPerLevel: number // XP to go from level L to L + 1 is xpPerLevel × L
    xpPerOrder: number // XP a crop earns for each filled order it was delivered in
    scorePerXp: number // a crop used in the run earns 1 XP per this many points scored
    metaPerXp: number // meta currency per XP when levelling up from the Inventory
}

// A crop's progress, kept in the save: its level, and XP toward the next one (0 at the max).
type CropProgress = { level: number; xp: number }

// What a crop's level does in a run that isn't Standard.
type LevelBonus = { growthPct: number; extraCrops: number }

function isObject(v: unknown): v is Record<string, unknown> {
    return typeof v === "object" && v !== null && !Array.isArray(v)
}

function wholeAtLeast(obj: Record<string, unknown>, key: string, min: number): number {
    const v = obj[key]
    if (typeof v !== "number" || !Number.isInteger(v) || v < min) {
        throw new Error(`crop levels config: ${key} must be a whole number >= ${min}`)
    }
    return v
}

// Checks a parsed JSON value and returns it typed. Throws naming the bad field.
function validateCropLevels(raw: unknown): CropLevelConfig {
    if (!isObject(raw)) throw new Error("crop levels config: config must be an object")
    const maxLevel = wholeAtLeast(raw, "maxLevel", 1)
    const growthCutPctPerLevel = wholeAtLeast(raw, "growthCutPctPerLevel", 0)
    // The top level must still leave the crop some growth time.
    if (growthCutPctPerLevel * (maxLevel - 1) >= 100) {
        throw new Error("crop levels config: growthCutPctPerLevel × (maxLevel − 1) must be < 100")
    }
    return {
        maxLevel,
        growthCutPctPerLevel,
        extraCropEveryLevels: wholeAtLeast(raw, "extraCropEveryLevels", 1),
        xpPerLevel: wholeAtLeast(raw, "xpPerLevel", 1),
        xpPerOrder: wholeAtLeast(raw, "xpPerOrder", 0),
        scorePerXp: wholeAtLeast(raw, "scorePerXp", 1),
        metaPerXp: wholeAtLeast(raw, "metaPerXp", 0)
    }
}

const CROP_LEVELS: CropLevelConfig = validateCropLevels(rawCropLevels)

const START_PROGRESS: CropProgress = { level: 1, xp: 0 }

// A level clamped to 1 … maxLevel and made whole; anything else counts as 1.
function clampLevel(level: number, rules: CropLevelConfig = CROP_LEVELS): number {
    if (!Number.isFinite(level)) return 1
    return Math.min(rules.maxLevel, Math.max(1, Math.floor(level)))
}

// Level L: growth takes (100 − growthCutPctPerLevel × (L − 1))% of the time, and every
// extraCropEveryLevels levels add one crop per harvest. Level 1 gives nothing.
function levelBonus(level: number, rules: CropLevelConfig = CROP_LEVELS): LevelBonus {
    const l = clampLevel(level, rules)
    return {
        growthPct: 100 - rules.growthCutPctPerLevel * (l - 1),
        extraCrops: Math.floor(l / rules.extraCropEveryLevels)
    }
}

// The bonus a crop gets in this run: none in a Standard run or for a crop with no level.
function cropLevelBonus(state: GameState, cropId: string): LevelBonus {
    if (state.standard) return levelBonus(1)
    return levelBonus(state.cropLevels[cropId] ?? 1)
}

// XP to go from `level` to the next one, or null at the max level.
function xpToNext(level: number, rules: CropLevelConfig = CROP_LEVELS): number | null {
    const l = clampLevel(level, rules)
    return l >= rules.maxLevel ? null : rules.xpPerLevel * l
}

// Adds `xp` to a crop's progress, levelling up as many times as it covers. At the max level
// the XP is dropped and stays 0. Returns new progress; the input is not changed.
function addXp(
    progress: CropProgress,
    xp: number,
    rules: CropLevelConfig = CROP_LEVELS
): CropProgress {
    let level = clampLevel(progress.level, rules)
    let total = Math.max(0, progress.xp) + Math.max(0, Math.floor(xp))
    for (;;) {
        const need = xpToNext(level, rules)
        if (need === null) return { level, xp: 0 }
        if (total < need) return { level, xp: total }
        total -= need
        level += 1
    }
}

// XP each crop earns from a finished run: xpPerOrder for every filled order it was delivered
// in, plus 1 per scorePerXp points of `score` (the run's final score) for each crop delivered
// at least once. Crops never delivered earn nothing. Earned in every mode, Standard too.
function runXp(
    state: GameState,
    score: number,
    rules: CropLevelConfig = CROP_LEVELS
): Record<string, number> {
    const fromScore = Math.floor(Math.max(0, score) / rules.scorePerXp)
    const xp: Record<string, number> = {}
    for (const [cropId, orders] of Object.entries(state.cropOrders)) {
        if (orders > 0) xp[cropId] = orders * rules.xpPerOrder + fromScore
    }
    return xp
}

// Meta currency to reach the next level now: the XP still missing × metaPerXp. null at the
// max level.
function levelUpCost(progress: CropProgress, rules: CropLevelConfig = CROP_LEVELS): number | null {
    const need = xpToNext(progress.level, rules)
    if (need === null) return null
    return Math.max(0, need - Math.max(0, progress.xp)) * rules.metaPerXp
}

// Buys the next level with meta currency: the crop goes up one level with 0 XP and the cost is
// taken from `meta`. null at the max level or when `meta` is short.
function buyLevel(
    progress: CropProgress,
    meta: number,
    rules: CropLevelConfig = CROP_LEVELS
): { progress: CropProgress; meta: number } | null {
    const cost = levelUpCost(progress, rules)
    if (cost === null || cost > meta) return null
    return { progress: { level: clampLevel(progress.level, rules) + 1, xp: 0 }, meta: meta - cost }
}

export {
    CROP_LEVELS,
    START_PROGRESS,
    validateCropLevels,
    clampLevel,
    levelBonus,
    cropLevelBonus,
    xpToNext,
    addXp,
    runXp,
    levelUpCost,
    buyLevel
}
export type { CropLevelConfig, CropProgress, LevelBonus }
