# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

A farming/order-fulfilment puzzle game built on Phaser 4 + TypeScript + Vite (started from the Phaser `template-vite-ts` template). Modes: Survival and Timed are playable; Puzzle exists in the types but has no end rule yet.

## Commands

- `npm run dev` — dev server on http://localhost:8080 (hot reload). `.claude/launch.json` has a `dev` config for it. (`dev-nolog` and `build-nolog` are old names for `dev` and `build`.)
- `npm run build` — production build to `dist/`.
- `npm test` — Vitest in watch mode. CI runs `npx vitest run` (single pass) on Node 24.
- Single file: `npx vitest run src/sim/main.test.ts`; single test by name: `npx vitest run -t "buyLife"`.
- `npm run lint` — ESLint (flat config, `eslint.config.mjs`).
- `npm run format` / `npm run format:check` — Prettier (4-space indent, no semicolons, double quotes, no trailing commas, width 100).
- `npm run typecheck` — type check of `src/` and the Supabase functions (`supabase/tsconfig.json`). CI runs this, lint, the format check and a build besides the tests.

## Architecture

The code is split into a pure simulation and a Phaser renderer:

- **`src/sim/`** — all game rules, plain TypeScript. **Must not import Phaser or browser APIs** (enforced by ESLint `no-restricted-imports`) so tests and a future server-side replay run in plain Node.
- **`src/render/`** — everything Phaser. `scenes/` are Phaser scenes; `views/` each draw one part of the screen from a `GameState` (`update(state)`), and report clicks via callbacks. Pages draw on 720 × 1280 in portrait and landscape alike; `render/wide.ts` places them in columns or beside the landscape menu, and `views/layout.ts` holds the play screen's two layouts (`specs/ui.md`, "Landscape"). `render/format.ts` is also kept Phaser-free (lint-enforced) so it can be unit tested.
- **`src/app/`** — saves and the online client; no Phaser, browser APIs allowed.
- **`src/server/`** + **`supabase/`** — run checking, accounts and leaderboards (`specs/online.md`). Handlers are plain TypeScript; `npm run build-functions` bundles them for the Edge Functions. Online features are off unless `.env.local` is set (see `.env.example`). Any change to `src/sim` or `src/data` changes the rules version, so deploy the web build and the functions together.
- **`src/data/`** — JSON tuning. `crops.json` is loaded in `Boot` and stored in the Phaser registry as a `CropTable` (`buildCropTable`); `difficulty.json`, `modes.json`, `scoring.json` and `crop_levels.json` are imported directly by `sim/difficulty.ts`, `sim/modes.ts`, `sim/scoring.ts` and `sim/crop_levels.ts`.

### Sim contract (see `specs/README.md`)

- Pure functions: never mutate inputs, never read the clock or call `Math.random`. Randomness goes through the seeded `mulberry.ts` RNG, whose state lives in `GameState.rngState`.
- `GameState` is plain JSON-safe data (compare with `toEqual`).
- Time is measured in **ticks** (`TICKS_PER_SECOND`), never milliseconds.
- Functions that can reject a move return `null` rather than throwing.
- `sim/main.ts` is the coordinator: `createGame`, `applyAction` (the **only** way player input changes state), and `step` (the **only** way time advances). Within a tick, `step` runs first, then that tick's logged actions in order — `verification.ts`'s `replay` depends on this ordering.

### Game loop and replay

`render/scenes/Game.ts` owns a run: it calls `step` on a fixed tick (with a catch-up cap), and routes every player move through `act()`, which calls `applyAction` and appends `{ tick, action }` to an action log. A run is fully reproducible from `seed + config + log`; `replay` in `sim/verification.ts` rebuilds it for score checking. P/Esc pauses. Dev builds only: R restart same seed, L print the action log, the backtick key opens the debug menu.

## Specs-first workflow

`specs/` holds one spec per `src/sim/` module (plus `ui.md` for screens), describing exports, rules, required tests and open items. Specs are the source of truth for sim behaviour: read the relevant spec before changing a sim module, keep the spec and its tests in sync with the code, and tick off / add "Open items" there. Each `*.test.ts` mirrors the "Tests" section of its spec.

`notes/` holds the design doc (`Design Doc.md`), the UI plan for every screen (`UI Plan.md`), the 7-day build plan (`Build Plan.md`) and the author's `project_diary.md`; useful for intent and scope (e.g. what is deferred past the first release).
