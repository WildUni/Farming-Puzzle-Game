// The almanac: every power-up, event and upgrade in the game, and which of them a run has
// shown the player. An entry's key is its kind and id ("event:frost"). See specs/almanac.md.
import type { EventDef, GameState, ModifierStat } from "../sim/types"
import { EVENTS } from "../sim/events"
import { POWER_UPS } from "../sim/powerups"
import { isShopOpen } from "../sim/shop"
import { UPGRADES } from "../sim/upgrades"

type AlmanacKind = "powerup" | "event" | "upgrade"
type AlmanacEntry = { key: string; kind: AlmanacKind; id: string; name: string }
type AlmanacGroup = { title: string; entries: AlmanacEntry[] }

function group(
    title: string,
    kind: AlmanacKind,
    defs: Record<string, { id: string; name: string }>
): AlmanacGroup {
    const entries = Object.values(defs).map(({ id, name }) => ({
        key: `${kind}:${id}`,
        kind,
        id,
        name
    }))
    return { title, entries }
}

const ALMANAC: AlmanacGroup[] = [
    group("Power-ups", "powerup", POWER_UPS.powerUps),
    group("Events", "event", EVENTS.events),
    group("Upgrades", "upgrade", UPGRADES.upgrades)
]
const ALMANAC_TOTAL = ALMANAC.reduce((sum, g) => sum + g.entries.length, 0)

// The keys of everything the player can see right now: power-ups held, the event on the banner
// (not its news, which doesn't name it), upgrades owned or on offer, and the open shop's stock.
function seenIn(state: GameState): string[] {
    const keys = [
        ...state.powerUps.map((id) => `powerup:${id}`),
        ...state.upgrades.map((u) => `upgrade:${u.id}`),
        ...(state.upgradeOffer ?? []).map((card) => `upgrade:${card.id}`)
    ]
    const { event } = state
    if (event !== null && state.tick >= event.warnAt) keys.push(`event:${event.id}`)
    if (isShopOpen(state)) {
        for (const item of state.shop.stock ?? []) {
            if (item.kind === "upgrade") keys.push(`upgrade:${item.id}`)
            else if (item.kind === "powerUp") keys.push(`powerup:${item.id}`)
        }
    }
    return [...new Set(keys)]
}

// How many of a group's entries (all of them without one) are in `seen`.
function foundCount(seen: readonly string[], groups: AlmanacGroup[] = ALMANAC): number {
    const known = new Set(seen)
    return groups.flatMap((g) => g.entries).filter((e) => known.has(e.key)).length
}

// Stats that change an event but aren't named in its definition.
const EXTRA_STATS: Record<string, ModifierStat> = {
    helpfulNeighbor: "neighborReplant",
    luckyClover: "cloverExtraPlots",
    drought: "waterBonusSeconds",
    mixUp: "mixKeepPct",
    fakeMerchant: "fakeReveal"
}

// The upgrades that soften a bad event or improve a good one.
function upgradesFor(event: EventDef): AlmanacEntry[] {
    const stats = [
        event.durationStat,
        event.amountStat,
        event.blockStat,
        event.banStat,
        EXTRA_STATS[event.id] ?? null
    ]
    return ALMANAC[2].entries.filter((entry) =>
        UPGRADES.upgrades[entry.id].effects.some((effect) => stats.includes(effect.stat))
    )
}

export { ALMANAC, ALMANAC_TOTAL, seenIn, foundCount, upgradesFor }
export type { AlmanacEntry, AlmanacGroup, AlmanacKind }
