// The game's one connection to the server (src/app/online.ts), and how scenes use it. `online`
// is null when no Supabase project is set up (.env.local): the game then plays as it always
// did, on this device only. See specs/online.md.
import type { Scene } from "phaser"
import { Online } from "../app/online"
import type { RunTicket } from "../app/online"
import { browserStore } from "../app/saves"
import type { GameMode } from "../sim/types"
import { MAX_SEED } from "./format"
import { getSave, putSave } from "./saves"
import type { SaveHost } from "./saves"
import { turnstileToken } from "./turnstile"

// What the Game scene starts with.
// `crops`: the crop ids picked on the pre-run sheet (orders only ask for these); all when absent.
// `standard`: a Standard run (no power-ups, no crop level bonuses).
// `powerUps`: the power-ups pre-loaded on the pre-run sheet (GameConfig.startPowerUps).
// `ticket`: the run as the server started it, or null for one played on this device only.
type GameData = {
    seed: number
    mode: GameMode
    standard: boolean
    crops: string[] | null
    powerUps: string[]
    ticket: RunTicket | null
}

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY

const online: Online | null =
    url && key
        ? new Online({
              connect: async () => (await import("@supabase/supabase-js")).createClient(url, key),
              store: browserStore(),
              rulesVersion: __RULES_VERSION__,
              captcha: siteKey ? () => turnstileToken(siteKey) : undefined
          })
        : null

// Copies the server's crop levels and currency over the local save.
function applyOnlineProgress(host: SaveHost): void {
    const profile = online?.profile
    if (!profile) return
    putSave(host, { ...getSave(host), meta: profile.meta, crops: profile.crops })
}

// Called by Boot. Signs in in the background; the game never waits for it.
function initOnline(scene: Scene): void {
    if (online === null) return
    const game = scene.game
    online.onChange(() => applyOnlineProgress(game))
    void online.connect()
    window.addEventListener("online", () => void online.connect())
}

// Runs `fn` on every profile change while the scene is up.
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

// Starts a run through the server when it can, or on this device when it can't. `seed` is the
// typed one, or null for a random one. Does nothing if the player left the page meanwhile.
async function beginRun(
    scene: Scene,
    picks: {
        mode: GameMode
        standard: boolean
        seed: number | null
        crops: string[]
        powerUps: string[]
    },
    go: (data: GameData) => void
): Promise<void> {
    const { mode, standard, seed, crops, powerUps } = picks
    const shown = watchScene(scene)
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
    if (!shown()) return
    const local = seed ?? Math.floor(Math.random() * (MAX_SEED + 1))
    go({ seed: ticket?.seed ?? local, mode, standard, crops, powerUps, ticket })
}

export { online, initOnline, applyOnlineProgress, watchOnline, watchScene, onlineName, beginRun }
export type { GameData }
