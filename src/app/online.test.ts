import { describe, expect, it } from "vitest"
import { START_PROGRESS, levelUpCost } from "../sim/crop_levels"
import type { SupabaseClient } from "@supabase/supabase-js"
import { LINKED_KEY, LOGIN_MS, MAX_TRIES, Online, PENDING_KEY } from "./online"

const RUN = { log: [], finalTick: 10, score: 5 }
const PROGRESS = { meta: 7, crops: { carrot: { level: 2, xp: 3 } } }
const GUEST = { "farming-puzzle-game/guest": "1" } // chose to play as a guest before
const REQUEST = { mode: "timed" as const, standard: false, crops: [], powerUps: [] }

// A stand-in for Supabase: `replies` maps a function to its status and body, null for no
// connection.
function setup(stored: Record<string, string> = {}) {
    const data = new Map(Object.entries(stored))
    const server = {
        up: true,
        session: null as { user: { id: string } } | null,
        guests: 0,
        guest: true,
        emailTaken: false,
        gone: false,
        loginError: null as object | null,
        otpError: null as object | null,
        updateError: null as object | null,
        updates: [] as object[],
        otpTypes: [] as string[],
        google: [] as string[],
        onHistory: async () => {},
        onLevelUp: async () => true,
        meta: 1250,
        seen: [] as string[],
        feedback: [] as string[],
        feedbackReply: "ok",
        discoverError: null as object | null,
        emit: (() => {}) as (event: string) => void,
        calls: [] as [string, Record<string, unknown>][],
        replies: {} as Record<string, { status: number; body: unknown } | null>
    }
    const clock = { now: 1_000_000 }
    const down = { data: null, error: { message: "network" } }
    const client = {
        auth: {
            getSession: async () => ({ data: { session: server.session }, error: null }),
            signInAnonymously: async () => {
                if (!server.up) return { data: { user: null }, error: { message: "network" } }
                server.session = { user: { id: `guest-${++server.guests}` } }
                server.gone = false
                server.guest = true
                return { data: server.session, error: null }
            },
            onAuthStateChange: (fn: (event: string) => void) => void (server.emit = fn),
            updateUser: async (update: object) => {
                server.updates.push(update)
                const taken = server.emailTaken ? { code: "email_exists", status: 422 } : null
                return { error: "email" in update ? taken : server.updateError }
            },
            signUp: async () => ({
                data: { user: { identities: server.emailTaken ? [] : [{}] } },
                error: null
            }),
            signInWithPassword: async () => {
                if (server.loginError) return { data: { user: null }, error: server.loginError }
                server.guest = false
                server.session = { user: { id: "account" } }
                return { data: server.session, error: null }
            },
            signInWithOtp: async () => ({ error: server.otpError }),
            signInWithOAuth: async () => {
                server.google.push("log in")
                return { error: null }
            },
            linkIdentity: async () => {
                server.google.push("link")
                return { error: null }
            },
            verifyOtp: async ({ token, type }: { token: string; type: string }) => {
                server.otpTypes.push(type)
                if (token !== "123456") return { data: { user: null }, error: {} }
                server.guest = false
                server.session = { user: { id: "account" } }
                return { data: server.session, error: null }
            },
            refreshSession: async () => ({}),
            signOut: async () => {
                server.session = null
                return {}
            }
        },
        rpc: async (name: string, args?: { p_keys?: string[]; p_message?: string }) => {
            if (!server.up) return down
            if (name === "my_history") {
                await server.onHistory()
                return { data: { stats: {}, runs: [] }, error: null }
            }
            if (name === "add_discoveries") {
                if (server.discoverError) return { data: null, error: server.discoverError }
                server.seen = [...new Set([...server.seen, ...args!.p_keys!])]
                return { data: null, error: null }
            }
            if (name === "send_feedback") {
                server.feedback.push(args!.p_message!)
                return { data: server.feedbackReply, error: null }
            }
            if (name !== "my_profile") return { data: null, error: null }
            const { guest, meta, seen } = server
            const profile = { name: null, guest, meta, crops: {}, seen }
            return { data: server.gone ? null : profile, error: null }
        },
        functions: {
            invoke: async (name: string, { body }: { body: Record<string, unknown> }) => {
                server.calls.push([name, body])
                const ok = name === "level-up" ? await server.onLevelUp() : true
                const reply = server.up && ok ? (server.replies[name] ?? null) : null
                if (reply === null) return { data: null, error: { message: "network" } }
                if (reply.status === 200) return { data: reply.body, error: null }
                const context = new Response(JSON.stringify(reply.body), { status: reply.status })
                return { data: null, error: { context } }
            }
        }
    }
    const make = () =>
        new Online({
            connect: async () => client as unknown as SupabaseClient,
            store: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) },
            rulesVersion: "r1",
            now: () => clock.now
        })
    const pending = () =>
        JSON.parse(data.get(PENDING_KEY) ?? "[]") as { runId: string; tries?: number }[]
    return { server, data, clock, make, pending, online: make() }
}

const accepted = {
    status: 200,
    body: {
        run: { status: "accepted", score: 5, board: "standard", reason: null },
        progress: PROGRESS
    }
}

describe("connecting", () => {
    it("waits for the player to choose before making a guest", async () => {
        const { online, server } = setup()
        expect(online.status).toBe("connecting")
        expect(await online.connect()).toBe(false)
        expect(online.status).toBe("signed-out")
        expect(server.guests).toBe(0)
        expect(await online.playAsGuest()).toBe(true)
        expect(online.status).toBe("ready")
    })

    it("makes one guest, however often it is asked, and links the device", async () => {
        const { online, server, data } = setup(GUEST)
        expect(online.linked).toBe(false)
        expect(await Promise.all([online.connect(), online.connect()])).toEqual([true, true])
        await online.connect()
        expect(server.guests).toBe(1)
        expect(online.profile?.guest).toBe(true)
        expect(data.get(LINKED_KEY)).toBe("1")
    })

    it("fails soft with no connection and works on a later try", async () => {
        const { online, server } = setup()
        await online.connect()
        server.up = false
        expect(await online.playAsGuest()).toBe(false)
        expect(online.status).toBe("offline")
        expect(await online.connect()).toBe(false)
        expect(await online.startRun(REQUEST)).toBeNull()
        server.up = true
        expect(await online.connect()).toBe(true)
    })

    it("signs out when the stored account is gone", async () => {
        const { online, server } = setup()
        server.session = { user: { id: "deleted" } }
        server.gone = true
        expect(await online.connect()).toBe(false)
        expect(online.status).toBe("signed-out")
        expect(server.session).toBeNull()
    })

    it("stays linked offline after a reload", async () => {
        const { online, make } = setup(GUEST)
        await online.connect()
        expect(make().linked).toBe(true)
    })
})

describe("runs", () => {
    it("sends the rules version, and plays offline when refused", async () => {
        const { online, server } = setup(GUEST)
        server.replies["start-run"] = { status: 200, body: { runId: "a" } }
        expect(await online.startRun(REQUEST)).toEqual({ runId: "a" })
        expect(server.calls[0][1]).toMatchObject({ mode: "timed", rulesVersion: "r1" })
        server.replies["start-run"] = { status: 409, body: { error: "outdated" } }
        expect(await online.startRun(REQUEST)).toBeNull()
    })

    it("submits a run, applies the progress and tells the listeners", async () => {
        const { online, server, pending } = setup(GUEST)
        await online.connect()
        let changes = 0
        online.onChange(() => changes++)
        server.replies["submit-run"] = accepted
        expect(await online.submitRun({ runId: "a", ...RUN })).toEqual(accepted.body.run)
        expect(online.profile).toMatchObject(PROGRESS)
        expect(changes).toBe(1)
        expect(pending()).toEqual([])
    })

    it("keeps a run it can't send, and sends it after a reload", async () => {
        const { online, server, make, pending } = setup(GUEST)
        await online.connect()
        for (const reply of [null, { status: 500, body: {} }, { status: 401, body: {} }]) {
            server.replies["submit-run"] = reply
            expect(await online.submitRun({ runId: "a", ...RUN })).toBeNull()
        }
        expect(pending().every((r) => r.runId === "a")).toBe(true)
        server.replies["submit-run"] = accepted
        await make().connect()
        await new Promise((r) => setTimeout(r, 10))
        expect(pending()).toEqual([])
    })

    it("sends the other runs when one fails, and gives up on that one in the end", async () => {
        const waiting = ["a", "b"].map((runId) => ({ runId, playerId: "guest-1", ...RUN }))
        const { online, server, make, pending } = setup(GUEST)
        await online.connect()
        const sent = () => server.calls.filter(([name]) => name === "submit-run").length
        for (const { runId } of waiting) {
            server.replies["submit-run"] = { status: 546, body: {} }
            expect(await online.submitRun({ runId, ...RUN })).toBeNull()
        }
        // The first run failed twice, the second once, so the second now goes first.
        expect(pending().map((r) => [r.runId, r.tries])).toEqual([
            ["a", 2],
            ["b", 1]
        ])
        server.calls.length = 0
        server.replies["submit-run"] = accepted
        await online.submitRun({ runId: "c", ...RUN })
        expect(server.calls.map(([, body]) => body.runId)).toEqual(["c", "b", "a"])
        expect(pending()).toEqual([])

        server.replies["submit-run"] = { status: 500, body: {} }
        const before = sent()
        await online.submitRun({ runId: "d", ...RUN })
        while (pending().length > 0 && sent() - before < 20) {
            await make().connect() // as after a reload
            await new Promise((r) => setTimeout(r, 10))
        }
        expect(sent() - before).toBe(MAX_TRIES)
        expect(pending()).toEqual([])
    })

    it("drops a run the server will never take, and carries on with the next", async () => {
        const { online, server, pending } = setup(GUEST)
        await online.connect()
        server.replies["submit-run"] = { status: 404, body: { error: "no-such-run" } }
        const outcome = await online.submitRun({ runId: "a", ...RUN })
        expect(outcome).toMatchObject({ status: "rejected", reason: "no-such-run" })
        expect(pending()).toEqual([])
    })

    it("doesn't send another player's waiting runs", async () => {
        const waiting = JSON.stringify([{ runId: "a", playerId: "someone", ...RUN }])
        const { online, server, pending } = setup({ ...GUEST, [PENDING_KEY]: waiting })
        await online.connect()
        await new Promise((r) => setTimeout(r, 10))
        expect(server.calls).toEqual([])
        expect(pending()).toHaveLength(1)
    })

    it("survives junk in storage", () => {
        expect(() => setup({ [PENDING_KEY]: "{oops" })).not.toThrow()
    })
})

describe("levelUp", () => {
    it("reports short, offline and ok", async () => {
        const { online, server } = setup(GUEST)
        expect(await online.levelUp("carrot")).toBe("offline")
        server.replies["level-up"] = { status: 409, body: {} }
        expect(await online.levelUp("carrot")).toBe("short")
        server.replies["level-up"] = { status: 200, body: { progress: PROGRESS } }
        expect(await online.levelUp("carrot")).toBe("ok")
        expect(online.profile?.meta).toBe(7)
    })

    // A server that answers level-ups only when told to, counting what it has sold.
    const slowServer = async () => {
        const made = setup(GUEST)
        await made.online.connect()
        const cost = levelUpCost(START_PROGRESS)!
        const answers: ((ok: boolean) => void)[] = []
        made.server.onLevelUp = () => new Promise((resolve) => answers.push(resolve))
        const progress = (level: number) => ({
            status: 200,
            body: { progress: { meta: 1250 - cost, crops: { carrot: { level, xp: 0 } } } }
        })
        return { ...made, cost, answers, progress }
    }
    const tick = () => new Promise((r) => setTimeout(r, 0))

    it("shows the new level before the server answers", async () => {
        const { online, server, cost, answers, progress } = await slowServer()
        const done = online.levelUp("carrot")
        expect(online.profile?.crops.carrot).toEqual({ level: 2, xp: 0 })
        expect(online.profile?.meta).toBe(1250 - cost)
        server.replies["level-up"] = progress(2)
        await tick()
        answers[0](true)
        expect(await done).toBe("ok")
        expect(online.profile?.crops.carrot.level).toBe(2)
    })

    it("sends quick taps one at a time and never shows a level twice or drops one", async () => {
        const { online, server, answers, progress } = await slowServer()
        const levels: number[] = []
        online.onChange(() => levels.push(online.profile?.crops.carrot?.level ?? 1))
        const both = Promise.all([online.levelUp("carrot"), online.levelUp("carrot")])
        expect(online.profile?.crops.carrot.level).toBe(3)
        await tick()
        expect(answers).toHaveLength(1)
        server.replies["level-up"] = progress(2)
        answers[0](true)
        await tick()
        expect(answers).toHaveLength(2)
        expect(online.profile?.crops.carrot.level).toBe(3)
        server.replies["level-up"] = progress(3)
        answers[1](true)
        expect(await both).toEqual(["ok", "ok"])
        expect(levels).toEqual([2, 3, 3, 3])
    })

    it("takes the level back when the server can't be reached", async () => {
        const { online, answers } = await slowServer()
        const done = online.levelUp("carrot")
        await tick()
        answers[0](false)
        expect(await done).toBe("offline")
        expect(online.profile).toMatchObject({ meta: 1250, crops: {} })
    })

    it("doesn't ask the server when the player can't pay", async () => {
        const { online, server } = setup(GUEST)
        server.meta = 0
        await online.connect()
        expect(await online.levelUp("carrot")).toBe("short")
        expect(server.calls).toEqual([])
    })

    it("starts a run only after a level-up on its way", async () => {
        const { online, server, answers, progress } = await slowServer()
        server.replies["level-up"] = progress(2)
        void online.levelUp("carrot")
        const run = online.startRun({
            mode: "timed",
            standard: false,
            crops: ["carrot"],
            powerUps: []
        })
        await tick()
        expect(server.calls.map(([name]) => name)).toEqual(["level-up"])
        answers[0](true)
        await run
        expect(server.calls.map(([name]) => name)).toEqual(["level-up", "start-run"])
    })
})

describe("almanac", () => {
    it("adds what a run showed, here and on the server", async () => {
        const { online, server } = setup(GUEST)
        await online.connect()
        online.discover(["event:frost"])
        expect(online.profile?.seen).toEqual(["event:frost"])
        await new Promise((r) => setTimeout(r, 0))
        expect(server.seen).toEqual(["event:frost"])
    })

    it("keeps what couldn't be sent and sends it on the next connection", async () => {
        const { online, server, make } = setup(GUEST)
        await online.connect()
        server.discoverError = { message: "no such function" }
        online.discover(["event:frost"])
        await new Promise((r) => setTimeout(r, 0))
        expect(server.seen).toEqual([])
        server.discoverError = null
        const again = make()
        await again.connect()
        expect(again.profile?.seen).toEqual(["event:frost"])
        await new Promise((r) => setTimeout(r, 0))
        expect(server.seen).toEqual(["event:frost"])
    })

    it("gives what was found before a guest could be made to that guest", async () => {
        const { online, server } = setup(GUEST)
        server.up = false
        await online.connect()
        online.discover(["event:crows"])
        server.up = true
        await online.connect()
        expect(online.profile?.seen).toEqual(["event:crows"])
    })
})

describe("accounts", () => {
    it("signs up a new player: code, then password", async () => {
        const { online, server } = setup()
        await online.connect()
        expect(await online.signUp("a@b.co", "password1")).toBe("ok")
        expect(await online.verifyCode("a@b.co", "000000", "sign-up")).toBe(false)
        expect(online.status).toBe("signed-out")
        expect(await online.verifyCode("a@b.co", "123456", "sign-up")).toBe(true)
        expect(await online.setPassword("password1")).toBe("ok")
        expect(online.profile).toMatchObject({ guest: false, name: null })
        expect(server.guests).toBe(0)
        expect(server.otpTypes).toEqual(["email", "email"])
    })

    it("adds the address to a guest, keeping the player", async () => {
        const { online, server } = setup()
        await online.playAsGuest()
        expect(await online.signUp("a@b.co", "password1")).toBe("ok")
        expect(server.updates).toEqual([{ email: "a@b.co" }])
        await online.verifyCode("a@b.co", "123456", "link")
        expect(server.otpTypes).toEqual(["email_change"])
    })

    it("says when an address is taken, for a guest and for a new player", async () => {
        const { online, server } = setup()
        await online.connect()
        server.emailTaken = true
        expect(await online.signUp("a@b.co", "password1")).toBe("taken")
        await online.playAsGuest()
        expect(await online.signUp("a@b.co", "password1")).toBe("taken")
    })

    it("logs in, and says why it can't", async () => {
        const { online, server } = setup()
        await online.playAsGuest()
        for (const [error, result] of [
            [{ code: "invalid_credentials", status: 400 }, "wrong"],
            [{ code: "email_not_confirmed", status: 400 }, "unverified"],
            [{ code: "over_request_rate_limit", status: 429 }, "limited"],
            [{ name: "AuthRetryableFetchError", status: 0 }, "offline"],
            [{ code: "something_new", status: 500 }, "failed"]
        ] as const) {
            server.loginError = error
            expect(await online.logIn("a@b.co", "password1")).toBe(result)
            expect(online.profile?.guest).toBe(true)
        }
        server.loginError = null
        expect(await online.logIn("a@b.co", "password1")).toBe("ok")
        expect(online.profile?.guest).toBe(false)
    })

    it("doesn't tell whether a forgotten password's address has an account", async () => {
        const { online, server } = setup()
        await online.connect()
        server.otpError = { code: "otp_disabled", status: 422 }
        expect(await online.sendReset("a@b.co")).toBe("ok")
        server.otpError = { code: "over_email_send_rate_limit", status: 429 }
        expect(await online.sendReset("a@b.co")).toBe("limited")
    })

    it("accepts the same password again after a reset", async () => {
        const { online, server } = setup()
        await online.connect()
        server.updateError = { code: "same_password", status: 422 }
        expect(await online.setPassword("password1")).toBe("ok")
        server.updateError = { code: "weak_password", status: 422 }
        expect(await online.setPassword("password1")).toBe("weak")
    })

    it("adds Google to a guest, or logs in with it", async () => {
        const { online, server } = setup()
        await online.connect()
        await online.goToGoogle()
        await online.playAsGuest()
        await online.goToGoogle()
        await online.goToGoogle(true)
        expect(server.google).toEqual(["log in", "link", "log in"])
    })
})

describe("logins", () => {
    const loggedIn = async (stored = {}) => {
        const game = setup(stored)
        await game.online.logIn("a@b.co", "password1")
        return game
    }

    it("removes the login when logging out, and makes no guest by itself", async () => {
        const { online, server, make } = await loggedIn()
        await online.logOut()
        expect(server.session).toBeNull()
        expect(online).toMatchObject({ status: "signed-out", profile: null })
        const reloaded = make()
        expect(await reloaded.connect()).toBe(false)
        expect(reloaded.status).toBe("signed-out")
        expect(server.guests).toBe(0)
    })

    it("ends an hour after the game was last open", async () => {
        const { server, clock, make } = await loggedIn()
        clock.now += LOGIN_MS
        expect(await make().connect()).toBe(true)
        clock.now += LOGIN_MS + 1
        const late = make()
        expect(await late.connect()).toBe(false)
        expect(late.status).toBe("signed-out")
        expect(server.session).toBeNull()
    })

    it("stays while the game is open, unless the device slept", async () => {
        const { online, clock } = await loggedIn()
        for (let i = 0; i < 5; i++) {
            clock.now += LOGIN_MS / 2
            online.touch()
        }
        expect(online.status).toBe("ready")
        clock.now += LOGIN_MS + 1
        online.touch()
        await new Promise((r) => setTimeout(r, 0))
        expect(online.status).toBe("signed-out")
    })

    it("never ends for a guest", async () => {
        const { online, clock, make } = setup()
        await online.playAsGuest()
        clock.now += 100 * LOGIN_MS
        online.touch()
        const later = make()
        expect(await later.connect()).toBe(true)
        expect(later.profile?.guest).toBe(true)
    })

    it("follows a log out in another tab", async () => {
        const { online, server } = await loggedIn()
        server.emit("SIGNED_OUT")
        expect(online.status).toBe("signed-out")
    })

    it("keeps a run finished after the login ended for the player who started it", async () => {
        const { online, server, pending } = await loggedIn()
        server.replies["start-run"] = { status: 200, body: { runId: "a" } }
        await online.startRun(REQUEST)
        await online.logOut()
        expect(await online.submitRun({ runId: "a", ...RUN })).toBeNull()
        await online.playAsGuest()
        expect(pending()).toMatchObject([{ runId: "a", playerId: "account" }])
        server.replies["submit-run"] = accepted
        await online.logIn("a@b.co", "password1")
        await new Promise((r) => setTimeout(r, 10))
        expect(pending()).toEqual([])
    })
})

describe("run history", () => {
    it("loads the player's stats and runs, or null without a connection", async () => {
        const { online, server } = setup(GUEST)
        expect(await online.history()).toEqual({ stats: {}, runs: [] })
        server.up = false
        expect(await online.history()).toBeNull()
    })

    it("drops an answer for a player who logged out meanwhile", async () => {
        const { online, server } = setup(GUEST)
        await online.connect()
        server.onHistory = () => online.logOut()
        expect(await online.history()).toBeNull()
    })
})

describe("feedback", () => {
    it("is sent as the player, and says when the day's limit is reached", async () => {
        const { server, online } = setup(GUEST)
        await online.connect()
        expect(await online.sendFeedback("Nice farm")).toBe("ok")
        expect(server.feedback).toEqual(["Nice farm"])
        server.feedbackReply = "limited"
        expect(await online.sendFeedback("Again")).toBe("limited")
        expect(server.guests).toBe(1)
    })

    it("makes a signed-out player a guest first", async () => {
        const { server, online } = setup()
        await online.connect()
        expect(online.status).toBe("signed-out")
        expect(await online.sendFeedback("Hi")).toBe("ok")
        expect(server.guests).toBe(1)
        expect(online.profile?.guest).toBe(true)
    })

    it("reports when the server can't be reached", async () => {
        const { server, online } = setup(GUEST)
        server.up = false
        expect(await online.sendFeedback("Hi")).toBe("offline")
        expect(server.feedback).toEqual([])
    })
})
