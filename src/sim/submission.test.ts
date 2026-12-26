import { describe, expect, it } from "vitest"
import { MAX_FINAL_TICK, MAX_LOG_ENTRIES, parseLog, rankBoard, verifyRun } from "./submission"
import { buildCropTable } from "./plot"
import { createGame, step } from "./main"
import { finalScore } from "./scoring"
import type { GameConfig } from "./types"

const CROPS = ["garlic", "carrot"]
const one = (action: unknown, tick: unknown = 0) => parseLog([{ tick, action }], CROPS)

describe("parseLog", () => {
    it("accepts every shape of action the game logs", () => {
        const actions = [
            { type: "plant", plot: 0, cropId: "garlic" },
            { type: "buyLife" },
            { type: "chooseUpgrade", upgradeId: "fastGrowth" },
            { type: "chooseUpgrade", upgradeId: "favoriteCrop", target: "carrot" },
            { type: "usePowerUp", slot: 1, target: 3 },
            { type: "sellCrop", cropId: "carrot", amount: 2 },
            { type: "buyItem", slot: 0 },
            { type: "closeShop" }
        ]
        const log = actions.map((action, tick) => ({ tick, action }))
        expect(parseLog(log, CROPS)).toEqual(log)
        expect(parseLog([], CROPS)).toEqual([])
    })

    it("refuses anything else", () => {
        const bad: unknown[] = [
            null,
            { type: "fly" },
            { type: "constructor" },
            { type: "plant", plot: 0 },
            { type: "plant", plot: 0, cropId: "wheat" },
            { type: "plant", plot: 0, cropId: "__proto__" },
            { type: "plant", plot: -1, cropId: "garlic" },
            { type: "plant", plot: 0.5, cropId: "garlic" },
            { type: "plant", plot: "0", cropId: "garlic" },
            { type: "buyLife", extra: 1 },
            { type: "usePowerUp", slot: 0, target: null },
            { type: "chooseUpgrade", upgradeId: "x".repeat(41) }
        ]
        for (const action of bad) expect(one(action), JSON.stringify(action)).toBeNull()
        for (const tick of [-1, 1.5, "0", null]) expect(one({ type: "buyLife" }, tick)).toBeNull()
        expect(parseLog("[]", CROPS)).toBeNull()
        expect(parseLog([{ tick: 0, action: { type: "buyLife" }, x: 1 }], CROPS)).toBeNull()
        const long = Array(MAX_LOG_ENTRIES + 1).fill({ tick: 0, action: { type: "buyLife" } })
        expect(parseLog(long, CROPS)).toBeNull()
    })
})

describe("rankBoard", () => {
    const base: GameConfig = { mode: "survival", allowPowerUps: true, allowEvents: true }

    it("is standard with nothing carried in", () => {
        expect(rankBoard(base, CROPS)).toBe("standard")
        expect(rankBoard({ ...base, cropLevels: { garlic: 1 }, startPowerUps: [] }, CROPS)).toBe(
            "standard"
        )
        expect(rankBoard({ ...base, cropLevels: { wheat: 9 } }, CROPS)).toBe("standard") // not brought
        const helped = { cropLevels: { garlic: 9 }, startPowerUps: ["coinBag"] }
        expect(rankBoard({ ...base, standard: true, ...helped }, CROPS)).toBe("standard") // ignored
    })

    it("is boosted with a pre-loaded power-up or a levelled crop", () => {
        expect(rankBoard({ ...base, startPowerUps: ["coinBag"] }, CROPS)).toBe("boosted")
        expect(rankBoard({ ...base, cropLevels: { garlic: 2 } }, CROPS)).toBe("boosted")
    })
})

describe("verifyRun", () => {
    const crops = buildCropTable([
        { id: "garlic", growTicks: 80, yield: 2, value: 2, fertilizerCost: 4 }
    ])
    const config: GameConfig = { mode: "survival", allowPowerUps: false, allowEvents: false }
    let state = createGame(5, config)
    while (state.status !== "ended") state = step(state, crops)
    const score = finalScore(state)
    const check = (tick: number, claimed: number) => verifyRun(5, config, [], tick, crops, claimed)

    it("accepts a run that ended with the claimed score", () => {
        expect(check(state.tick, score)).toEqual({ ok: true, state, score })
    })

    it("refuses a wrong score, an unfinished run and one that is too long", () => {
        expect(check(state.tick, score + 1)).toEqual({ ok: false, error: "score-mismatch" })
        expect(check(state.tick - 1, score)).toEqual({ ok: false, error: "not-ended" })
        expect(check(state.tick + 1, score)).toEqual({ ok: false, error: "bad-final-tick" })
        expect(check(MAX_FINAL_TICK + 1, score)).toEqual({ ok: false, error: "too-long" })
    })
})
