// Checks a run sent by a player: the shape and size of its log, which leaderboard it ranks on,
// and a full replay against the score claimed. The server runs this; nothing the device says is
// trusted. See specs/online.md.
import type { CropTable, GameConfig, GameState, LogEntry, RNGSeed } from "./types"
import { replay } from "./verification"
import type { ReplayError } from "./verification"
import { finalScore } from "./scoring"
import { levelBonus } from "./crop_levels"

// Leaderboards: "standard" for runs with no head start, "boosted" for the rest.
type RankBoard = "standard" | "boosted"

type VerifyError = ReplayError | "too-long" | "not-ended" | "score-mismatch" | "crashed"

type VerifyResult =
    { ok: true; state: GameState; score: number } | { ok: false; error: VerifyError }

const MAX_LOG_ENTRIES = 20_000
const MAX_FINAL_TICK = 72_000 // 2 hours of play

// The fields each action must have, and may have. Anything else is refused.
type Field = "index" | "crop" | "text" | "target"
const ACTION_FIELDS: Record<LogEntry["action"]["type"], Record<string, Field>> = {
    plant: { plot: "index", cropId: "crop" },
    harvest: { plot: "index" },
    deliver: { orderId: "index" },
    buyLife: {},
    chooseUpgrade: { upgradeId: "text", target: "target" },
    usePowerUp: { slot: "index", target: "target" },
    scareCrows: { plot: "index" },
    shooRaccoon: {},
    waterPlot: { plot: "index" },
    digUp: { plot: "index" },
    sellCrop: { cropId: "crop", amount: "index" },
    makeFertilizer: { cropId: "crop" },
    useFertilizer: { plot: "index" },
    rerollOffer: {},
    useMiracleGrow: { plot: "index" },
    buyItem: { slot: "index", target: "target" },
    sellUpgrade: { index: "index" },
    openShop: {},
    restockShop: {},
    closeShop: {}
}

function isRecord(v: unknown): v is Record<string, unknown> {
    return typeof v === "object" && v !== null && !Array.isArray(v)
}

function isIndex(v: unknown): boolean {
    return typeof v === "number" && Number.isSafeInteger(v) && v >= 0
}

function fieldOk(kind: Field, v: unknown, cropIds: readonly string[]): boolean {
    const isCrop = typeof v === "string" && cropIds.includes(v)
    switch (kind) {
        case "index":
            return isIndex(v)
        case "crop":
            return isCrop
        case "text":
            return typeof v === "string" && v.length <= 40
        case "target": // always optional
            return v === undefined || isIndex(v) || isCrop
    }
}

// A log from untrusted JSON, or null when it is too long or any entry has the wrong shape
// (an unknown action, a missing or extra field, a crop the run didn't bring).
function parseLog(raw: unknown, cropIds: readonly string[]): LogEntry[] | null {
    if (!Array.isArray(raw) || raw.length > MAX_LOG_ENTRIES) return null
    for (const entry of raw) {
        if (!isRecord(entry) || Object.keys(entry).length !== 2) return null
        const { tick, action } = entry
        if (!isIndex(tick) || !isRecord(action) || typeof action.type !== "string") return null
        if (!Object.prototype.hasOwnProperty.call(ACTION_FIELDS, action.type)) return null
        const fields = ACTION_FIELDS[action.type as keyof typeof ACTION_FIELDS]
        for (const key of Object.keys(action)) {
            if (key !== "type" && !Object.prototype.hasOwnProperty.call(fields, key)) return null
        }
        for (const [key, kind] of Object.entries(fields)) {
            if (!fieldOk(kind, action[key], cropIds)) return null
        }
    }
    return raw as LogEntry[]
}

// Where a run ranks. Standard: nothing carried in helps it, so no pre-loaded power-ups and no
// level bonus on a crop it brought. A Standard run ignores both, so it always ranks there.
function rankBoard(config: GameConfig, cropIds: readonly string[]): RankBoard {
    if (config.standard) return "standard"
    if ((config.startPowerUps ?? []).length > 0) return "boosted"
    const none = levelBonus(1)
    const helped = cropIds.some((id) => {
        const bonus = levelBonus(config.cropLevels?.[id] ?? 1)
        return bonus.growthPct !== none.growthPct || bonus.extraCrops !== none.extraCrops
    })
    return helped ? "boosted" : "standard"
}

// Replays the run and accepts it only if it ended on finalTick with exactly the claimed score.
function verifyRun(
    seed: RNGSeed,
    config: GameConfig,
    log: LogEntry[],
    finalTick: number,
    crops: CropTable,
    claimedScore: number
): VerifyResult {
    if (finalTick > MAX_FINAL_TICK || log.length > MAX_LOG_ENTRIES) {
        return { ok: false, error: "too-long" }
    }
    try {
        const result = replay(seed, config, log, finalTick, crops)
        if (!result.ok) return { ok: false, error: result.error }
        if (result.state.status !== "ended") return { ok: false, error: "not-ended" }
        const score = finalScore(result.state)
        if (score !== claimedScore) return { ok: false, error: "score-mismatch" }
        return { ok: true, state: result.state, score }
    } catch {
        return { ok: false, error: "crashed" }
    }
}

export { parseLog, rankBoard, verifyRun, MAX_LOG_ENTRIES, MAX_FINAL_TICK }
export type { RankBoard, VerifyError, VerifyResult }
