# Specs

One spec per module in `src/sim/`. Each spec says what the module is for, what it exports, the rules each function must follow, and what is still missing.

| Module                      | Spec                                   | Purpose                                                                |
| --------------------------- | -------------------------------------- | ---------------------------------------------------------------------- |
| `src/sim/types.ts`          | [types.md](types.md)                   | Shared types for the simulation                                        |
| `src/sim/game_constants.ts` | [game_constants.md](game_constants.md) | Tuning numbers (tick rate, time limits, starting plots)                |
| `src/sim/main.ts`           | [main.md](main.md)                     | Whole-game functions: `createGame`, `applyAction`, `step`              |
| `src/sim/mulberry.ts`       | [mulberry.md](mulberry.md)             | Seeded random number generator                                         |
| `src/sim/modes.ts`          | [modes.md](modes.md)                   | Per-mode rules: starting lives, lives cap, Timed length and orders     |
| `src/sim/difficulty.ts`     | [difficulty.md](difficulty.md)         | Survival coins, life prices and difficulty levels                      |
| `src/sim/economy.ts`        | [economy.md](economy.md)               | Storage cap, selling crops, fertilizer and upgrade rerolls             |
| `src/sim/upgrades.ts`       | [upgrades.md](upgrades.md)             | Upgrades: tiers, pools, offers, picks and the modifiers they add up to |
| `src/sim/shop.ts`           | [shop.md](shop.md)                     | The shop: when it opens, stock, prices, buying, selling and restocks   |
| `src/sim/effects.ts`        | [effects.md](effects.md)               | Instant and lasting effects that move crops' and orders' clocks        |
| `src/sim/powerups.ts`       | [powerups.md](powerups.md)             | Power-ups: drops from harvests, held slots, using them                 |
| `src/sim/events.ts`         | [events.md](events.md)                 | Events: scheduling, warnings, and what each event does                 |
| `src/sim/debug.ts`          | [debug.md](debug.md)                   | Cheats for the debug menu: start events, add upgrades and power-ups    |
| `src/sim/crop_levels.ts`    | [crop_levels.md](crop_levels.md)       | Crop levels: their bonuses, XP from runs and buying levels             |
| `src/sim/plot.ts`           | [plot.md](plot.md)                     | Rules for a single plot, plus the crop table                           |
| `src/sim/orders.ts`         | [orders.md](orders.md)                 | Rules for a single order: creating, filling, expiring                  |
| `src/sim/scoring.ts`        | [scoring.md](scoring.md)               | Score calculation                                                      |
| `src/sim/verification.ts`   | [verification.md](verification.md)     | Replays a run from its seed and action log, for checking scores        |

Screens are specified in [ui.md](ui.md): mode select, the stats each mode shows, and the end-of-run panel.

Local saves (`src/app/saves.ts`: high scores, the sound setting, meta currency and crop levels) are specified in [saves.md](saves.md). `src/app/` follows the same no-Phaser rule as `src/sim/`, but may use browser APIs such as `localStorage`.

The almanac (`src/app/almanac.ts`) is specified in [almanac.md](almanac.md).

Accounts, checked runs and leaderboards (`src/sim/submission.ts`, `src/server/`, `supabase/`, `src/app/online.ts`) are specified in [online.md](online.md).

## Rules for every sim module

- **No Phaser or browser imports.** `src/sim/` must run in plain Node so the tests and a server-side replay can use it.
- **Pure functions.** Functions take what they need as arguments and return new values. They never change their inputs, read the clock or call `Math.random`.
- **Plain data.** Everything in `GameState` is plain objects, arrays, strings and numbers, so it survives `JSON.stringify` and can be compared with `toEqual`.
- **Time is in ticks.** All times are tick numbers (`TICKS_PER_SECOND` per second), never milliseconds.
- **Bad moves return `null`.** A function that can reject a move returns `null` instead of throwing.
