// Local saves: high score per board (each mode, and its Standard version), the sound setting,
// the meta currency and each crop's level and XP, kept in localStorage under one key.
// No Phaser here, so it can be unit tested. Every storage call is wrapped in try/catch:
// localStorage can be missing, blocked (private browsing, some iframes) or full, and the
// game must still run with in-memory values when it is. See specs/saves.md.
import type { GameMode } from "../sim/types"
import { START_PROGRESS, addXp, buyLevel, clampLevel } from "../sim/crop_levels"
import type { CropProgress } from "../sim/crop_levels"

// The part of the Web Storage API the saves use; tests pass a fake.
type KeyValueStore = {
    getItem(key: string): string | null
    setItem(key: string, value: string): void
}

// A high-score board: each mode, plus Standard Survival and Standard Timed.
type ScoreBoard = GameMode | "standardSurvival" | "standardTimed"

type SaveData = {
    highScores: Partial<Record<ScoreBoard, number>>
    soundOn: boolean
    tutorialSeen: boolean // finished or skipped the tour of the hub pages
    meta: number // meta currency held
    crops: Record<string, CropProgress> // cropId -> level and XP; missing means level 1, 0 XP
    seen: string[] // almanac keys discovered (almanac.ts)
}

const SAVE_KEY = "farming-puzzle-game/save"
const SAVE_VERSION = 1

const BOARDS: readonly ScoreBoard[] = [
    "survival",
    "timed",
    "puzzle",
    "standardSurvival",
    "standardTimed"
]

// Meta currency a new save starts with. A placeholder until finished runs pay meta currency,
// so crops can be levelled up from the Inventory.
const START_META = 1250

function defaultSave(): SaveData {
    return {
        highScores: {},
        soundOn: true,
        tutorialSeen: false,
        meta: START_META,
        crops: {},
        seen: []
    }
}

// The board a run's score goes on: the mode, or its Standard version.
function boardFor(mode: GameMode, standard: boolean): ScoreBoard {
    if (!standard || mode === "puzzle") return mode
    return mode === "survival" ? "standardSurvival" : "standardTimed"
}

function isWhole(v: unknown, min: number): v is number {
    return typeof v === "number" && Number.isInteger(v) && v >= min
}

// The browser's localStorage, or null when it can't be reached (reading the property
// itself throws in some sandboxed pages).
function browserStore(): KeyValueStore | null {
    try {
        return typeof localStorage === "undefined" ? null : localStorage
    } catch {
        return null
    }
}

// Reads the save. A missing store, missing key, bad JSON or wrong version gives the
// defaults; a field with a bad value falls back on its own, keeping the rest.
function loadSave(store: KeyValueStore | null): SaveData {
    const save = defaultSave()
    if (store === null) return save
    let raw: unknown
    try {
        const text = store.getItem(SAVE_KEY)
        if (text === null) return save
        raw = JSON.parse(text)
    } catch {
        return save
    }
    if (typeof raw !== "object" || raw === null) return save
    const data = raw as Record<string, unknown>
    if (data.version !== SAVE_VERSION) return save

    if (typeof data.soundOn === "boolean") save.soundOn = data.soundOn
    if (typeof data.tutorialSeen === "boolean") save.tutorialSeen = data.tutorialSeen
    const scores = data.highScores
    if (typeof scores === "object" && scores !== null) {
        for (const board of BOARDS) {
            const value = (scores as Record<string, unknown>)[board]
            if (isWhole(value, 0)) save.highScores[board] = value
        }
    }
    if (isWhole(data.meta, 0)) save.meta = data.meta
    if (Array.isArray(data.seen)) save.seen = data.seen.filter((k) => typeof k === "string")
    const crops = data.crops
    if (typeof crops === "object" && crops !== null) {
        for (const [id, raw] of Object.entries(crops as Record<string, unknown>)) {
            if (typeof raw !== "object" || raw === null) continue
            const { level, xp } = raw as Record<string, unknown>
            if (!isWhole(level, 1) || !isWhole(xp, 0)) continue
            // Past the max level, or more XP than the level holds, is cut back to fit.
            save.crops[id] = addXp({ level: clampLevel(level), xp: 0 }, xp)
        }
    }
    return save
}

// Writes the save. Returns false when it couldn't be written (no store, blocked or full).
function writeSave(store: KeyValueStore | null, save: SaveData): boolean {
    if (store === null) return false
    try {
        store.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, ...save }))
        return true
    } catch {
        return false
    }
}

// A finished run's score against the mode's best. It is a new best when it is above 0 and
// beats the old best (none counts as 0). Returns a new save; the input is not changed.
function recordScore(
    save: SaveData,
    board: ScoreBoard,
    score: number
): { save: SaveData; best: number; newBest: boolean } {
    const old = save.highScores[board] ?? 0
    if (score <= old) return { save, best: old, newBest: false }
    return {
        save: { ...save, highScores: { ...save.highScores, [board]: score } },
        best: score,
        newBest: true
    }
}

function setSoundOn(save: SaveData, soundOn: boolean): SaveData {
    return { ...save, soundOn }
}

function setTutorialSeen(save: SaveData): SaveData {
    return { ...save, tutorialSeen: true }
}

// Adds almanac keys. Returns the same save when they were all there.
function addSeen(save: SaveData, keys: readonly string[]): SaveData {
    const seen = new Set([...save.seen, ...keys])
    return seen.size === save.seen.length ? save : { ...save, seen: [...seen] }
}

function cropProgress(save: SaveData, cropId: string): CropProgress {
    return save.crops[cropId] ?? START_PROGRESS
}

// Each crop's level, for GameConfig.cropLevels.
function cropLevels(save: SaveData): Record<string, number> {
    return Object.fromEntries(Object.entries(save.crops).map(([id, p]) => [id, p.level]))
}

// One crop's XP from a finished run.
type CropGain = { cropId: string; xp: number; before: CropProgress; after: CropProgress }

// Adds each crop's XP from a run (runXp) to the save. Returns the new save and what each crop
// gained, in the order given; the input is not changed.
function awardXp(
    save: SaveData,
    xp: Record<string, number>
): { save: SaveData; gains: CropGain[] } {
    const crops = { ...save.crops }
    const gains: CropGain[] = []
    for (const [cropId, amount] of Object.entries(xp)) {
        if (amount <= 0) continue
        const before = cropProgress(save, cropId)
        const after = addXp(before, amount)
        crops[cropId] = after
        gains.push({ cropId, xp: amount, before, after })
    }
    return { save: { ...save, crops }, gains }
}

// Buys a crop's next level with meta currency (buyLevel). null at the max level or when the
// meta currency is short.
function levelUpCrop(save: SaveData, cropId: string): SaveData | null {
    const bought = buyLevel(cropProgress(save, cropId), save.meta)
    if (bought === null) return null
    return { ...save, meta: bought.meta, crops: { ...save.crops, [cropId]: bought.progress } }
}

export type { KeyValueStore, SaveData, ScoreBoard, CropGain }
export { SAVE_KEY, SAVE_VERSION, START_META, defaultSave, browserStore, loadSave, writeSave }
export {
    recordScore,
    setSoundOn,
    setTutorialSeen,
    addSeen,
    boardFor,
    cropProgress,
    cropLevels,
    awardXp,
    levelUpCrop
}
