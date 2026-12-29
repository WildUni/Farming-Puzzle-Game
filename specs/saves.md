# saves.ts (`src/app/`)

Local saves: the high score for each board, the sound setting, the meta currency, each crop's level and XP and the almanac, kept in the browser's `localStorage` so they survive a page reload. No Phaser imports, so it can be unit tested in Node (`saves.test.ts`). Unlike `src/sim/`, it may touch browser APIs, but only through `browserStore()`.

Storage can be missing, blocked (private browsing, sandboxed iframes) or full. Every read and write is wrapped in try/catch, and the game keeps running on in-memory values when storage fails.

## Stored data

One key, `farming-puzzle-game/save`, holding JSON:

```json
{
    "version": 1,
    "highScores": { "survival": 465, "timed": 120, "standardSurvival": 300 },
    "soundOn": true,
    "tutorialSeen": true,
    "meta": 1150,
    "crops": { "carrot": { "level": 2, "xp": 40 } },
    "seen": ["event:frost", "upgrade:bigTips"]
}
```

| Field          | Meaning                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------- |
| `version`      | `SAVE_VERSION` (1). A save with any other version is ignored                                      |
| `highScores`   | Best `finalScore` per board (see [scoring.md](scoring.md)); a board with no score is left out     |
| `meta`         | Meta currency held. A new save starts with `START_META` (1,250), a placeholder until runs pay it  |
| `crops`        | cropId -> `{ level, xp }` (see [crop_levels.md](crop_levels.md)); a missing crop is level 1, 0 XP |
| `seen`         | Almanac keys discovered (see [almanac.md](almanac.md)). Defaults to none                          |
| `soundOn`      | The sound setting. Defaults to `true`                                                             |
| `tutorialSeen` | The player finished or skipped the tutorial (see [ui.md](ui.md)). Defaults to `false`             |

## Exports

### `type KeyValueStore`

`{ getItem(key), setItem(key, value) }`: the part of the Web Storage API used. Tests pass an in-memory fake.

### `type SaveData`

`{ highScores: Partial<Record<ScoreBoard, number>>, soundOn: boolean, tutorialSeen: boolean, meta: number, crops: Record<string, CropProgress>, seen: string[] }` (the stored data without `version`).

### `type ScoreBoard`, `boardFor(mode, standard): ScoreBoard`

The boards are each mode plus `standardSurvival` and `standardTimed`. `boardFor` gives the mode for a Classic run and the Standard board for a Standard Survival or Timed run; Puzzle has one board.

### `defaultSave(): SaveData`

`{ highScores: {}, soundOn: true, tutorialSeen: false, meta: START_META, crops: {}, seen: [] }`.

### `addSeen(save, keys): SaveData`

The save with the almanac keys added once each; the same object when none was new.

### `browserStore(): KeyValueStore | null`

`localStorage`, or `null` when it doesn't exist or reading it throws.

### `loadSave(store): SaveData`

- `null` store, no key, a read that throws, bad JSON, a non-object or a wrong `version`: the defaults.
- Otherwise each field is checked on its own: `soundOn` and `tutorialSeen` must be booleans, and each board's high score and `meta` a whole number `>= 0`, and each crop's `level` a whole number `>= 1` and `xp` `>= 0` (`seen` keeps its strings; a level past the max is clamped, and XP past what the level holds levels it up through `addXp`). A bad field falls back to its default; unknown keys are dropped.

### `writeSave(store, save): boolean`

Writes `{ version, ...save }`. Returns `false` for a `null` store or a write that throws (blocked or full), `true` otherwise.

### `recordScore(save, board, score): { save, best, newBest }`

- A new best when `score > 0` and `score` beats the mode's saved best (none counts as 0). Returns the save with that mode's best replaced, `best = score`, `newBest = true`.
- Otherwise returns the same save, the old best (0 if none) and `newBest = false`. A tie is not a new best.
- Never changes its input.

### `setSoundOn(save, soundOn): SaveData`

A new save with the setting changed.

### `setTutorialSeen(save): SaveData`

A new save with `tutorialSeen` on.

### `cropProgress(save, cropId)`, `cropLevels(save)`

A crop's progress (`START_PROGRESS` when missing), and every saved crop's level for `GameConfig.cropLevels`.

### `awardXp(save, xp): { save, gains }`

Adds each crop's XP (`runXp`) with `addXp`. `gains` lists, in order, each crop with XP above 0: `{ cropId, xp, before, after }`. Never changes its input.

### `levelUpCrop(save, cropId): SaveData | null`

Buys the crop's next level with `buyLevel`; `null` at the max level or when `meta` is short.

## How the screens use it (`src/render/saves.ts`)

- **Boot** loads the save once (`initSave`), keeps it in the Phaser registry under `save`, and sets `sound.mute` from `soundOn`.
- `putSave` replaces the registry copy, writes it to storage and applies `soundOn`. If the write fails, the registry copy still holds for the rest of the session.
- **Game** starts each run with `cropLevels(save)`. When the run's status becomes `ended` it records the final score once on the run's board (`boardFor`), adds each crop's XP (`awardXp(runXp(state, finalScore))`) and writes the save. A run changed by the debug menu records neither. With a server set up, crop XP, levels and `meta` come from the server instead ([online.md](online.md)).
- **Inventory**'s Level up buttons spend meta currency with `levelUpCrop`. The top bar shows `meta`.
- **MainMenu** shows each mode's best under its button and has the Sound toggle. See [ui.md](ui.md).

## Tests

- `loadSave` gives the defaults for a `null` store, no key, bad JSON and a store that throws.
- The defaults are no high scores and sound on.
- A save with another `version` is ignored.
- Bad fields are dropped and good ones kept (a negative score, a string score, an unknown mode, a non-boolean `soundOn`).
- `writeSave` then `loadSave` round-trips; `writeSave` returns `false` for a `null` store and one that throws.
- `recordScore`: a higher score is a new best and leaves other modes alone, without changing the input; a tie or a lower score is not; with no saved best, 0 is not a new best and 1 is.
- `setSoundOn` returns a new save with the setting changed; `setTutorialSeen` is remembered.
- Bad `meta` and crop entries are dropped; a level past the max is clamped and too much XP levels up.
- `boardFor` and a Standard score leaving the mode's Classic board alone.
- `cropProgress`, `cropLevels`, `awardXp` (gains, levelling, input unchanged) and `levelUpCrop` (paid, short, maxed).

## Open items

- [ ] Migrating older save versions, once there is a second version. For now a different version is dropped.
- [ ] Should a debugged run show what it would have scored against the best? It shows `Not saved (debugged run)` for now.
- [ ] The sound setting mutes Phaser's sound manager; Day 13 adds the sounds and music it applies to.
