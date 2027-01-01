// What the Supabase Edge Functions do, kept free of Deno and Supabase so it can be tested in
// Node: each handler gets the signed-in player, the request body and a way to call the database
// functions of supabase/migrations. scripts/build-functions.mjs bundles this with src/sim into
// supabase/functions/_shared/game.js. See specs/online.md.
import cropList from "../data/crops.json"
import type { CropTable, GameConfig, LogEntry } from "../sim/types"
import { TICKS_PER_SECOND } from "../sim/game_constants"
import { MAX_START_POWER_UPS } from "../sim/main"
import { POWER_UPS } from "../sim/powerups"
import { buildCropTable } from "../sim/plot"
import { scoreBreakdown } from "../sim/scoring"
import { START_PROGRESS, addXp, buyLevel, runXp } from "../sim/crop_levels"
import type { CropProgress } from "../sim/crop_levels"
import { parseLog, rankBoard, verifyRun } from "../sim/submission"
import type { RankBoard } from "../sim/submission"

type Db = { rpc(name: string, args: Record<string, unknown>): Promise<unknown> }
type Context = {
    db: Db
    playerId: string
    rulesVersion: string // of the bundled rules
    randomSeed: () => number // a whole number from 0 to 2^32 − 1
}
type Reply = { status: number; body: Record<string, unknown> }
type Handler = (ctx: Context, body: unknown) => Promise<Reply>

type Progress = { meta: number; crops: Record<string, CropProgress>; version: number }
type StoredRun = {
    status: "started" | "accepted" | "rejected"
    seed: number
    config: GameConfig
    crops: string[]
    board: RankBoard | null
    rulesVersion: string
    elapsedSeconds: number // since the run was started, by the database's clock
    expired: boolean
    score: number | null
    rejectReason: string | null
}

const CROPS: CropTable = buildCropTable(cropList)
const CROPS_PER_RUN = Math.min(3, Object.keys(CROPS).length)
const SAVE_TRIES = 4
const MAX_CHECKS = 3 // how often a run may be replayed before it is given up on
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

function fail(status: number, error: string): Reply {
    return { status, body: { error } }
}

function isRecord(v: unknown): v is Record<string, unknown> {
    return typeof v === "object" && v !== null && !Array.isArray(v)
}

function isStrings(v: unknown): v is string[] {
    return Array.isArray(v) && v.every((x) => typeof x === "string")
}

function isWhole(v: unknown, max: number): v is number {
    return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max
}

async function progressOf(ctx: Context): Promise<Progress> {
    return (await ctx.db.rpc("get_progress", { p_user: ctx.playerId })) as Progress
}

function publicProgress(p: Progress): Record<string, unknown> {
    return { meta: p.meta, crops: p.crops }
}

// Starts a run: checks the picks, builds the config from the player's saved crop levels, and
// stores it with a seed. The server picks the seed, unless the player typed one: such a run ranks
// on no board and earns no XP, since its layout could have been practised, or the same moves sent
// again and again.
const startRun: Handler = async (ctx, body) => {
    if (!isRecord(body)) return fail(400, "bad-request")
    const { mode, standard, crops, powerUps, seed, rulesVersion } = body
    if (rulesVersion !== ctx.rulesVersion) return fail(409, "outdated")
    if (mode !== "survival" && mode !== "timed") return fail(400, "bad-mode")
    if (typeof standard !== "boolean") return fail(400, "bad-request")
    if (seed !== undefined && !isWhole(seed, 2 ** 32 - 1)) return fail(400, "bad-seed")
    if (!isStrings(crops) || crops.length !== CROPS_PER_RUN) return fail(400, "bad-crops")
    // In crop table order, whatever order they came in: the order decides what orders ask for.
    const picked = Object.keys(CROPS).filter((id) => crops.includes(id))
    if (picked.length !== CROPS_PER_RUN) return fail(400, "bad-crops")
    if (!isStrings(powerUps) || powerUps.length > (standard ? 0 : MAX_START_POWER_UPS)) {
        return fail(400, "bad-power-ups")
    }
    const defs = Object.values(POWER_UPS.powerUps).filter((d) => d.modes.includes(mode))
    if (!powerUps.every((id) => defs.some((d) => d.id === id))) return fail(400, "bad-power-ups")

    const progress = await progressOf(ctx)
    const config: GameConfig = {
        mode,
        standard,
        allowPowerUps: true,
        allowEvents: true,
        cropLevels: standard
            ? {}
            : Object.fromEntries(picked.map((id) => [id, progress.crops[id]?.level ?? 1])),
        startPowerUps: powerUps
    }
    const runSeed = seed ?? ctx.randomSeed()
    const board = seed === undefined ? rankBoard(config, picked) : null
    const runId = await ctx.db.rpc("create_run", {
        p_user: ctx.playerId,
        p_mode: mode,
        p_board: board,
        p_seed: runSeed,
        p_config: config,
        p_crops: picked,
        p_rules_version: ctx.rulesVersion
    })
    if (runId === null) return fail(429, "too-many-runs")
    return { status: 200, body: { runId, seed: runSeed, config, crops: picked, board } }
}

function outcome(run: Pick<StoredRun, "status" | "score" | "board" | "rejectReason">) {
    return {
        status: run.status,
        score: run.score,
        board: run.board,
        reason: run.rejectReason
    }
}

// Real time can't run slower than the run's clock: a run is over too soon when it arrives
// before its own length has passed, give or take clock drift.
function tooSoon(run: StoredRun, finalTick: number): boolean {
    const length = finalTick / TICKS_PER_SECOND
    return run.elapsedSeconds + Math.max(3, length * 0.02) < length
}

function countPlanted(log: LogEntry[]): Record<string, number> {
    const planted: Record<string, number> = {}
    for (const { action } of log) {
        if (action.type === "plant") planted[action.cropId] = (planted[action.cropId] ?? 0) + 1
    }
    return planted
}

// Checks a finished run by replaying it with the seed and config stored when it started, then
// stores its summary and pays its XP in one step. The log is dropped. Sending a run again
// answers with the first result, so a retry after a lost reply is safe. A run whose check never
// finishes (too long for the time limit) is rejected after MAX_CHECKS tries.
const submitRun: Handler = async (ctx, body) => {
    if (!isRecord(body)) return fail(400, "bad-request")
    const { runId, finalTick, score } = body
    if (typeof runId !== "string" || !UUID.test(runId)) return fail(400, "bad-request")
    if (!isWhole(finalTick, Number.MAX_SAFE_INTEGER)) return fail(400, "bad-request")
    if (!isWhole(score, Number.MAX_SAFE_INTEGER)) return fail(400, "bad-request")

    const key = { p_user: ctx.playerId, p_run: runId }
    const load = async () => (await ctx.db.rpc("get_run", key)) as StoredRun | null
    const run = await load()
    if (run === null) return fail(404, "no-such-run")

    const answer = async (final: StoredRun): Promise<Reply> => ({
        status: 200,
        body: { run: outcome(final), progress: publicProgress(await progressOf(ctx)) }
    })
    const reject = async (reason: string): Promise<Reply> => {
        await ctx.db.rpc("reject_run", { ...key, p_reason: reason, p_claimed: score })
        return answer((await load())!)
    }

    if (run.status !== "started") return answer(run)
    if (run.expired) return reject("expired")
    if (run.rulesVersion !== ctx.rulesVersion) return reject("outdated")
    const log = parseLog(body.log, run.crops)
    if (log === null) return reject("bad-log")
    if (tooSoon(run, finalTick)) return reject("too-soon")
    if (!(await ctx.db.rpc("begin_check", { ...key, p_max: MAX_CHECKS }))) {
        return reject("check-failed")
    }
    const table = Object.fromEntries(run.crops.map((id) => [id, CROPS[id]]))
    const checked = verifyRun(run.seed, run.config, log, finalTick, table, score)
    if (!checked.ok) return reject(checked.error)

    const { state } = checked
    const xp = run.board === null ? {} : runXp(state, checked.score) // null: a typed seed
    // Another run or a level-up may save in between; then read the progress again and retry.
    for (let i = 0; i < SAVE_TRIES; i++) {
        const progress = await progressOf(ctx)
        const crops = { ...progress.crops }
        for (const [id, amount] of Object.entries(xp)) {
            crops[id] = addXp(crops[id] ?? START_PROGRESS, amount)
        }
        const saved = await ctx.db.rpc("accept_run", {
            ...key,
            p_score: checked.score,
            p_summary: {
                breakdown: scoreBreakdown(state),
                ordersFilled: state.ordersCompleted,
                ordersFailed: state.ordersFailed,
                bestCombo: state.bestCombo,
                upgrades: state.upgrades,
                cropsPlanted: countPlanted(log)
            },
            p_ticks: finalTick,
            p_crops: crops,
            p_version: progress.version
        })
        if (saved === "ok" || saved === "closed") return answer((await load())!)
    }
    return fail(503, "busy")
}

// Buys a crop's next level with meta currency.
const levelUp: Handler = async (ctx, body) => {
    if (!isRecord(body) || typeof body.cropId !== "string") return fail(400, "bad-request")
    const { cropId } = body
    if (!Object.prototype.hasOwnProperty.call(CROPS, cropId)) return fail(400, "bad-crops")
    for (let i = 0; i < SAVE_TRIES; i++) {
        const progress = await progressOf(ctx)
        const bought = buyLevel(progress.crops[cropId] ?? START_PROGRESS, progress.meta)
        if (bought === null) return fail(409, "cannot-level-up")
        const next = {
            meta: bought.meta,
            crops: { ...progress.crops, [cropId]: bought.progress }
        }
        const saved = await ctx.db.rpc("save_progress", {
            p_user: ctx.playerId,
            p_meta: next.meta,
            p_crops: next.crops,
            p_version: progress.version
        })
        if (saved === true) return { status: 200, body: { progress: next } }
    }
    return fail(503, "busy")
}

export { startRun, submitRun, levelUp, CROPS_PER_RUN, MAX_CHECKS }
export type { Db, Context, Handler, Reply }
