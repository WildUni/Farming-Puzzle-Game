// The handlers against the real migration, on an in-process Postgres (PGlite) with a small
// stand-in for Supabase's auth schema and roles.
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ALMANAC } from "../app/almanac"
import { PGlite } from "@electric-sql/pglite"
import { CROPS_PER_RUN, MAX_CHECKS, levelUp, startRun, submitRun } from "./handlers"
import type { Context, Db } from "./handlers"
import cropList from "../data/crops.json"
import { buildCropTable } from "../sim/plot"
import { applyAction, createGame, step } from "../sim/main"
import { finalScore } from "../sim/scoring"
import { START_META } from "../app/saves"
import { MAX_FEEDBACK } from "../app/online"
import { CROPS_TO_BRING } from "../render/format"
import type { Action, CropTable, GameConfig, GameState, LogEntry } from "../sim/types"

const MIGRATIONS = import.meta.glob<string>("../../supabase/migrations/*.sql", {
    query: "?raw",
    import: "default",
    eager: true
})
const PICKS = ["garlic", "carrot", "wheat"]
const RULES = "rules-1"

let pg: PGlite
const db: Db = {
    async rpc(name, args) {
        const keys = Object.keys(args)
        const list = keys.map((k, i) => `${k} => $${i + 1}`).join(", ")
        const values = keys.map((k) => {
            const v = args[k]
            return typeof v === "object" && v !== null && !Array.isArray(v) ? JSON.stringify(v) : v
        })
        // The Edge Functions' role: anything it isn't granted must fail here too.
        return pg.transaction(async (tx) => {
            await tx.exec("set local role service_role")
            const { rows } = await tx.query<{ r: unknown }>(
                `select public.${name}(${list}) as r`,
                values
            )
            return rows[0]?.r ?? null
        })
    }
}

function context(playerId: string, overrides: Partial<Context> = {}): Context {
    return { db, playerId, rulesVersion: RULES, randomSeed: () => 7, ...overrides }
}

async function addPlayer(guest = false): Promise<string> {
    const { rows } = await pg.query<{ id: string }>(
        "insert into auth.users (is_anonymous) values ($1) returning id",
        [guest]
    )
    return rows[0].id
}

// Runs SQL as a player's browser would: the role, and who they are.
async function asPlayer<T>(id: string | null, sql: string, args: unknown[] = []): Promise<T[]> {
    return pg.transaction(async (tx) => {
        await tx.query("select set_config('request.uid', $1, true)", [id ?? ""])
        await tx.exec(`set local role ${id === null ? "anon" : "authenticated"}`)
        return (await tx.query<T>(sql, args)).rows
    })
}

const setName = async (id: string, name: string) =>
    (await asPlayer<{ r: string }>(id, "select public.set_display_name($1) as r", [name]))[0].r

const board = (id: string | null, mode: string, kind: string, limit = 50) =>
    asPlayer<{ place: number; name: string; score: number; is_me: boolean }>(
        id,
        "select * from public.leaderboard($1, $2, $3)",
        [mode, kind, limit]
    )

// Plays a whole run: harvests, fills orders and plants what the first order wants.
function playOut(seed: number, config: GameConfig, cropIds: string[]) {
    const all = buildCropTable(cropList)
    const crops: CropTable = Object.fromEntries(cropIds.map((id) => [id, all[id]]))
    let state: GameState = createGame(seed, config)
    const log: LogEntry[] = []
    const act = (action: Action) => {
        const next = applyAction(state, action, crops)
        if (next === null) return false
        log.push({ tick: state.tick, action })
        state = next
        return true
    }
    while (state.status !== "ended") {
        if (state.upgradeOffer !== null) {
            const targets = [undefined, 0, 1, ...cropIds]
            const picked = state.upgradeOffer.some((card) =>
                targets.some((target) =>
                    act({
                        type: "chooseUpgrade",
                        upgradeId: card.id,
                        ...(target === undefined ? {} : { target })
                    })
                )
            )
            if (!picked) throw new Error("no pickable upgrade")
            continue
        }
        state.plots.forEach((p, plot) => {
            if (p.state === "ready") act({ type: "harvest", plot })
        })
        for (const o of [...state.orders]) act({ type: "deliver", orderId: o.id })
        if (state.upgradeOffer !== null) continue
        const want =
            state.orders[0] === undefined ? cropIds[0] : Object.keys(state.orders[0].required)[0]
        state.plots.forEach((p, plot) => {
            if (p.state === "empty") act({ type: "plant", plot, cropId: want })
        })
        state = step(state, crops)
    }
    return { log, finalTick: state.tick, score: finalScore(state), state }
}

type Started = {
    runId: string
    seed: number
    config: GameConfig
    crops: string[]
    board: string | null
}

async function start(id: string, extra: Record<string, unknown> = {}, ctx = context(id)) {
    const request = {
        mode: "timed",
        standard: false,
        crops: PICKS,
        powerUps: [],
        rulesVersion: RULES,
        ...extra
    }
    return startRun(ctx, request)
}

async function started(id: string, extra: Record<string, unknown> = {}, seed = 7) {
    const reply = await start(id, extra, context(id, { randomSeed: () => seed }))
    expect(reply.status).toBe(200)
    return reply.body as Started
}

// Makes the run look as if it started an hour ago, so it isn't "too soon".
const age = (runId: string) =>
    pg.query("update public.runs set started_at = now() - interval '1 hour' where id = $1", [runId])

async function finish(id: string, run: Started, change: Record<string, unknown> = {}) {
    const { log, finalTick, score } = playOut(run.seed, run.config, run.crops)
    await age(run.runId)
    const reply = await submitRun(context(id), {
        runId: run.runId,
        log,
        finalTick,
        score,
        ...change
    })
    return { reply, score }
}

const resultOf = (reply: { body: Record<string, unknown> }) =>
    reply.body.run as { status: string; score: number | null; board: string; reason: string | null }

beforeAll(async () => {
    pg = new PGlite()
    await pg.exec(`
        create role anon; create role authenticated; create role service_role bypassrls;
        create schema auth;
        create table auth.users (
            id uuid primary key default gen_random_uuid(),
            is_anonymous boolean not null default false,
            created_at timestamptz not null default now()
        );
        create function auth.uid() returns uuid language sql stable as
            $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
        grant usage on schema auth, public to anon, authenticated, service_role;
        grant execute on function auth.uid() to anon, authenticated, service_role;
        -- As on older Supabase projects, where new objects are open to every role.
        alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
        alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    `)
    for (const file of Object.keys(MIGRATIONS).sort()) await pg.exec(MIGRATIONS[file])
}, 60_000)

afterAll(() => pg.close())

describe("startRun", () => {
    it("hands out a seed and the config, in crop table order", async () => {
        const id = await addPlayer()
        const run = await started(id, { crops: ["wheat", "garlic", "carrot"] }, 99)
        expect(run).toMatchObject({ seed: 99, crops: PICKS, board: "standard" })
        expect(run.config).toEqual({
            mode: "timed",
            standard: false,
            allowPowerUps: true,
            allowEvents: true,
            cropLevels: { garlic: 1, carrot: 1, wheat: 1 },
            startPowerUps: []
        })
        expect(CROPS_PER_RUN).toBe(CROPS_TO_BRING)
    })

    it("ranks on Buffed with pre-loaded power-ups or a levelled crop it brings", async () => {
        const id = await addPlayer()
        expect((await started(id, { powerUps: ["coinBag"] })).board).toBe("boosted")
        await db.rpc("get_progress", { p_user: id })
        const crops = { carrot: { level: 2, xp: 0 }, pumpkin: { level: 5, xp: 0 } }
        await db.rpc("save_progress", { p_user: id, p_meta: 0, p_crops: crops, p_version: 0 })
        expect((await started(id)).board).toBe("boosted")
        expect((await started(id, { standard: true })).board).toBe("standard")
        const mine = await started(id, { crops: ["garlic", "carrot", "wheat"] })
        expect(mine.config.cropLevels).toEqual({ garlic: 1, carrot: 2, wheat: 1 })
    })

    it("gives a typed seed no board", async () => {
        const id = await addPlayer()
        expect(await started(id, { seed: 123 })).toMatchObject({ seed: 123, board: null })
    })

    it("refuses bad requests and old rules", async () => {
        const id = await addPlayer()
        const refused: [Record<string, unknown>, number][] = [
            [{ rulesVersion: "old" }, 409],
            [{ mode: "puzzle" }, 400],
            [{ standard: "no" }, 400],
            [{ seed: -1 }, 400],
            [{ crops: ["garlic", "carrot"] }, 400],
            [{ crops: ["garlic", "garlic", "carrot"] }, 400],
            [{ crops: ["garlic", "carrot", "constructor"] }, 400],
            [{ powerUps: ["nope"] }, 400],
            [{ mode: "survival", powerUps: ["comboFreeze"] }, 400],
            [{ powerUps: Array(4).fill("coinBag") }, 400],
            [{ standard: true, powerUps: ["coinBag"] }, 400]
        ]
        for (const [extra, status] of refused) {
            expect((await start(id, extra)).status, JSON.stringify(extra)).toBe(status)
        }
        expect((await startRun(context(id), null)).status).toBe(400)
    })

    it("allows 60 runs an hour", async () => {
        const id = await addPlayer()
        for (let i = 0; i < 60; i++) await started(id)
        expect((await start(id)).status).toBe(429)
    })
})

describe("submitRun", () => {
    it("accepts honest runs in both modes, pays XP once and answers a retry the same", async () => {
        for (const mode of ["timed", "survival"]) {
            const id = await addPlayer()
            const run = await started(id, { mode })
            const { reply, score } = await finish(id, run)
            expect(resultOf(reply)).toEqual({
                status: "accepted",
                score,
                board: "standard",
                reason: null
            })
            const progress = reply.body.progress as { crops: Record<string, { xp: number }> }
            expect(Object.keys(progress.crops).length).toBeGreaterThan(0)
            const again = await finish(id, run)
            expect(again.reply).toEqual(reply)
        }
    })

    it("rejects a changed score, log, length or seed, and pays nothing", async () => {
        const changes: [Record<string, unknown>, string][] = [
            [{ score: 999_999 }, "score-mismatch"],
            [{ log: [] }, "score-mismatch"],
            [{ finalTick: 100 }, "bad-tick"],
            [{ finalTick: 72_001 }, "too-soon"],
            [
                { log: [{ tick: 0, action: { type: "plant", plot: 0, cropId: "constructor" } }] },
                "bad-log"
            ],
            [{ log: "x" }, "bad-log"]
        ]
        for (const [change, reason] of changes) {
            const id = await addPlayer()
            const { reply } = await finish(id, await started(id), change)
            expect(resultOf(reply)).toMatchObject({ status: "rejected", reason, score: null })
            expect(reply.body.progress).toEqual({ meta: START_META, crops: {} })
            expect(await board(id, "timed", "standard")).not.toContainEqual(
                expect.objectContaining({ is_me: true })
            )
        }
    })

    it("pays no XP for a typed seed", async () => {
        const id = await addPlayer()
        const { reply, score } = await finish(id, await started(id, { seed: 123 }))
        expect(resultOf(reply)).toMatchObject({ status: "accepted", score, board: null })
        expect(reply.body.progress).toEqual({ meta: START_META, crops: {} })
    })

    it("gives up on a run whose check never finishes", async () => {
        const id = await addPlayer()
        const run = await started(id)
        const check = (who: string) =>
            db.rpc("begin_check", { p_user: who, p_run: run.runId, p_max: MAX_CHECKS })
        expect(await check(await addPlayer())).toBe(false) // not their run
        for (let i = 0; i < MAX_CHECKS; i++) expect(await check(id)).toBe(true)
        const { reply } = await finish(id, run)
        expect(resultOf(reply)).toMatchObject({ status: "rejected", reason: "check-failed" })
        expect((await finish(id, run)).reply).toEqual(reply)
    })

    it("rejects a run that arrives before its own length has passed", async () => {
        const id = await addPlayer()
        const run = await started(id)
        const { log, finalTick, score } = playOut(run.seed, run.config, run.crops)
        const reply = await submitRun(context(id), { runId: run.runId, log, finalTick, score })
        expect(resultOf(reply).reason).toBe("too-soon")
    })

    it("rejects expired runs and runs from older rules", async () => {
        const id = await addPlayer()
        const old = await started(id)
        await pg.query("update public.runs set expires_at = now() - interval '1 s' where id = $1", [
            old.runId
        ])
        expect(resultOf((await finish(id, old)).reply).reason).toBe("expired")
        const run = await started(id)
        await age(run.runId)
        const reply = await submitRun(context(id, { rulesVersion: "rules-2" }), {
            runId: run.runId,
            log: [],
            finalTick: 1,
            score: 0
        })
        expect(resultOf(reply).reason).toBe("outdated")
    })

    it("doesn't find another player's run, and refuses a malformed request", async () => {
        const run = await started(await addPlayer())
        const other = await addPlayer()
        const { reply } = await finish(other, run)
        expect(reply.status).toBe(404)
        for (const bad of [{ runId: "x" }, { finalTick: 1.5 }, { score: -1 }]) {
            expect((await finish(other, run, bad)).reply.status).toBe(400)
        }
    })

    it("keeps both runs' XP when the progress changes in between", async () => {
        const id = await addPlayer()
        const run = await started(id)
        let raced = false
        const racing: Db = {
            async rpc(name, args) {
                if (name === "accept_run" && !raced) {
                    raced = true
                    expect((await levelUp(context(id), { cropId: "pumpkin" })).status).toBe(200)
                }
                return db.rpc(name, args)
            }
        }
        const { log, finalTick, score } = playOut(run.seed, run.config, run.crops)
        await age(run.runId)
        const ctx = context(id, { db: racing })
        const reply = await submitRun(ctx, { runId: run.runId, log, finalTick, score })
        const progress = reply.body.progress as { crops: Record<string, { level: number }> }
        expect(resultOf(reply).status).toBe("accepted")
        expect(progress.crops.pumpkin.level).toBe(2)
        expect(Object.keys(progress.crops).length).toBeGreaterThan(1)
    })
})

describe("levelUp", () => {
    it("buys levels until the meta currency runs out", async () => {
        const id = await addPlayer()
        const first = await levelUp(context(id), { cropId: "carrot" })
        expect(first.body.progress).toEqual({
            meta: START_META - 100,
            crops: { carrot: { level: 2, xp: 0 } }
        })
        let last = first
        for (let i = 0; i < 9 && last.status === 200; i++) {
            last = await levelUp(context(id), { cropId: "carrot" })
        }
        expect(last).toEqual({ status: 409, body: { error: "cannot-level-up" } })
        expect((await levelUp(context(id), { cropId: "constructor" })).status).toBe(400)
    })
})

describe("names and leaderboards", () => {
    it("takes a name from accounts only, checked and unique whatever the case", async () => {
        const id = await addPlayer()
        expect(await setName(await addPlayer(true), "Guesty")).toBe("guest")
        expect(await setName(id, "  Farmer   Jo ")).toBe("ok")
        expect(await setName(await addPlayer(), "farmer jo")).toBe("taken")
        for (const bad of ["ab", "x".repeat(17), "<b>hi</b>", "-dash", ""]) {
            expect(await setName(id, bad)).toBe("invalid")
        }
        expect(await setName(id, "Ad_Min 1")).toBe("blocked")
        expect(await setName(id, "Farmer Jo2")).toBe("ok")
        const [{ r }] = await asPlayer<{ r: unknown }>(id, "select public.my_profile() as r")
        expect(r).toEqual({
            name: "Farmer Jo2",
            guest: false,
            meta: START_META,
            crops: {},
            seen: []
        })
    })

    it("shows each named account's best run, the caller's own row past the limit", async () => {
        const ids: string[] = []
        const insert = (id: string, score: number, kind: string | null = "boosted") =>
            pg.query(
                `insert into public.runs (user_id, mode, board, status, seed, config, crops,
                    rules_version, score, submitted_at)
                 values ($1, 'survival', $2, 'accepted', 1, '{}', '{}', 'x', $3, clock_timestamp())`,
                [id, kind, score]
            )
        for (let i = 0; i < 5; i++) {
            ids.push(await addPlayer())
            await setName(ids[i], `Player ${i}`)
            await insert(ids[i], 100 * i)
            await insert(ids[i], 50)
        }
        await insert(ids[0], 9999, null) // a typed seed ranks nowhere
        await insert(ids[1], 9999, "standard") // another board
        await insert(await addPlayer(), 9999) // no name yet
        const guest = await addPlayer(true)
        await insert(guest, 9999)
        await setName(ids[4], "Player 4")
        await pg.query("update public.profiles set banned = true where user_id = $1", [ids[3]])

        const rows = await board(ids[0], "survival", "boosted", 2)
        expect(rows.map((r) => [Number(r.place), r.name, Number(r.score), r.is_me])).toEqual([
            [1, "Player 4", 400, false],
            [2, "Player 2", 200, false],
            [4, "Player 0", 50, true]
        ])
        expect(await board(null, "survival", "boosted", 2)).toHaveLength(2)
    })
})

describe("almanac", () => {
    const add = (id: string, keys: (string | null)[]) =>
        asPlayer(id, `select public.add_discoveries($1)`, [keys])
    const seen = async (id: string) => {
        const sql = "select public.my_profile() as r"
        return (await asPlayer<{ r: { seen: string[] } }>(id, sql))[0].r.seen
    }

    it("collects each player's keys, once each", async () => {
        const [id, other] = [await addPlayer(), await addPlayer(true)]
        await add(id, ["event:frost", "upgrade:bigTips"])
        await add(id, ["event:frost", "powerup:coinBag"])
        await add(id, [])
        expect(await seen(id)).toEqual(["event:frost", "powerup:coinBag", "upgrade:bigTips"])
        expect(await seen(other)).toEqual([])
    })

    it("takes every key the game has, and refuses anything else", async () => {
        const id = await addPlayer()
        const all = ALMANAC.flatMap((g) => g.entries.map((e) => e.key))
        await add(id, all)
        expect(await seen(id)).toHaveLength(all.length)
        for (const bad of ["frost", "event:", "event:<b>", "event:" + "x".repeat(41), null]) {
            await expect(add(id, [bad]), String(bad)).rejects.toThrow(/bad keys/)
        }
        await expect(add(id, Array(201).fill("event:frost"))).rejects.toThrow(/bad keys/)
    })
})

describe("run history", () => {
    type History = {
        stats: Record<string, Record<string, unknown>>
        runs: Record<string, unknown>[]
    }
    const history = async (id: string) =>
        (await asPlayer<{ r: History }>(id, "select public.my_history() as r"))[0].r

    // An accepted run that started `ago` minutes ago.
    const insert = (
        id: string,
        ago: number,
        score: number,
        more: { mode?: string; standard?: boolean; ticks?: number; summary?: object } = {}
    ) =>
        pg.query(
            `insert into public.runs (user_id, mode, status, seed, config, crops, rules_version,
                score, ticks, summary, started_at, submitted_at)
             values ($1, $2, 'accepted', 1, $3, '{}', 'x', $4, $5, $6,
                now() - make_interval(mins => $7), now())`,
            [
                id,
                more.mode ?? "survival",
                JSON.stringify({ standard: more.standard ?? false }),
                score,
                more.ticks ?? 100,
                JSON.stringify(more.summary ?? {}),
                ago
            ]
        )

    it("is empty for a new player and leaves out unfinished and rejected runs", async () => {
        const id = await addPlayer()
        await started(id)
        await finish(id, await started(id), { score: 999_999 })
        expect(await history(id)).toEqual({ stats: {}, runs: [] })
    })

    it("shows a real run as it was played", async () => {
        const id = await addPlayer(true)
        const run = await started(id)
        await finish(id, run)
        const { log, finalTick, score, state } = playOut(run.seed, run.config, run.crops)
        const { stats, runs } = await history(id)
        expect(runs).toEqual([
            {
                mode: "timed",
                standard: false,
                score,
                ticks: finalTick,
                filled: state.ordersCompleted,
                playedAt: expect.any(String),
                newBest: true
            }
        ])
        expect(Number.isNaN(Date.parse(runs[0].playedAt as string))).toBe(false)
        const planted = log.flatMap(({ action }) => (action.type === "plant" ? action.cropId : []))
        expect(planted).toContain(stats.timed.crop)
        expect(state.upgrades.map((u) => u.id)).toContain(stats.timed.upgrade)
        expect(stats).toEqual({
            timed: {
                runs: 1,
                best: score,
                filled: state.ordersCompleted,
                failed: state.ordersFailed,
                longestTicks: finalTick,
                bestCombo: state.bestCombo,
                crop: stats.timed.crop,
                upgrade: stats.timed.upgrade
            }
        })
    })

    it("adds up each mode, and only the caller's runs", async () => {
        const id = await addPlayer()
        const summary = (planted: object, upgrades: string[], bestCombo: number) => ({
            ordersFilled: 3,
            ordersFailed: 1,
            bestCombo,
            cropsPlanted: planted,
            upgrades: upgrades.map((u) => ({ id: u }))
        })
        await insert(id, 30, 10, {
            ticks: 500,
            summary: summary({ carrot: 5, garlic: 4 }, ["a", "b"], 2)
        })
        await insert(id, 20, 40, { ticks: 300, summary: summary({ garlic: 4 }, ["b"], 6) })
        await insert(id, 10, 7, { mode: "timed" })
        await insert(await addPlayer(), 5, 9999)
        const { stats, runs } = await history(id)
        expect(stats.survival).toEqual({
            runs: 2,
            best: 40,
            filled: 6,
            failed: 2,
            longestTicks: 500,
            bestCombo: 6,
            crop: "garlic",
            upgrade: "b"
        })
        expect(stats.timed).toMatchObject({ runs: 1, best: 7, crop: null, upgrade: null })
        expect(runs.map((r) => r.score)).toEqual([7, 40, 10])
    })

    it("marks each new best of a mode and kind; a tie or 0 isn't one", async () => {
        const id = await addPlayer()
        await insert(id, 60, 0)
        await insert(id, 50, 10)
        await insert(id, 40, 10)
        await insert(id, 30, 5, { standard: true })
        await insert(id, 20, 8, { mode: "timed" })
        await insert(id, 10, 12)
        const { runs } = await history(id)
        expect(runs.map((r) => [r.score, r.newBest])).toEqual([
            [12, true],
            [8, true],
            [5, true],
            [10, false],
            [10, true],
            [0, false]
        ])
    })

    it("lists the latest 50 of each mode, and counts them all", async () => {
        const id = await addPlayer()
        for (let i = 0; i < 52; i++) await insert(id, i, 100 + i)
        await insert(id, 500, 1, { mode: "timed" })
        const { stats, runs } = await history(id)
        expect(stats.survival.runs).toBe(52)
        expect(runs).toHaveLength(51)
        expect(runs[0].score).toBe(100)
        expect(runs[50]).toMatchObject({ mode: "timed" })
    })
})

describe("feedback", () => {
    const send = async (id: string, text: string) => {
        const quoted = text.replace(/'/g, "''")
        const [{ r }] = await asPlayer<{ r: string }>(
            id,
            `select public.send_feedback('${quoted}') as r`
        )
        return r
    }

    it("saves a trimmed message, from guests too, up to 5 a day each", async () => {
        const [guest, other] = [await addPlayer(true), await addPlayer()]
        expect(await send(guest, "  It's fun!\n")).toBe("ok")
        const { rows } = await pg.query("select message from public.feedback where user_id = $1", [
            guest
        ])
        expect(rows).toEqual([{ message: "It's fun!" }])
        for (let i = 0; i < 4; i++) expect(await send(guest, `More ${i}`)).toBe("ok")
        expect(await send(guest, "One too many")).toBe("limited")
        expect(await send(other, "Hello")).toBe("ok")
        await pg.query("update public.feedback set created_at = now() - interval '2 days'")
        expect(await send(guest, "Next day")).toBe("ok")
    })

    it("refuses empty and overlong messages", async () => {
        const id = await addPlayer()
        await expect(send(id, " \n ")).rejects.toThrow(/bad message/)
        await expect(send(id, "x".repeat(MAX_FEEDBACK + 1))).rejects.toThrow(/bad message/)
        expect(await send(id, "x".repeat(MAX_FEEDBACK))).toBe("ok")
    })
})

describe("access", () => {
    it("keeps players out of the tables and the server's functions", async () => {
        const id = await addPlayer()
        for (const who of [id, null]) {
            for (const table of [
                "runs",
                "profiles",
                "player_progress",
                "blocked_words",
                "feedback"
            ]) {
                await expect(asPlayer(who, `select * from public.${table}`)).rejects.toThrow(
                    /permission denied/
                )
            }
            for (const call of [
                `get_progress('${id}')`,
                `save_progress('${id}', 999999, '{}', 0)`,
                `create_run('${id}', 'timed', 'standard', 1, '{}', '{}', 'x')`,
                `get_run('${id}', '${id}')`,
                `begin_check('${id}', '${id}', 3)`,
                `reject_run('${id}', '${id}', 'x', 1)`,
                `accept_run('${id}', '${id}', 1, '{}', 1, '{}', 0)`,
                "delete_stale_guests(0)"
            ]) {
                await expect(asPlayer(who, `select public.${call}`), call).rejects.toThrow(
                    /permission denied/
                )
            }
        }
        for (const own of [
            "my_profile()",
            "my_history()",
            "add_discoveries('{}')",
            "send_feedback('hi')"
        ]) {
            await expect(asPlayer(null, `select public.${own}`)).rejects.toThrow(/permission/)
        }
    })

    it("deletes an account with everything about it", async () => {
        const id = await addPlayer()
        await setName(id, "Leaving Soon")
        await started(id)
        await asPlayer(id, "select public.send_feedback('Bye')")
        await asPlayer(id, "select public.delete_my_account()")
        for (const table of ["runs", "profiles", "player_progress", "feedback"]) {
            const { rows } = await pg.query(`select 1 from public.${table} where user_id = $1`, [
                id
            ])
            expect(rows).toHaveLength(0)
        }
        const [{ r }] = await asPlayer<{ r: unknown }>(id, "select public.my_profile() as r")
        expect(r).toBeNull()
    })

    it("cleans up only guests who stopped playing", async () => {
        const old = "update auth.users set created_at = now() - interval '100 days' where id = $1"
        const [idle, active, account] = [
            await addPlayer(true),
            await addPlayer(true),
            await addPlayer()
        ]
        for (const id of [idle, active, account]) await pg.query(old, [id])
        await started(active)
        await pg.query("select public.delete_stale_guests(90)")
        const { rows } = await pg.query<{ id: string }>(
            "select id from auth.users where id = any($1)",
            [[idle, active, account]]
        )
        expect(rows.map((r) => r.id).sort()).toEqual([active, account].sort())
    })
})
