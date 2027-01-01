// The online side of the game: the player's account, checked runs and leaderboards, on Supabase.
// No Phaser here. Everything fails soft: with no connection the game plays on, and finished runs
// wait on the device until they can be sent. See specs/online.md.
import type { SupabaseClient } from "@supabase/supabase-js"
import type { GameConfig, LogEntry } from "../sim/types"
import { START_PROGRESS, buyLevel } from "../sim/crop_levels"
import type { CropProgress } from "../sim/crop_levels"
import type { RankBoard } from "../sim/submission"
import type { KeyValueStore } from "./saves"

type OnlineProfile = {
    name: string | null
    guest: boolean
    meta: number
    crops: Record<string, CropProgress>
    seen: string[] // almanac keys (almanac.ts)
}
type Progress = Pick<OnlineProfile, "meta" | "crops">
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
// One checked run, for the Profile page's list.
type PlayedRun = {
    mode: "survival" | "timed"
    standard: boolean
    score: number
    ticks: number
    filled: number // orders
    playedAt: string // ISO time it started
    newBest: boolean // beat every earlier run of its mode and kind
}
// Totals over all of a mode's checked runs. The crop planted and the upgrade held most often
// are null when there were none.
type ModeStats = {
    runs: number
    best: number
    filled: number
    failed: number
    longestTicks: number
    bestCombo: number
    crop: string | null
    upgrade: string | null
}
// A mode never played has no stats. `runs` is the latest 50 of each mode, newest first.
type RunHistory = { stats: Partial<Record<PlayedRun["mode"], ModeStats>>; runs: PlayedRun[] }
type LeaderboardRow = { place: number; name: string; score: number; isMe: boolean }
// What an emailed code is for: a new account's address, adding one to a guest, or a forgotten
// password.
type CodeKind = "sign-up" | "link" | "reset"
type AuthResult =
    | "ok"
    | "taken" // the address already has an account
    | "wrong" // email or password
    | "unverified" // signed up, but never typed the code
    | "weak" // the password
    | "invalid" // the address
    | "limited" // too many tries or emails
    | "offline"
    | "failed"
// signed-out: the player has to log in or choose to play as a guest.
type OnlineStatus = "connecting" | "offline" | "signed-out" | "ready"
type FeedbackResult = "ok" | "limited" | "offline"
type NameResult = "ok" | "guest" | "invalid" | "blocked" | "taken" | "offline"

type Options = {
    connect: () => Promise<SupabaseClient>
    store: KeyValueStore | null
    rulesVersion: string
    captcha?: () => Promise<string | undefined>
    googleReady?: () => Promise<boolean> // is Google login switched on in the project?
    redirectTo?: () => string // where Google sends the player back to
    now?: () => number
}

const PENDING_KEY = "farming-puzzle-game/pending-runs"
const LINKED_KEY = "farming-puzzle-game/linked"
const GUEST_KEY = "farming-puzzle-game/guest" // "1" once the player chose to play as a guest
const SEEN_KEY = "farming-puzzle-game/last-seen" // when a logged-in player last had the game open
const LOGIN_MS = 60 * 60 * 1000 // how long a login lasts after that
const SEEN_PENDING_KEY = "farming-puzzle-game/discoveries" // player id -> keys not sent yet
const MAX_PENDING = 20
const MAX_TRIES = 8 // server errors a waiting run survives; the server itself gives up sooner
const MAX_FEEDBACK = 1000 // characters; the feedback table checks it too
const START_TIMEOUT_MS = 5000
const LEVEL_TIMEOUT_MS = 15_000

type Pending = FinishedRun & { playerId: string; tries?: number } // tries: that ended in a server error

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
    return new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), ms)
        promise.then(resolve, () => resolve(null)).finally(() => clearTimeout(timer))
    })
}

const OTP_TYPES = { "sign-up": "email", link: "email_change", reset: "email" } as const

function authResult(error: { code?: string; status?: number; name?: string } | null): AuthResult {
    if (error === null) return "ok"
    switch (error.code) {
        case "email_exists":
        case "user_already_exists":
            return "taken"
        case "invalid_credentials":
            return "wrong"
        case "email_not_confirmed":
            return "unverified"
        case "weak_password":
            return "weak"
        case "email_address_invalid":
        case "email_address_not_authorized":
        case "validation_failed":
            return "invalid"
    }
    if (error.status === 429) return "limited"
    return error.name === "AuthRetryableFetchError" ? "offline" : "failed"
}

class Online {
    status: OnlineStatus = "connecting"
    profile: OnlineProfile | null = null
    google = false // can the Google button be shown?
    private client: SupabaseClient | null = null
    private playerId: string | null = null
    private listeners = new Set<() => void>()
    private pending: Pending[]
    private owners = new Map<string, string>() // run id -> the player who started it
    private connecting: Promise<boolean> | null = null
    private flushing: Promise<void> | null = null
    private confirmed: Progress | null = null // the server's last word on meta and crops
    private buying: string[] = [] // crops levelled up on screen, not yet by the server
    private levelQueue: Promise<unknown> = Promise.resolve()
    private lastHistory: RunHistory | null = null

    constructor(private options: Options) {
        this.pending = this.readPending()
    }

    // True once this device has had an online player: from then on the server owns crop levels
    // and meta currency, so a run it didn't start earns nothing.
    get linked(): boolean {
        return this.profile !== null || this.read(LINKED_KEY) === "1"
    }

    // Calls `fn` whenever the profile or status changes. Returns the function that stops it.
    onChange(fn: () => void): () => void {
        this.listeners.add(fn)
        return () => this.listeners.delete(fn)
    }

    // Picks up the stored login, or makes a guest for a player who chose that, then loads the
    // profile and sends any waiting runs. False when signed out or when the server can't be
    // reached (see `status`); calling it again retries.
    connect(): Promise<boolean> {
        if (this.playerId !== null && this.profile !== null) return Promise.resolve(true)
        this.connecting ??= this.resume()
            .catch(() => false)
            .then((ok) => {
                // Signed out stays so, unless the player chose a guest that couldn't be made yet.
                const waiting = this.read(GUEST_KEY) === "1"
                if (!ok && (waiting || this.status !== "signed-out")) this.set("offline", null)
                return ok
            })
            .finally(() => (this.connecting = null))
        return this.connecting
    }

    private async getClient(): Promise<SupabaseClient> {
        if (this.client !== null) return this.client
        const client = await this.options.connect()
        if (this.client !== null) return this.client
        this.client = client
        // Logged out in another tab, or the server ended the login.
        client.auth.onAuthStateChange((event) => {
            if (event === "SIGNED_OUT" && this.playerId !== null) this.forget()
        })
        return client
    }

    private async resume(): Promise<boolean> {
        const { auth } = await this.getClient()
        const google = withTimeout(this.options.googleReady?.() ?? Promise.resolve(false), 5000)
        const { data, error } = await auth.getSession()
        this.google = (await google) ?? false
        if (this.expired()) {
            await this.logOut()
            return false
        }
        if (error) return false
        const user = data.session?.user ?? (await this.newGuest())
        if (user === null) return false
        return this.enter(user.id)
    }

    // A new guest, if the player chose to play as one.
    private async newGuest(): Promise<{ id: string } | null> {
        if (this.read(GUEST_KEY) !== "1") {
            this.forget()
            return null
        }
        const captchaToken = await this.options.captcha?.()
        const { data } = await this.client!.auth.signInAnonymously({ options: { captchaToken } })
        return data.user
    }

    private async enter(playerId: string): Promise<boolean> {
        if (this.playerId !== playerId) {
            this.profile = null
            this.clearPlayer()
        }
        this.playerId = playerId
        if (!(await this.loadProfile())) {
            if (this.profile === null && this.status !== "signed-out") this.set("offline", null)
            return false
        }
        void this.flush()
        void this.sendDiscoveries()
        return true
    }

    private async loadProfile(): Promise<boolean> {
        const { data, error } = await this.client!.rpc("my_profile")
        if (error) return false
        if (data === null) {
            await this.logOut() // the account is gone
            return false
        }
        const profile = data as OnlineProfile
        profile.seen = [...new Set([...(profile.seen ?? []), ...this.claimDiscoveries()])]
        this.confirmed = { meta: profile.meta, crops: profile.crops }
        this.write(LINKED_KEY, "1")
        // Guests can't log back in, so only accounts are timed.
        this.write(SEEN_KEY, profile.guest ? "" : String(this.now()))
        if (!profile.guest) this.write(GUEST_KEY, "")
        this.set("ready", { ...profile, ...this.withBuying(this.confirmed) })
        return true
    }

    private set(status: OnlineStatus, profile: OnlineProfile | null): void {
        this.status = status
        this.profile = profile
        for (const fn of [...this.listeners]) fn()
    }

    private now(): number {
        return this.options.now?.() ?? Date.now()
    }

    // True when a logged-in player last had the game open over an hour ago.
    private expired(): boolean {
        const seen = Number(this.read(SEEN_KEY) ?? "")
        return seen > 0 && this.now() - seen > LOGIN_MS
    }

    // Call it regularly while the game is open: keeps the login alive, or ends it when the
    // device was asleep for too long.
    touch(): void {
        if (!this.read(SEEN_KEY)) return
        if (this.expired()) void this.logOut()
        else this.write(SEEN_KEY, String(this.now()))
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
        const reply = await withTimeout(
            // After any level-up on its way, so the run gets the levels shown.
            this.levelQueue.then(() => this.call("start-run", body)),
            START_TIMEOUT_MS
        )
        if (reply?.status !== 200) return null
        const ticket = reply.body as RunTicket
        if (this.playerId !== null) this.owners.set(ticket.runId, this.playerId)
        return ticket
    }

    // Keeps a finished run on the device and tries to send it. The outcome, or null while it
    // is still waiting. A login that ended during the run doesn't lose it: it is sent when that
    // player logs in again.
    async submitRun(run: FinishedRun): Promise<RunOutcome | null> {
        const playerId = this.owners.get(run.runId) ?? this.playerId
        if (playerId === null) return null
        this.pending = [...this.pending, { ...run, playerId }].slice(-MAX_PENDING)
        this.writePending()
        const outcomes = new Map<string, RunOutcome>()
        // A flush already under way may have started before this run was added.
        await this.flushing
        await this.flush(outcomes)
        return outcomes.get(run.runId) ?? null
    }

    // Sends this player's waiting runs, oldest first, but the ones the server had trouble with
    // after the others, so one bad run can't hold them up. Stops when the server can't be reached.
    private flush(outcomes = new Map<string, RunOutcome>()): Promise<void> {
        this.flushing ??= this.sendPending(outcomes)
            .catch(() => {})
            .finally(() => (this.flushing = null))
        return this.flushing
    }

    private async sendPending(outcomes: Map<string, RunOutcome>): Promise<void> {
        const playerId = this.playerId
        const waiting = this.pending
            .filter((r) => r.playerId === playerId)
            .sort((a, b) => (a.tries ?? 0) - (b.tries ?? 0))
        for (const run of waiting) {
            if (this.playerId !== playerId) return
            const { runId, log, finalTick, score } = run
            const reply = await this.call("submit-run", { runId, log, finalTick, score })
            // Kept for later: no connection, or signed out.
            if (reply === null || reply.status === 401) return
            const tries = (run.tries ?? 0) + 1
            if (reply.status >= 500 && tries < MAX_TRIES) {
                this.pending = this.pending.map((r) => (r.runId === runId ? { ...r, tries } : r))
                this.writePending()
                continue
            }
            this.pending = this.pending.filter((r) => r.runId !== runId)
            this.writePending()
            if (reply.status !== 200) {
                const failed = reply.status >= 500
                const reason = failed ? "check-failed" : String(reply.body.error ?? "refused")
                outcomes.set(runId, { status: "rejected", score: null, board: null, reason })
                continue
            }
            outcomes.set(runId, reply.body.run as RunOutcome)
            if (this.playerId === playerId) this.applyProgress(reply.body.progress)
        }
    }

    private applyProgress(progress: unknown): void {
        if (this.profile === null) return
        const { meta, crops } = progress as Progress
        this.confirmed = { meta, crops }
        this.showProgress()
    }

    // The server's progress with the level-ups still on their way already bought.
    private withBuying(progress: Progress): Progress {
        return this.buying.reduce(({ meta, crops }, cropId) => {
            const bought = buyLevel(crops[cropId] ?? START_PROGRESS, meta)
            if (bought === null) return { meta, crops }
            return { meta: bought.meta, crops: { ...crops, [cropId]: bought.progress } }
        }, progress)
    }

    private showProgress(): void {
        if (this.profile === null || this.confirmed === null) return
        this.set("ready", { ...this.profile, ...this.withBuying(this.confirmed) })
    }

    // Buys a crop's next level: "ok", "short" (not enough, or maxed) or "offline". The profile
    // changes at once, before the server has answered, and goes back if it refuses or can't be
    // reached. Level-ups are sent one at a time, in order.
    async levelUp(cropId: string): Promise<"ok" | "short" | "offline"> {
        if (this.profile === null && !(await this.connect())) return "offline"
        const { meta, crops } = this.profile!
        if (buyLevel(crops[cropId] ?? START_PROGRESS, meta) === null) return "short"
        const playerId = this.playerId
        this.buying.push(cropId)
        this.showProgress()
        const sent = this.levelQueue.then(() => this.sendLevelUp(cropId, playerId))
        this.levelQueue = sent.catch(() => {})
        return sent
    }

    private async sendLevelUp(
        cropId: string,
        playerId: string | null
    ): Promise<"ok" | "short" | "offline"> {
        if (this.playerId !== playerId) return "offline"
        const reply = await withTimeout(this.call("level-up", { cropId }), LEVEL_TIMEOUT_MS)
        if (this.playerId !== playerId) return "offline"
        this.buying.shift()
        if (reply?.status === 200) {
            this.applyProgress(reply.body.progress)
            return "ok"
        }
        this.showProgress()
        // The reply may have been lost after the level was bought, or the profile was old.
        void this.loadProfile().catch(() => false)
        return reply?.status === 409 ? "short" : "offline"
    }

    // Adds to the player's almanac, at once here and as soon as possible on the server. Kept on
    // the device until then.
    discover(keys: string[]): void {
        if (keys.length === 0) return
        // Under "" while a guest hasn't been made yet; they go to whoever connects.
        const playerId = this.playerId ?? ""
        const waiting = this.readDiscoveries()
        waiting[playerId] = [...new Set([...(waiting[playerId] ?? []), ...keys])]
        this.write(SEEN_PENDING_KEY, JSON.stringify(waiting))
        if (this.profile === null) return
        const seen = [...new Set([...this.profile.seen, ...keys])]
        this.set("ready", { ...this.profile, seen })
        void this.sendDiscoveries()
    }

    private async sendDiscoveries(): Promise<void> {
        const { playerId, client } = this
        if (playerId === null || client === null) return
        const keys = this.readDiscoveries()[playerId] ?? []
        if (keys.length === 0) return
        const { error } = await client.rpc("add_discoveries", { p_keys: keys })
        if (error) return // tried again on the next discovery or connection
        const waiting = this.readDiscoveries()
        const left = (waiting[playerId] ?? []).filter((k) => !keys.includes(k))
        if (left.length > 0) waiting[playerId] = left
        else delete waiting[playerId]
        this.write(SEEN_PENDING_KEY, JSON.stringify(waiting))
    }

    // This player's keys not sent yet, with any found before there was a player.
    private claimDiscoveries(): string[] {
        const waiting = this.readDiscoveries()
        const { "": early, ...rest } = waiting
        const playerId = this.playerId!
        if (early === undefined) return waiting[playerId] ?? []
        rest[playerId] = [...new Set([...(rest[playerId] ?? []), ...early])]
        this.write(SEEN_PENDING_KEY, JSON.stringify(rest))
        return rest[playerId]
    }

    private readDiscoveries(): Record<string, string[]> {
        try {
            const raw: unknown = JSON.parse(this.read(SEEN_PENDING_KEY) ?? "{}")
            if (typeof raw !== "object" || raw === null) return {}
            return Object.fromEntries(Object.entries(raw).filter(([, v]) => Array.isArray(v)))
        } catch {
            return {}
        }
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

    // What history() last gave for this player, to show while it loads again.
    get knownHistory(): RunHistory | null {
        return this.lastHistory
    }

    // The player's stats and past runs, or null when they can't be loaded.
    async history(): Promise<RunHistory | null> {
        if (!(await this.connect())) return null
        const playerId = this.playerId
        const { data, error } = await this.client!.rpc("my_history")
        // Another player may have logged in meanwhile.
        if (error || this.playerId !== playerId) return null
        this.lastHistory = data as RunHistory
        return this.lastHistory
    }

    // Sends the creators a message. The server only takes one from a player, so someone signed
    // out becomes a guest.
    async sendFeedback(message: string): Promise<FeedbackResult> {
        const signedOut = this.status === "signed-out"
        if (!(await (signedOut ? this.playAsGuest() : this.connect()))) return "offline"
        const { data, error } = await this.client!.rpc("send_feedback", { p_message: message })
        return error ? "offline" : (data as FeedbackResult)
    }

    // Plays without an account. Offline, the guest is made on the next connection.
    async playAsGuest(): Promise<boolean> {
        this.write(GUEST_KEY, "1")
        return this.connect()
    }

    // Emails a code to a new account's address (then verifyCode, then setPassword). A guest
    // keeps their player id, and with it their progress.
    async signUp(email: string, password: string): Promise<AuthResult> {
        const { auth } = await this.getClient()
        if (this.profile?.guest) return authResult((await auth.updateUser({ email })).error)
        const captchaToken = await this.options.captcha?.()
        const { data, error } = await auth.signUp({ email, password, options: { captchaToken } })
        // Supabase answers a taken address with a made-up user that has no identities.
        if (!error && data.user?.identities?.length === 0) return "taken"
        return authResult(error)
    }

    async logIn(email: string, password: string): Promise<AuthResult> {
        const { auth } = await this.getClient()
        const captchaToken = await this.options.captcha?.()
        const { data, error } = await auth.signInWithPassword({
            email,
            password,
            options: { captchaToken }
        })
        if (error) return authResult(error)
        return (await this.enter(data.user.id)) ? "ok" : "offline"
    }

    // Emails another sign-up code to an address that was never verified.
    async resendSignUp(email: string): Promise<AuthResult> {
        const { auth } = await this.getClient()
        const captchaToken = await this.options.captcha?.()
        return authResult(
            (await auth.resend({ type: "signup", email, options: { captchaToken } })).error
        )
    }

    // Emails a code to a player who forgot their password (then verifyCode, then setPassword).
    // An address without an account also gives "ok", so this can't be used to look people up.
    async sendReset(email: string): Promise<AuthResult> {
        const { auth } = await this.getClient()
        const captchaToken = await this.options.captcha?.()
        const { error } = await auth.signInWithOtp({
            email,
            options: { shouldCreateUser: false, captchaToken }
        })
        return error?.code === "otp_disabled" ? "ok" : authResult(error)
    }

    // Checks an emailed code; the player is then logged in.
    async verifyCode(email: string, token: string, kind: CodeKind): Promise<boolean> {
        const { auth } = await this.getClient()
        const { data, error } = await auth.verifyOtp({ email, token, type: OTP_TYPES[kind] })
        if (error || !data.user) return false
        // A guest's old token still says they are one.
        if (kind === "link") await auth.refreshSession()
        return this.enter(data.user.id)
    }

    async setPassword(password: string): Promise<AuthResult> {
        const { auth } = await this.getClient()
        const { error } = await auth.updateUser({ password })
        return error?.code === "same_password" ? "ok" : authResult(error)
    }

    // Leaves the page for Google's login. A guest's Google account is added to the guest, which
    // keeps their progress; `existing` logs in to the account it already has instead.
    async goToGoogle(existing = false): Promise<AuthResult> {
        const { auth } = await this.getClient()
        const request = {
            provider: "google" as const,
            options: {
                redirectTo: this.options.redirectTo?.(),
                queryParams: { prompt: "select_account" }
            }
        }
        const { error } =
            this.profile?.guest && !existing
                ? await auth.linkIdentity(request)
                : await auth.signInWithOAuth(request)
        return authResult(error)
    }

    async setName(name: string): Promise<NameResult> {
        if (!(await this.connect())) return "offline"
        const { data, error } = await this.client!.rpc("set_display_name", { p_name: name })
        if (error) return "offline"
        if (data === "ok") await this.loadProfile()
        return data as NameResult
    }

    // Removes the login from this device. The player then has to log in or play as a guest.
    async logOut(): Promise<void> {
        if (this.client !== null) await this.client.auth.signOut({ scope: "local" }).catch(() => {})
        if (this.status !== "signed-out") this.forget()
    }

    // Drops what is kept in memory about the player.
    private clearPlayer(): void {
        this.confirmed = null
        this.buying = []
        this.lastHistory = null
    }

    private forget(): void {
        this.playerId = null
        this.clearPlayer()
        this.write(SEEN_KEY, "")
        this.write(GUEST_KEY, "")
        this.set("signed-out", null)
    }

    async deleteAccount(): Promise<boolean> {
        if (!(await this.connect())) return false
        const { error } = await this.client!.rpc("delete_my_account")
        if (error) return false
        this.pending = this.pending.filter((r) => r.playerId !== this.playerId)
        this.writePending()
        const waiting = this.readDiscoveries()
        delete waiting[this.playerId ?? ""]
        this.write(SEEN_PENDING_KEY, JSON.stringify(waiting))
        await this.logOut()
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

    private read(key: string): string | null {
        try {
            return this.options.store?.getItem(key) ?? null
        } catch {
            return null
        }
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

export { Online, MAX_TRIES, PENDING_KEY, LINKED_KEY, LOGIN_MS, MAX_FEEDBACK }
export type { OnlineProfile, RunRequest, RunTicket, FinishedRun, RunOutcome, LeaderboardRow }
export type { PlayedRun, ModeStats, RunHistory }
export type { FeedbackResult, CodeKind, NameResult, AuthResult, OnlineStatus }
