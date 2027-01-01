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

`rankBoard(config, cropIds)` picks a run's board. **Classic:** a Classic run, or a Buffed run with no pre-loaded power-ups and no levelled crop among those it brings. **Buffed:** any other Buffed run. Survival and Timed each have both. A run with a typed seed has no board (`null`) and earns no XP: its layout could have been practised, or the same moves sent again and again.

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
- Each replay is counted first (`begin_check`). A run that used up `MAX_CHECKS` (3) tries without an answer, because its check crashed or took longer than the function may run, is rejected as `check-failed`.
- Sending a run again returns the first answer and pays nothing more.
- Progress is saved with a version number and retried, so two requests at once can't lose XP.

### Rules version

A hash of `src/sim` and `src/data` without tests (`scripts/rules_version.mjs`), carried by the web build and the functions. **Deploy both together:** with different versions every run is played offline.

## Run history

`my_history()` gives the caller's own record, guests included, from their **accepted** runs. Unfinished, rejected and offline runs aren't in it.

| Part    | Holds                                                                                                                                                              |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `stats` | Per mode played, over every run: `runs`, `best`, `filled`, `failed`, `longestTicks`, `bestCombo`, `crop` (planted most) and `upgrade` (held at the end most often) |
| `runs`  | The latest 50 of each mode, newest first: `mode`, `standard`, `score`, `ticks`, `filled`, `playedAt` (when it started), `newBest`                                  |

- `best` counts Buffed and Classic runs together. `newBest` compares a run with the earlier ones of its mode and kind, as the end-of-run summary does; a tie or a score of 0 isn't one.
- `crop` and `upgrade` are `null` when there were none; a tie goes to the first by id.
- `online.history()` returns it, or `null` when it can't be loaded or the player changed meanwhile.

## Almanac

`add_discoveries(keys)` adds almanac keys (see [almanac.md](almanac.md)) to the caller's list, and `my_profile` returns it as `seen`. At most 200 keys a call, each like `event:frost`. The server doesn't check that a run really showed them: nothing is earned from the almanac.

`online.discover(keys)` adds them to the profile at once and sends them. Keys that couldn't be sent stay on the device (`SEEN_PENDING_KEY`, per player) until the next discovery or connection. Those found before a guest could be made go to that guest.

## Feedback

`send_feedback(message)` saves a player's message (guests included) in the `feedback` table, trimmed, 1 to 1,000 characters (`MAX_FEEDBACK`). It returns `ok`, or `limited` past 5 messages in a day. Players can't read the table; the creators read it in the Supabase dashboard. Deleting an account deletes its messages.

`online.sendFeedback(message)` sends one, and gives `offline` when it couldn't. The server needs a player to count messages by, so someone signed out becomes a guest first.

## Accounts

- **Signed out:** with no stored login the landing page shows Continue with Google, Sign up, Log in and Play as guest under the crop plot (see [ui.md](ui.md)). The hub pages can't be reached without choosing. A guest is only made once the player picks that; the choice is remembered (`GUEST_KEY`), so one made offline takes effect on the next connection.
- **Guests** are anonymous sign-ins. Their runs are checked but never ranked.
- **Sign up:** email and password (8 characters to 72 bytes), then the emailed code, then the username. A guest who signs up keeps their player id and progress: the address is added to the guest, and the password is set once the code is accepted, as Supabase requires.
- **Log in:** email and password. An address that was never verified gets a new code. **Forgot password** emails a code and then asks for a new password; it doesn't reveal whether the address has an account.
- **Google:** the button shows only when the provider is on in Supabase. A guest's Google account is added to the guest. If it already has a Plot Rush account, the pop-up asks before logging in to that one. The page leaves for Google and comes back; `render/online.ts` reads an error from the address.
- Logging in to another account leaves a guest's progress behind; the pop-up says so.
- **Username:** an account without one gets a pop-up that only takes a name or a log out. A guest has none.
- **How long a login lasts** (`LOGIN_MS`): an hour after the game was last open. `touch()` runs every minute and whenever the page is shown or hidden; it renews the time, or logs out when more than an hour went by. The device enforces this, not the server. Guests are exempt, since they can't log back in.
- **Log out** ends the login on the server and removes its token from the device, even offline. The local currency and crop levels go back to a new player's, and the landing page opens. A log out in one tab counts in all of them.
- Names: 3 to 16 letters, numbers, spaces, `_` or `-`; unique whatever the case; checked against `blocked_words`.
- Deleting an account removes its profile, progress and runs.
- `delete_stale_guests(days)` removes guests who stopped playing. Only the database owner can run it; schedule it with Supabase Cron.

### Supabase settings

| Setting             | Value                                                                                                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Sign In / Providers | Anonymous sign-ins and manual linking on; Email on with Confirm email on; Google on with its client ID and secret |
| URL Configuration   | The game's address as Site URL; every address it runs at, `http://localhost:8080` included, under Redirect URLs   |
| Email Templates     | Confirm sign up, Magic link/OTP and Change email address show `{{ .Token }}`                                      |

## Access

Row-level security is on and players have no rights on any table. They can only call `my_profile`, `my_history`, `add_discoveries`, `send_feedback`, `set_display_name`, `delete_my_account` and `leaderboard` (the last also while signed out). Everything that writes runs or progress is for the Edge Functions only.

## Client

- `online.connect()` runs in the background from Boot. The game never waits for it, except up to 5 seconds for `start-run`.
- Without a ticket the run is played offline: it can set a local best, but once the device has had an online player it earns no XP, because the server owns levels and currency.
- A run belongs to the player who started it, even if their login ends before it does.
- A finished run is kept on the device (up to 20) until the server answers, and sent on the next connection. Another player's waiting runs stay put.
- A server error (5xx) counts a try for that run (`tries`) and the next one is sent; runs with fewer tries go first, so a bad run can't hold up the others. After `MAX_TRIES` (8) the run is dropped as `check-failed`. No connection or an ended login stops the sending and counts nothing.
- **Level-ups are optimistic:** `online.levelUp(cropId)` changes the profile at once and sends the request behind it, one at a time in order. The profile shown is always the server's last answer plus the level-ups still on their way, so quick taps add up and other updates don't undo them. A refusal or 15 seconds without an answer takes the level back and loads the profile again, in case only the reply was lost. A run waits for level-ups on their way before it asks for a ticket.
- `online.knownHistory` is what `history()` last gave for this player, to show while it loads again.
- The server's `meta`, `crops` and `seen` replace the local save's on every profile change. Progress made before going online is not uploaded.
- Restart (R) and debug: restarting the same seed plays offline, and a debugged run is never sent.

## Tests

- `src/sim/submission.test.ts`: action shapes, boards, and `verifyRun`'s refusals.
- `src/server/server.test.ts`: the real migration on in-process Postgres (PGlite): handlers, tampering, retries, limits, names, boards, run history, almanac, feedback, table access, deletion.
- `src/app/online.test.ts`: connecting, timeouts, waiting runs, sign-up, log in, passwords, Google, how long logins last, log out, run history, level-ups, discoveries and feedback, against a fake client.
- The Edge Function wrapper (`_shared/serve.ts`) has no test; check it on the first deploy.

## Open items

- [ ] Power-ups a run brings aren't checked against what the player owns; the server doesn't track them yet.
- [ ] Run detail (upgrades with tiers, score breakdown, seed) and Play this seed; the summaries for them are stored.
- [ ] Daily Challenge, payments and skins.
- [ ] Apple sign-in.
- [ ] Changing the email address, and changing the password while logged in (Forgot password works).
- [ ] Per-IP rate limits, and checks for impossible play such as too many actions a second.
