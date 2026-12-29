import { describe, it, expect } from "vitest"
import {
    addSeen,
    SAVE_KEY,
    SAVE_VERSION,
    defaultSave,
    loadSave,
    writeSave,
    recordScore,
    setSoundOn,
    setTutorialSeen,
    boardFor,
    cropProgress,
    cropLevels,
    awardXp,
    levelUpCrop,
    START_META
} from "./saves"
import type { KeyValueStore, SaveData } from "./saves"
import { CROP_LEVELS, levelUpCost, xpToNext } from "../sim/crop_levels"

// The defaults with some fields replaced.
function saveWith(overrides: Partial<SaveData>): SaveData {
    return { ...defaultSave(), ...overrides }
}

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & {
    data: Record<string, string>
} {
    const data = { ...initial }
    return {
        data,
        getItem: (key) => (key in data ? data[key] : null),
        setItem: (key, value) => {
            data[key] = value
        }
    }
}

const throwingStore: KeyValueStore = {
    getItem: () => {
        throw new Error("blocked")
    },
    setItem: () => {
        throw new Error("quota")
    }
}

describe("loadSave", () => {
    it("gives the defaults with no store, no key, bad JSON or a thrown read", () => {
        expect(loadSave(null)).toEqual(defaultSave())
        expect(loadSave(memoryStore())).toEqual(defaultSave())
        expect(loadSave(memoryStore({ [SAVE_KEY]: "{not json" }))).toEqual(defaultSave())
        expect(loadSave(throwingStore)).toEqual(defaultSave())
    })

    it("defaults to no high scores, sound on, START_META and every crop at level 1", () => {
        expect(defaultSave()).toEqual({
            highScores: {},
            soundOn: true,
            tutorialSeen: false,
            meta: START_META,
            crops: {},
            seen: []
        })
    })

    it("ignores a save from another version", () => {
        const text = JSON.stringify({ version: 99, highScores: { timed: 5 }, soundOn: false })
        expect(loadSave(memoryStore({ [SAVE_KEY]: text }))).toEqual(defaultSave())
    })

    it("drops bad fields and keeps the good ones", () => {
        const text = JSON.stringify({
            version: SAVE_VERSION,
            highScores: { survival: 120, timed: -4, puzzle: "x", other: 9, standardTimed: 7 },
            soundOn: "no",
            meta: -3,
            seen: ["event:frost", 4],
            crops: {
                carrot: { level: 3, xp: 40 },
                garlic: { level: 0, xp: 0 },
                pumpkin: "big",
                wheat: { level: 99, xp: 5 }
            }
        })
        expect(loadSave(memoryStore({ [SAVE_KEY]: text }))).toEqual({
            highScores: { survival: 120, standardTimed: 7 },
            soundOn: true,
            tutorialSeen: false,
            meta: START_META,
            crops: { carrot: { level: 3, xp: 40 }, wheat: { level: CROP_LEVELS.maxLevel, xp: 0 } },
            seen: ["event:frost"]
        })
    })

    it("cuts back XP past what the crop's level holds", () => {
        const need = xpToNext(2)!
        const text = JSON.stringify({
            version: SAVE_VERSION,
            crops: { carrot: { level: 2, xp: need + 5 } }
        })
        expect(loadSave(memoryStore({ [SAVE_KEY]: text })).crops.carrot).toEqual({
            level: 3,
            xp: 5
        })
    })
})

describe("writeSave", () => {
    it("round-trips through loadSave", () => {
        const store = memoryStore()
        const save = saveWith({
            highScores: { survival: 300, timed: 45, standardSurvival: 12 },
            soundOn: false,
            meta: 80,
            crops: { carrot: { level: 4, xp: 25 } },
            seen: ["upgrade:bigTips"]
        })
        expect(writeSave(store, save)).toBe(true)
        expect(loadSave(store)).toEqual(save)
    })

    it("returns false with no store or a thrown write", () => {
        expect(writeSave(null, defaultSave())).toBe(false)
        expect(writeSave(throwingStore, defaultSave())).toBe(false)
    })
})

describe("addSeen", () => {
    it("adds new keys once and returns the same save when there are none", () => {
        const save = addSeen(defaultSave(), ["event:frost", "event:frost", "powerup:coinBag"])
        expect(save.seen).toEqual(["event:frost", "powerup:coinBag"])
        expect(addSeen(save, ["event:frost"])).toBe(save)
    })
})

describe("recordScore", () => {
    it("is a new best when it beats the old one, and keeps the other modes", () => {
        const save = saveWith({ highScores: { survival: 100, timed: 50 } })
        const result = recordScore(save, "survival", 150)
        expect(result).toEqual({
            save: saveWith({ highScores: { survival: 150, timed: 50 } }),
            best: 150,
            newBest: true
        })
        expect(save.highScores.survival).toBe(100) // input unchanged
    })

    it("is not a new best when it ties or loses", () => {
        const save = saveWith({ highScores: { survival: 100 } })
        expect(recordScore(save, "survival", 100)).toEqual({ save, best: 100, newBest: false })
        expect(recordScore(save, "survival", 20)).toEqual({ save, best: 100, newBest: false })
    })

    it("counts a missing best as 0, so a first run scoring 0 is not a new best", () => {
        expect(recordScore(defaultSave(), "timed", 0).newBest).toBe(false)
        expect(recordScore(defaultSave(), "timed", 1)).toMatchObject({ best: 1, newBest: true })
    })
})

describe("setSoundOn", () => {
    it("returns a new save with the setting changed", () => {
        const save = defaultSave()
        expect(setSoundOn(save, false)).toEqual(saveWith({ soundOn: false }))
        expect(save.soundOn).toBe(true)
    })
})

describe("boards", () => {
    it("a Standard run goes on its own board; Puzzle has only one", () => {
        expect(boardFor("survival", false)).toBe("survival")
        expect(boardFor("survival", true)).toBe("standardSurvival")
        expect(boardFor("timed", true)).toBe("standardTimed")
        expect(boardFor("puzzle", true)).toBe("puzzle")
    })

    it("a Standard score doesn't touch the mode's other board", () => {
        const save = saveWith({ highScores: { survival: 500 } })
        const result = recordScore(save, "standardSurvival", 200)
        expect(result.newBest).toBe(true)
        expect(result.save.highScores).toEqual({ survival: 500, standardSurvival: 200 })
    })
})

describe("crop progress", () => {
    it("a crop with no progress is level 1 with 0 XP; cropLevels lists the saved levels", () => {
        const save = saveWith({ crops: { carrot: { level: 4, xp: 10 } } })
        expect(cropProgress(save, "garlic")).toEqual({ level: 1, xp: 0 })
        expect(cropLevels(save)).toEqual({ carrot: 4 })
    })

    it("awardXp adds each crop's XP and reports before and after", () => {
        const save = saveWith({ crops: { carrot: { level: 1, xp: 90 } } })
        const { save: next, gains } = awardXp(save, { carrot: 30, garlic: 0, pumpkin: 15 })
        expect(next.crops).toEqual({ carrot: { level: 2, xp: 20 }, pumpkin: { level: 1, xp: 15 } })
        expect(gains).toEqual([
            { cropId: "carrot", xp: 30, before: { level: 1, xp: 90 }, after: { level: 2, xp: 20 } },
            { cropId: "pumpkin", xp: 15, before: { level: 1, xp: 0 }, after: { level: 1, xp: 15 } }
        ])
        expect(save.crops.carrot).toEqual({ level: 1, xp: 90 }) // input unchanged
    })

    it("levelUpCrop spends meta currency for the next level", () => {
        const cost = levelUpCost({ level: 1, xp: 0 })!
        const save = saveWith({ meta: cost + 5 })
        expect(levelUpCrop(save, "carrot")).toEqual(
            saveWith({ meta: 5, crops: { carrot: { level: 2, xp: 0 } } })
        )
        expect(levelUpCrop(saveWith({ meta: cost - 1 }), "carrot")).toBeNull()
        const maxed = saveWith({ crops: { carrot: { level: CROP_LEVELS.maxLevel, xp: 0 } } })
        expect(levelUpCrop(maxed, "carrot")).toBeNull()
    })
})

describe("setTutorialSeen", () => {
    it("is remembered, without changing the input", () => {
        const save = defaultSave()
        const seen = setTutorialSeen(save)
        expect([save.tutorialSeen, seen.tutorialSeen]).toEqual([false, true])
        const store = memoryStore()
        writeSave(store, seen)
        expect(loadSave(store)).toEqual(seen)
    })
})
