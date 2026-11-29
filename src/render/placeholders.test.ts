import { describe, expect, it } from "vitest"
import {
    ALMANAC,
    MODE_STATS,
    PLAYER,
    PROFILE_SECTIONS,
    RUN_HISTORY,
    STORE_SECTIONS,
    STORE_STOCK,
    formatCount,
    profileSummary
} from "./placeholders"
import { PLAYABLE_MODES } from "./format"
import { UPGRADES } from "../sim/upgrades"

describe("formatCount", () => {
    it("adds thousands separators", () => {
        expect(formatCount(7)).toBe("7")
        expect(formatCount(1250)).toBe("1,250")
        expect(formatCount(1234567)).toBe("1,234,567")
    })
})

describe("profileSummary", () => {
    it("gives runs played and almanac progress", () => {
        expect(
            profileSummary({ ...PLAYER, runsPlayed: 1200, almanacFound: 3, almanacTotal: 9 })
        ).toEqual(["1,200 runs played", "Almanac: 3 / 9 discovered"])
    })
})

describe("placeholder data", () => {
    it("has stats for every playable mode, with a real favourite upgrade", () => {
        for (const mode of PLAYABLE_MODES) {
            const stats = MODE_STATS[mode]
            expect(stats).toBeDefined()
            expect(UPGRADES.upgrades[stats!.favoriteUpgrade]).toBeDefined()
        }
    })

    it("stocks every store section, at most four items each", () => {
        for (const section of STORE_SECTIONS) {
            expect(STORE_STOCK[section].length).toBeGreaterThan(0)
            expect(STORE_STOCK[section].length).toBeLessThanOrEqual(4)
        }
    })

    it("has three profile sections, a run history and an almanac", () => {
        expect(PROFILE_SECTIONS).toEqual(["Stats", "Run history", "Almanac"])
        expect(RUN_HISTORY.length).toBeGreaterThan(0)
        expect(ALMANAC.map((g) => g.title)).toEqual(["Crops", "Power-ups", "Events", "Upgrades"])
    })
})
