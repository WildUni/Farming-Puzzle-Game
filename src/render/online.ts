// The game's one connection to the server (src/app/online.ts), and how scenes use it. `online`
// is null when no Supabase project is set up (.env.local): the game then plays as it always
// did, on this device only. See specs/online.md.
import type { Scene } from "phaser"
import { Online } from "../app/online"
import type { AuthResult, RunTicket } from "../app/online"
import { addSeen, browserStore, defaultSave } from "../app/saves"
import type { GameMode } from "../sim/types"
import { MAX_SEED } from "./format"
import { getSave, putSave } from "./saves"
import type { SaveHost } from "./saves"
import { turnstileToken } from "./turnstile"

// What the Game scene starts with.
// `crops`: the crop ids picked on the pre-run sheet (orders only ask for these); all when absent.
// `standard`: a Classic run (no power-ups, no crop level bonuses).
// `powerUps`: the power-ups pre-loaded on the pre-run sheet (GameConfig.startPowerUps).
// `customSeed`: the player typed the seed, so the run earns no XP and isn't ranked.
// `ticket`: the run as the server started it, or null for one played on this device only.
type GameData = {
    seed: number
    mode: GameMode
    standard: boolean
    crops: string[] | null
    powerUps: string[]
    customSeed: boolean
    ticket: RunTicket | null
}

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY

const TOUCH_MS = 60_000

// Google (through Supabase) sends the player back with an error in the address when a login
// didn't work out. Read it once and tidy the address.
function readGoogleError(): AuthResult | null {
    const { search, hash, pathname } = window.location
    const params = [search, hash.slice(1)].map((s) => new URLSearchParams(s))
    const error = params.map((p) => p.get("error_code") ?? p.get("error")).find((e) => e)
    if (!error) return null
    window.history.replaceState(null, "", pathname)
    if (error === "access_denied") return null // the player cancelled
    const taken = ["identity_already_exists", "email_exists", "user_already_exists"]
    return taken.includes(error) ? "taken" : "failed"
}

let googleError = url && key ? readGoogleError() : null

// What went wrong with the last Google login, once.
function takeGoogleError(): AuthResult | null {
    const error = googleError
    googleError = null
    return error
}

async function googleReady(): Promise<boolean> {
    const reply = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key! } })
    return (await reply.json()).external?.google === true
}

const online: Online | null =
    url && key
        ? new Online({
              // PKCE keeps login tokens out of the address bar when Google sends players back.
              connect: async () =>
                  (await import("@supabase/supabase-js")).createClient(url, key, {
                      auth: { flowType: "pkce" }
                  }),
              googleReady,
              redirectTo: () => window.location.origin + window.location.pathname,
              store: browserStore(),
              rulesVersion: __RULES_VERSION__,
              captcha: siteKey ? () => turnstileToken(siteKey) : undefined
          })
        : null

// Copies the server's crop levels, currency and almanac over the local save. After logging out
// they go back to a new player's, so the next player on this device doesn't see them.
function applyOnlineProgress(host: SaveHost): void {
    if (online === null) return
    const signedOut = online.status === "signed-out" && online.linked
    const progress = online.profile ?? (signedOut ? defaultSave() : null)
    if (progress === null) return
    const { meta, crops, seen } = progress
    putSave(host, { ...getSave(host), meta, crops, seen })
}

// Adds almanac keys to the save, and to the online player's almanac.
function discover(host: SaveHost, keys: string[]): void {
    putSave(host, addSeen(getSave(host), keys))
    online?.discover(keys)
}

// Called by Boot. Connects in the background; the game never waits for it.
function initOnline(scene: Scene): void {
    if (online === null) return
    const game = scene.game
    online.onChange(() => applyOnlineProgress(game))
    void online.connect()
    window.addEventListener("online", () => void online.connect())
    // Logins end an hour after the game was last open.
    window.setInterval(() => online.touch(), TOUCH_MS)
    document.addEventListener("visibilitychange", () => online.touch())
}

// Runs `fn` on every profile or status change while the scene is up.
function watchOnline(scene: Scene, fn: () => void): void {
    if (online === null) return
    scene.events.once("shutdown", online.onChange(fn))
}

// A check for after a wait: true while the scene is still the same page it was.
function watchScene(scene: Scene): () => boolean {
    let shown = true
    scene.events.once("shutdown", () => (shown = false))
    return () => shown
}

// The chosen board name, or null for a guest, an unnamed account or no server.
function onlineName(): string | null {
    return online?.profile?.name ?? null
}

type RunPicks = {
    mode: GameMode
    standard: boolean
    seed: number | null // the typed one, or null for a random one
    crops: string[]
    powerUps: string[]
}

// Starts a run through the server when it can, or on this device when it can't. Gives what the
// Game scene starts with.
async function beginRun(picks: RunPicks): Promise<GameData> {
    const { mode, standard, seed, crops, powerUps } = picks
    const ticket =
        online === null || mode === "puzzle"
            ? null
            : await online.startRun({
                  mode,
                  standard,
                  crops,
                  powerUps: standard ? [] : powerUps,
                  ...(seed === null ? {} : { seed })
              })
    const local = seed ?? Math.floor(Math.random() * (MAX_SEED + 1))
    const customSeed = seed !== null
    return { seed: ticket?.seed ?? local, mode, standard, crops, powerUps, customSeed, ticket }
}

export {
    online,
    initOnline,
    takeGoogleError,
    applyOnlineProgress,
    discover,
    watchOnline,
    watchScene,
    onlineName,
    beginRun
}
export type { GameData, RunPicks }
