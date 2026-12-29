import { describe, expect, it } from "vitest"
import { createGame } from "../sim/main"
import { EVENTS } from "../sim/events"
import { UPGRADES } from "../sim/upgrades"
import type { GameState } from "../sim/types"
import { ALMANAC, ALMANAC_TOTAL, foundCount, seenIn, upgradesFor } from "./almanac"

const game = (more: Partial<GameState> = {}): GameState => ({
    ...createGame(1, { mode: "survival", allowPowerUps: true, allowEvents: true }),
    ...more
})

describe("ALMANAC", () => {
    it("lists everything in the game once, in three groups", () => {
        expect(ALMANAC.map((g) => g.title)).toEqual(["Power-ups", "Events", "Upgrades"])
        const keys = ALMANAC.flatMap((g) => g.entries.map((e) => e.key))
        expect(new Set(keys).size).toBe(ALMANAC_TOTAL)
        expect(ALMANAC[2].entries).toHaveLength(Object.keys(UPGRADES.upgrades).length)
    })
})

describe("seenIn", () => {
    it("is empty at the start of a run", () => {
        expect(seenIn(game())).toEqual([])
    })

    it("has power-ups held, and upgrades owned or on offer, once each", () => {
        const state = game({
            powerUps: ["coinBag", "coinBag"],
            upgrades: [{ id: "bigTips", tier: "common", target: null }],
            upgradeOffer: [
                { id: "bigTips", tier: "rare" },
                { id: "greenhouse", tier: "rare" }
            ]
        })
        expect(seenIn(state)).toEqual(["powerup:coinBag", "upgrade:bigTips", "upgrade:greenhouse"])
    })

    it("has an event from its warning, not from its news", () => {
        const event = {
            id: "frost",
            announcedAt: 0,
            warnAt: 100,
            startsAt: 130,
            endsAt: 210,
            plot: null,
            amount: null
        }
        expect(seenIn(game({ event, tick: 99 }))).toEqual([])
        expect(seenIn(game({ event, tick: 100 }))).toEqual(["event:frost"])
    })

    it("has the shop's stock only while the shop is open", () => {
        const stock: GameState["shop"]["stock"] = [
            { kind: "upgrade", id: "interest", tier: "rare", sold: false },
            { kind: "powerUp", id: "readyAll", sold: false },
            { kind: "life", sold: false }
        ]
        const shop = { ...game().shop, stock }
        expect(seenIn(game({ shop }))).toEqual([])
        expect(seenIn(game({ shop: { ...shop, open: true } }))).toEqual([
            "upgrade:interest",
            "powerup:readyAll"
        ])
    })
})

describe("foundCount", () => {
    it("counts known entries only, over all groups or some", () => {
        const seen = ["event:frost", "powerup:coinBag", "event:gone"]
        expect(foundCount(seen)).toBe(2)
        expect(foundCount(seen, [ALMANAC[1]])).toBe(1)
    })
})

describe("upgradesFor", () => {
    const ids = (event: string) => upgradesFor(EVENTS.events[event]).map((e) => e.id)

    it("finds the upgrades that help with an event", () => {
        expect(ids("frost")).toContain("frostCover")
        expect(ids("crows")).toEqual(expect.arrayContaining(["crowDecoy", "pestControl"]))
        expect(ids("moles")).toContain("moleTraps")
        expect(ids("drought")).toContain("irrigation")
        expect(ids("fakeMerchant")).toContain("keenEye")
        expect(ids("scarecrow")).toEqual([])
    })

    it("never finds more than fit on an event's page", () => {
        for (const id of Object.keys(EVENTS.events)) expect(ids(id).length).toBeLessThanOrEqual(3)
    })
})
