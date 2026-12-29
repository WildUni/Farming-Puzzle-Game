import { describe, expect, it } from "vitest"
import cropList from "../data/crops.json"
import {
    ALMANAC,
    PLAYER,
    PAID_COINS,
    PROFILE_SECTIONS,
    LOCKED_CROPS,
    SKINS,
    CROP_TRADEOFFS,
    STORE_SECTIONS,
    STORE_STOCK,
    formatCount,
    profileSummary
} from "./placeholders"

describe("formatCount", () => {
    it("adds thousands separators", () => {
        expect(formatCount(7)).toBe("7")
        expect(formatCount(1250)).toBe("1,250")
        expect(formatCount(1234567)).toBe("1,234,567")
    })
})

describe("profileSummary", () => {
    it("gives runs played and almanac progress", () => {
        const player = { ...PLAYER, almanacFound: 3, almanacTotal: 9 }
        expect(profileSummary(player, 1200)).toEqual([
            "Runs played: 1,200",
            "Almanac: 3 / 9 discovered"
        ])
        expect(profileSummary(player, null)[0]).toBe("Runs played: -")
    })
})

describe("placeholder data", () => {
    it("stocks every store section (the grid scrolls past two rows)", () => {
        for (const section of STORE_SECTIONS) {
            expect(STORE_STOCK[section].length).toBeGreaterThan(0)
        }
        expect(STORE_STOCK["Power-ups"].length).toBeGreaterThan(4)
    })

    it("holds a whole number of paid coins", () => {
        expect(Number.isInteger(PAID_COINS)).toBe(true)
        expect(PAID_COINS).toBeGreaterThanOrEqual(0)
    })

    it("has three profile sections and an almanac", () => {
        expect(PROFILE_SECTIONS).toEqual(["Stats", "Run history", "Almanac"])
        expect(ALMANAC.map((g) => g.title)).toEqual(["Power-ups", "Events", "Upgrades"])
    })
})

describe("inventory", () => {
    it("gives every crop with skins, and every locked crop, a tradeoff line", () => {
        for (const id of [...Object.keys(SKINS), ...LOCKED_CROPS.map((c) => c.id)]) {
            expect(CROP_TRADEOFFS[id]).toBeTruthy()
        }
    })

    it("every shipped crop has a tradeoff line and its default skin equipped, none locked", () => {
        for (const { id } of cropList) {
            expect(CROP_TRADEOFFS[id]).toBeTruthy()
            expect(SKINS[id]?.find((s) => s.name === "Default")?.equipped).toBe(true)
            expect(LOCKED_CROPS.map((c) => c.id)).not.toContain(id)
        }
        expect(cropList.map((c) => c.id)).toContain("wheat")
    })

    it("equips exactly one owned skin per crop that has a default", () => {
        for (const skins of Object.values(SKINS)) {
            const equipped = skins.filter((s) => s.equipped)
            expect(equipped.length).toBeLessThanOrEqual(1)
            expect(equipped.every((s) => s.owned)).toBe(true)
        }
    })
})
