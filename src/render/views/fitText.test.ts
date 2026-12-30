import { describe, expect, it } from "vitest"
import { largestFont } from "./fitText"

describe("largestFont", () => {
    it("takes the largest size that fits", () => {
        expect(largestFont(18, 14, () => true)).toBe(18)
        expect(largestFont(18, 14, (s) => s <= 16)).toBe(16)
    })

    it("falls back to the smallest size, tried last, when none fits", () => {
        const tried: number[] = []
        const size = largestFont(16, 14, (s) => {
            tried.push(s)
            return false
        })
        expect(size).toBe(14)
        expect(tried).toEqual([16, 15, 14])
    })
})
