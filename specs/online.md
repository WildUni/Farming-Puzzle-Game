# Online: accounts, checked runs and leaderboards

The game's Supabase side. It is off until `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are set (`.env.example`); the game then plays on the device only, as before.

| Part                    | Where                                                                     |
| ----------------------- | ------------------------------------------------------------------------- |
| Checking a run          | `src/sim/submission.ts`                                                   |
| Request handlers        | `src/server/handlers.ts` (plain TypeScript, no Deno)                      |
| Edge Functions          | `supabase/functions/` (thin wrappers; `_shared/game.js` is built)         |
| Tables and access rules | `supabase/migrations/`                                                    |
| Client                  | `src/app/online.ts` (no Phaser), `src/render/online.ts` (scenes use this) |
| Pop-ups                 | `src/render/views/LeaderboardView.ts`, `src/render/views/AccountView.ts`  |

## Boards

`rankBoard(config, cropIds)` picks a run's board. **Standard:** a Standard run, or a Classic run with no pre-loaded power-ups and no levelled crop among those it brings. **Boosted:** any other Classic run. Survival and Timed each have both. A run with a typed seed earns XP but has no board (`null`).

A board shows each account's best accepted run, higher score first and the earlier run first on a tie. Guests, accounts without a name and banned players aren't shown. The caller's own row is always returned, even past the limit.

## A run

1. `start-run` picks the seed, builds the config from the server's crop levels, stores both and returns the ticket `{ runId, seed, config, crops, board }`.
2. The game plays exactly that ticket, with the crop table in the ticket's order.
3. `submit-run` takes `{ runId, finalTick, log, score }`, replays it, and saves the score, a summary and the crop XP in one transaction. The log is then dropped.

### `parseLog(raw, cropIds): LogEntry[] | null`

Checks untrusted JSON: at most `MAX_LOG_ENTRIES` (20,000) entries, known action types, exactly the expected fields, whole non-negative numbers, and only crops the run brought.

### `verifyRun(seed, config, log, finalTick, crops, claimedScore)`

Refuses a `finalTick` past `MAX_FINAL_TICK` (72,000, two hours) before replaying. Then `{ ok: true, state, score }`, or the reason: a `replay` error, `not-ended` or `score-mismatch`.

### Handlers

| Handler     | Refuses with                                                                                              |
| ----------- | --------------------------------------------------------------------------------------------------------- |
| `startRun`  | 409 `outdated`; 400 for a bad mode, seed, crops or power-ups; 429 `too-many-runs` past 60 an hour         |
| `submitRun` | 400 malformed; 404 not this player's run; 503 `busy`. A run that fails its check is a 200 with `rejected` |
| `levelUp`   | 400 unknown crop; 409 `cannot-level-up`                                                                   |

- A run is also rejected when it is `expired` (7 days), `outdated`, or `too-soon`: sent before its own length has passed since `start-run`.
- Sending a run again returns the first answer and pays nothing more.
- Progress is saved with a version number and retried, so two requests at once can't lose XP.

### Rules version

A hash of `src/sim` and `src/data` without tests (`scripts/rules_version.mjs`), carried by the web build and the functions. **Deploy both together:** with different versions every run is played offline.

## Accounts

- Everyone starts as a guest (anonymous sign-in). A guest's runs are checked but never ranked.
- Accounts use an emailed one-time code; there is no password. Adding an email to a guest keeps the same player id and progress. An email that already has an account signs in to it and leaves the guest's progress behind; the pop-up says so.
- Names: 3 to 16 letters, numbers, spaces, `_` or `-`; unique whatever the case; checked against `blocked_words`.
- Signing out carries on as a new guest. Deleting an account removes its profile, progress and runs.
- `delete_stale_guests(days)` removes guests who stopped playing. Only the database owner can run it; schedule it with Supabase Cron.

## Access

Row-level security is on and players have no rights on any table. They can only call `my_profile`, `set_display_name`, `delete_my_account` and `leaderboard` (the last also while signed out). Everything that writes runs or progress is for the Edge Functions only.

## Client

- `online.connect()` runs in the background from Boot. The game never waits for it, except up to 5 seconds for `start-run`.
- Without a ticket the run is played offline: it can set a local best, but once the device has had an online player it earns no XP, because the server owns levels and currency.
- A finished run is kept on the device (up to 20) until the server answers, and sent on the next connection. Another player's waiting runs stay put.
- The server's `meta` and `crops` replace the local save's on every profile change. Progress made before going online is not uploaded.
- Restart (R) and debug: restarting the same seed plays offline, and a debugged run is never sent.

## Tests

- `src/sim/submission.test.ts`: action shapes, boards, and `verifyRun`'s refusals.
- `src/server/server.test.ts`: the real migration on in-process Postgres (PGlite): handlers, tampering, retries, limits, names, boards, table access, deletion.
- `src/app/online.test.ts`: connecting, timeouts, waiting runs, codes and sign-out against a fake client.
- The Edge Function wrapper (`_shared/serve.ts`) has no test; check it on the first deploy.

## Open items

- [ ] Power-ups a run brings aren't checked against what the player owns; the server doesn't track them yet.
- [ ] Profile stats and run history still show placeholder data; the run summaries for them are stored.
- [ ] Daily Challenge, payments, skins and the almanac.
- [ ] Google and Apple sign-in.
- [ ] Per-IP rate limits, and checks for impossible play such as too many actions a second.
