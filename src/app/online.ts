// The online side of the game: the player's account, checked runs and leaderboards, on Supabase.
// No Phaser here. Everything fails soft: with no connection the game plays on, and finished runs
// wait on the device until they can be sent. See specs/online.md.
import type { SupabaseClient } from "@supabase/supabase-js"
import type { GameConfig, LogEntry } from "../sim/types"
import type { CropProgress } from "../sim/crop_levels"
import type { RankBoard } from "../sim/submission"
import type { KeyValueStore } from "./saves"

type OnlineProfile = {
    name: string | null
    guest: boolean
    meta: number
    crops: Record<string, CropProgress>
}
type RunRequest = {
    mode: "survival" | "timed"
    standard: boolean
    crops: string[]
    powerUps: string[]
    seed?: number // only when the player typed one
}
// A run the server started: what to play, and the id to send the result under.
type RunTicket = {
    runId: string
    seed: number
    config: GameConfig
    crops: string[]
    board: RankBoard | null
}
type FinishedRun = { runId: string; log: LogEntry[]; finalTick: number; score: number }
type RunOutcome = {
    status: "accepted" | "rejected"
    score: number | null
    board: RankBoard | null
    reason: string | null
}
type LeaderboardRow = { place: number; name: string; score: number; isMe: boolean }
type CodeKind = "email" | "email_change" // signing in to an account, or adding one to a guest
type NameResult = "ok" | "guest" | "invalid" | "blocked" | "taken" | "offline"

type Options = {
    connect: () => Promise<SupabaseClient>
    store: KeyValueStore | null
    rulesVersion: string
    captcha?: () => Promise<string | undefined>
}

const PENDING_KEY = "farming-puzzle-game/pending-runs"
const LINKED_KEY = "farming-puzzle-game/linked"
const MAX_PENDING = 20
const START_TIMEOUT_MS = 5000

type Pending = FinishedRun & { playerId: string }

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
    return new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), ms)
        promise.then(resolve, () => resolve(null)).finally(() => clearTimeout(timer))
    })
}

class Online {
    profile: OnlineProfile | null = null
    private client: SupabaseClient | null = null
    private playerId: string | null = null
    private listeners = new Set<() => void>()
    private pending: Pending[]
    private connecting: Promise<boolean> | null = null
    private flushing: Promise<void> | null = null

    constructor(private options: Options) {
        this.pending = this.readPending()
    }

    // True once this device has had an online player: from then on the server owns crop levels
    // and meta currency, so a run it didn't start earns nothing.
    get linked(): boolean {
        if (this.profile !== null) return true
        try {
            return this.options.store?.getItem(LINKED_KEY) === "1"
        } catch {
            return false
        }
    }

    // Calls `fn` whenever the profile changes. Returns the function that stops it.
    onChange(fn: () => void): () => void {
        this.listeners.add(fn)
        return () => this.listeners.delete(fn)
    }

    // Signs in with the stored session, or as a new guest, then loads the profile and sends any
    // waiting runs. False when the server can't be reached; calling it again retries.
    connect(): Promise<boolean> {
        if (this.playerId !== null && this.profile !== null) return Promise.resolve(true)
        this.connecting ??= this.signIn()
            .catch(() => false)
            .finally(() => (this.connecting = null))
        return this.connecting
    }

    private async signIn(): Promise<boolean> {
        this.client ??= await this.options.connect()
        const { auth } = this.client
        const { data, error } = await auth.getSession()
        if (error) return false
        let user = data.session?.user ?? null
        if (user === null) {
            const captchaToken = await this.options.captcha?.()
            const guest = await auth.signInAnonymously({ options: { captchaToken } })
            if (guest.error) return false
            user = guest.data.user
        }
        if (user === null) return false
        this.playerId = user.id
        if (!(await this.loadProfile())) return false
        void this.flush()
        return true
    }

    private async loadProfile(): Promise<boolean> {
        const { data, error } = await this.client!.rpc("my_profile")
        if (error) return false
        if (data === null) {
            // The account is gone: drop its session, so the next connect makes a new guest.
            this.playerId = null
            await this.client!.auth.signOut({ scope: "local" })
            return false
        }
        this.setProfile(data as OnlineProfile)
        return true
    }

    private setProfile(profile: OnlineProfile | null): void {
        this.profile = profile
        if (profile !== null) this.write(LINKED_KEY, "1")
        for (const fn of [...this.listeners]) fn()
    }

    // An Edge Function's reply: its status and body, or null when it couldn't be reached.
    private async call(
        name: string,
        body: object
    ): Promise<{ status: number; body: Record<string, unknown> } | null> {
        if (!(await this.connect())) return null
        const { data, error } = await this.client!.functions.invoke(name, { body })
        if (!error) return { status: 200, body: data }
        const response = (error as { context?: unknown }).context
        if (typeof Response === "undefined" || !(response instanceof Response)) return null
        return { status: response.status, body: await response.json().catch(() => ({})) }
    }

    // Asks the server to start a run. null when it can't or won't (offline, slow, an old copy
    // of the game): the run is then played on this device only.
    async startRun(request: RunRequest): Promise<RunTicket | null> {
        const body = { ...request, rulesVersion: this.options.rulesVersion }
        const reply = await withTimeout(this.call("start-run", body), START_TIMEOUT_MS)
        return reply?.status === 200 ? (reply.body as RunTicket) : null
    }

    // Keeps a finished run on the device and tries to send it. The outcome, or null while it
    // is still waiting.
    async submitRun(run: FinishedRun): Promise<RunOutcome | null> {
        if (this.playerId === null) return null
        this.pending = [...this.pending, { ...run, playerId: this.playerId }].slice(-MAX_PENDING)
        this.writePending()
        const outcomes = new Map<string, RunOutcome>()
        // A flush already under way may have started before this run was added.
        await this.flushing
        await this.flush(outcomes)
        return outcomes.get(run.runId) ?? null
    }

    // Sends this player's waiting runs, oldest first, stopping at the first that can't be sent.
    private flush(outcomes = new Map<string, RunOutcome>()): Promise<void> {
        this.flushing ??= this.sendPending(outcomes)
            .catch(() => {})
            .finally(() => (this.flushing = null))
        return this.flushing
    }

    private async sendPending(outcomes: Map<string, RunOutcome>): Promise<void> {
        const playerId = this.playerId
        for (const run of this.pending.filter((r) => r.playerId === playerId)) {
            const { runId, log, finalTick, score } = run
            const reply = await this.call("submit-run", { runId, log, finalTick, score })
            // Kept for later: no connection, signed out, or trouble on the server.
            if (reply === null || reply.status === 401 || reply.status >= 500) return
            this.pending = this.pending.filter((r) => r.runId !== runId)
            this.writePending()
            if (reply.status !== 200) {
                const reason = String(reply.body.error ?? "refused")
                outcomes.set(runId, { status: "rejected", score: null, board: null, reason })
                continue
            }
            outcomes.set(runId, reply.body.run as RunOutcome)
            if (this.playerId === playerId) this.applyProgress(reply.body.progress)
        }
    }

    private applyProgress(progress: unknown): void {
        if (this.profile === null) return
        const { meta, crops } = progress as Pick<OnlineProfile, "meta" | "crops">
        this.setProfile({ ...this.profile, meta, crops })
    }

    // Buys a crop's next level on the server: "ok", "short" (not enough, or maxed) or "offline".
    async levelUp(cropId: string): Promise<"ok" | "short" | "offline"> {
        const reply = await this.call("level-up", { cropId })
        if (reply?.status === 409) return "short"
        if (reply?.status !== 200) return "offline"
        this.applyProgress(reply.body.progress)
        return "ok"
    }

    // A board's top 50 and the player's own row, or null when it can't be loaded.
    async leaderboard(mode: string, board: RankBoard): Promise<LeaderboardRow[] | null> {
        if (!(await this.connect())) return null
        const { data, error } = await this.client!.rpc("leaderboard", {
            p_mode: mode,
            p_board: board
        })
        if (error) return null
        return (data as { place: number; name: string; score: number; is_me: boolean }[]).map(
            ({ is_me, ...row }) => ({ ...row, isMe: is_me })
        )
    }

    // Emails a one-time code. A guest's new address keeps their progress ("email_change"); an
    // address that already has an account signs in to that one instead ("email").
    async sendCode(email: string): Promise<CodeKind | null> {
        if (!(await this.connect())) return null
        const { auth } = this.client!
        if (this.profile!.guest) {
            const { error } = await auth.updateUser({ email })
            if (!error) return "email_change"
            if (error.code !== "email_exists") return null
        }
        const captchaToken = await this.options.captcha?.()
        const { error } = await auth.signInWithOtp({
            email,
            options: { shouldCreateUser: false, captchaToken }
        })
        return error ? null : "email"
    }

    async verifyCode(email: string, token: string, kind: CodeKind): Promise<boolean> {
        if (this.client === null) return false
        const { data, error } = await this.client.auth.verifyOtp({ email, token, type: kind })
        if (error || !data.user) return false
        // The old token still says the player is a guest.
        await this.client.auth.refreshSession()
        this.playerId = data.user.id
        await this.loadProfile()
        void this.flush()
        return true
    }

    async setName(name: string): Promise<NameResult> {
        if (!(await this.connect())) return "offline"
        const { data, error } = await this.client!.rpc("set_display_name", { p_name: name })
        if (error) return "offline"
        if (data === "ok") await this.loadProfile()
        return data as NameResult
    }

    // Signs out on this device and carries on as a new guest.
    async signOut(): Promise<void> {
        if (this.client === null) return
        await this.client.auth.signOut({ scope: "local" })
        this.playerId = null
        this.setProfile(null)
        await this.connect()
    }

    async deleteAccount(): Promise<boolean> {
        if (!(await this.connect())) return false
        const { error } = await this.client!.rpc("delete_my_account")
        if (error) return false
        this.pending = this.pending.filter((r) => r.playerId !== this.playerId)
        this.writePending()
        await this.signOut()
        return true
    }

    private readPending(): Pending[] {
        try {
            const raw: unknown = JSON.parse(this.options.store?.getItem(PENDING_KEY) ?? "[]")
            if (!Array.isArray(raw)) return []
            return raw.filter(
                (r) => typeof r?.runId === "string" && typeof r?.playerId === "string"
            )
        } catch {
            return []
        }
    }

    private writePending(): void {
        this.write(PENDING_KEY, JSON.stringify(this.pending))
    }

    // Storage may be blocked or full; the values in memory still hold for this session.
    private write(key: string, value: string): void {
        try {
            this.options.store?.setItem(key, value)
        } catch {
            // Nothing to do.
        }
    }
}

export { Online, PENDING_KEY, LINKED_KEY }
export type { OnlineProfile, RunRequest, RunTicket, FinishedRun, RunOutcome, LeaderboardRow }
export type { CodeKind, NameResult }
