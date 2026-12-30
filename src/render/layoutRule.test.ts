import { describe, expect, it } from "vitest"
import { fitsWide, isPhone } from "./layoutRule"

describe("fitsWide", () => {
    it("is the landscape layout on computers and tablets wider than tall", () => {
        expect(fitsWide({ w: 1920, h: 1080, phone: false })).toBe(true)
        expect(fitsWide({ w: 1024, h: 768, phone: false })).toBe(true)
    })

    it("is portrait in a tall or squarish window", () => {
        expect(fitsWide({ w: 820, h: 1180, phone: false })).toBe(false)
        expect(fitsWide({ w: 1000, h: 1000, phone: false })).toBe(false)
    })

    it("is always portrait on a phone", () => {
        expect(fitsWide({ w: 844, h: 390, phone: true })).toBe(false)
        expect(fitsWide({ w: 390, h: 844, phone: true })).toBe(false)
    })
})

describe("isPhone", () => {
    it("is a touch screen with a short side, held either way", () => {
        expect(isPhone(true, 390, 844)).toBe(true)
        expect(isPhone(true, 844, 390)).toBe(true)
    })

    it("isn't a tablet or a computer", () => {
        expect(isPhone(true, 768, 1024)).toBe(false)
        expect(isPhone(false, 800, 480)).toBe(false)
    })
})
