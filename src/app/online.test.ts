import { describe, expect, it } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"
import { LINKED_KEY, Online, PENDING_KEY } from "./online"

const RUN = { log: [], finalTick: 10, score: 5 }
const PROGRESS = { meta: 7, crops: { carrot: { level: 2, xp: 3 } } }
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
        calls: [] as [string, Record<string, unknown>][],
        replies: {} as Record<string, { status: number; body: unknown } | null>
    }
    const down = { data: null, error: { message: "network" } }
    const client = {
        auth: {
            getSession: async () => ({ data: { session: server.session }, error: null }),
            signInAnonymously: async () => {
                if (!server.up) return { data: { user: null }, error: { message: "network" } }
                server.session = { user: { id: `guest-${++server.guests}` } }
                server.gone = false
                return { data: server.session, error: null }
            },
            updateUser: async () => ({
                error: server.emailTaken ? { code: "email_exists" } : null
            }),
            signInWithOtp: async () => ({ error: null }),
            verifyOtp: async ({ token }: { token: string }) => {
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
        rpc: async (name: string) => {
            if (!server.up) return down
            if (name !== "my_profile") return { data: null, error: null }
            const profile = { name: null, guest: server.guest, meta: 1250, crops: {} }
            return { data: server.gone ? null : profile, error: null }
        },
        functions: {
            invoke: async (name: string, { body }: { body: Record<string, unknown> }) => {
                server.calls.push([name, body])
                const reply = server.up ? (server.replies[name] ?? null) : null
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
            rulesVersion: "r1"
        })
    const pending = () => JSON.parse(data.get(PENDING_KEY) ?? "[]") as { runId: string }[]
    return { server, data, make, pending, online: make() }
}

const accepted = {
    status: 200,
    body: {
        run: { status: "accepted", score: 5, board: "standard", reason: null },
        progress: PROGRESS
    }
}

describe("connecting", () => {
    it("makes one guest, however often it is asked, and links the device", async () => {
        const { online, server, data } = setup()
        expect(online.linked).toBe(false)
        expect(await Promise.all([online.connect(), online.connect()])).toEqual([true, true])
        await online.connect()
        expect(server.guests).toBe(1)
        expect(online.profile?.guest).toBe(true)
        expect(data.get(LINKED_KEY)).toBe("1")
    })

    it("fails soft with no connection and works on a later try", async () => {
        const { online, server } = setup()
        server.up = false
        expect(await online.connect()).toBe(false)
        expect(await online.startRun(REQUEST)).toBeNull()
        server.up = true
        expect(await online.connect()).toBe(true)
    })

    it("starts over as a guest when the stored account is gone", async () => {
        const { online, server } = setup()
        server.session = { user: { id: "deleted" } }
        server.gone = true
        expect(await online.connect()).toBe(false)
        expect(await online.connect()).toBe(true)
        expect(server.guests).toBe(1)
    })

    it("stays linked offline after a reload", async () => {
        const { online, make } = setup()
        await online.connect()
        expect(make().linked).toBe(true)
    })
})

describe("runs", () => {
    it("sends the rules version, and plays offline when refused", async () => {
        const { online, server } = setup()
        server.replies["start-run"] = { status: 200, body: { runId: "a" } }
        expect(await online.startRun(REQUEST)).toEqual({ runId: "a" })
        expect(server.calls[0][1]).toMatchObject({ mode: "timed", rulesVersion: "r1" })
        server.replies["start-run"] = { status: 409, body: { error: "outdated" } }
        expect(await online.startRun(REQUEST)).toBeNull()
    })

    it("submits a run, applies the progress and tells the listeners", async () => {
        const { online, server, pending } = setup()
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
        const { online, server, make, pending } = setup()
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

    it("drops a run the server will never take, and carries on with the next", async () => {
        const { online, server, pending } = setup()
        await online.connect()
        server.replies["submit-run"] = { status: 404, body: { error: "no-such-run" } }
        const outcome = await online.submitRun({ runId: "a", ...RUN })
        expect(outcome).toMatchObject({ status: "rejected", reason: "no-such-run" })
        expect(pending()).toEqual([])
    })

    it("doesn't send another player's waiting runs", async () => {
        const waiting = JSON.stringify([{ runId: "a", playerId: "someone", ...RUN }])
        const { online, server, pending } = setup({ [PENDING_KEY]: waiting })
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
        const { online, server } = setup()
        expect(await online.levelUp("carrot")).toBe("offline")
        server.replies["level-up"] = { status: 409, body: {} }
        expect(await online.levelUp("carrot")).toBe("short")
        server.replies["level-up"] = { status: 200, body: { progress: PROGRESS } }
        expect(await online.levelUp("carrot")).toBe("ok")
        expect(online.profile?.meta).toBe(7)
    })
})

describe("accounts", () => {
    it("adds an email to a guest, or signs in when it has an account", async () => {
        const { online, server } = setup()
        expect(await online.sendCode("a@b.co")).toBe("email_change")
        server.emailTaken = true
        expect(await online.sendCode("a@b.co")).toBe("email")
        expect(await online.verifyCode("a@b.co", "000000", "email")).toBe(false)
        expect(await online.verifyCode("a@b.co", "123456", "email")).toBe(true)
        expect(online.profile?.guest).toBe(false)
    })

    it("becomes a new guest after signing out", async () => {
        const { online, server } = setup()
        await online.connect()
        server.guest = true
        await online.signOut()
        expect(server.guests).toBe(2)
        expect(online.profile).not.toBeNull()
    })
})
