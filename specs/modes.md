# modes.ts

Per-mode rules: how a run starts and when it ends. The numbers live in `src/data/modes.json`, so changing a mode never needs a code change. `modes.ts` loads that file, checks it, and turns seconds into ticks.

Survival's difficulty curve, coins and life prices stay in `difficulty.json` (see [difficulty.md](difficulty.md)). Puzzle has no entry yet, because it has no rules yet.

## `src/data/modes.json`

```json
{
    "survival": {
        "startLives": 3,
        "maxLives": 3,
        "storageCap": 25,
        "giantPenalty": { "seconds": 30, "extraOrders": 1 }
    },
    "timed": {
        "runSeconds": 300,
        "openOrders": 3,
        "orderIntervalSeconds": 8,
        "mixChancePct": 25,
        "storageCap": 30,
        "finaleSeconds": 30,
        "pairSeconds": 3,
        "giantPenalty": { "seconds": 10 },
        "combo": { "stepPct": 25, "capPct": 300, "windowSeconds": 20 },
        "rush": {
            "atSeconds": [75, 160, 245],
            "warnSeconds": 5,
            "orders": { "start": 2, "addEverySeconds": 90, "max": 4 },
            "timePct": 50,
            "valuePct": 150
        }
    }
}
```

| Field                               | Meaning                                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------------- |
| `survival.startLives`               | Lives a Survival run starts with. The run ends when lives reach 0                         |
| `survival.maxLives`                 | Most lives a Survival run can hold (Extra heart adds to it). Whole number `>= startLives` |
| `survival.storageCap`               | Most crops a Survival run can hold (Bigger barn adds to it). Whole number `>= 1`          |
| `survival.giantPenalty.seconds`     | A failed Giant order's penalty length in Survival. `>= 1`                                 |
| `survival.giantPenalty.extraOrders` | More open orders allowed during that penalty. `>= 1`                                      |
| `timed.giantPenalty.seconds`        | A failed Giant order's penalty in Timed: no new orders for this long. `>= 1`              |
| `timed.storageCap`                  | Most crops a Timed run can hold. Separate from Survival's so the two can be tuned apart   |
| `timed.runSeconds`                  | Length of a Timed run. Timed has no lives and ends when this runs out                     |
| `timed.openOrders`                  | Most regular orders open at once in Timed (rush and event orders don't count)             |
| `timed.orderIntervalSeconds`        | Seconds between one regular order arriving and the next in Timed. `>= 1`                  |
| `timed.mixChancePct`                | % chance a new Timed order asks for two crops (0 to 100, see [orders.md](orders.md))      |
| `timed.finaleSeconds`               | Grand finale: the run's last stretch, in seconds, that scores more. `1` to `runSeconds`   |
| `timed.pairSeconds`                 | Double delivery: a fill this soon after an unpaired fill pairs with it. `>= 1`            |
| `timed.combo.stepPct`               | Percent the score multiplier climbs for each order filled in a row                        |
| `timed.combo.capPct`                | Highest multiplier, in percent. Whole number `>= 100`                                     |
| `timed.combo.windowSeconds`         | Time after a fill to fill the next order before the streak breaks                         |
| `timed.rush.atSeconds`              | Times a rush wave starts, from the run start. Ascending, each `>= 1` and `< runSeconds`   |
| `timed.rush.warnSeconds`            | Warning shown before each wave. `>= 0`, and shorter than the gap before every wave        |
| `timed.rush.orders.start`           | Rush orders a wave at the very start of the run would add. `>= 1`                         |
| `timed.rush.orders.addEverySeconds` | One more rush order per wave for every this many seconds of the run. `>= 1`               |
| `timed.rush.orders.max`             | Most rush orders one wave adds. `>= start`                                                |
| `timed.rush.timePct`                | A rush order's time limit, in % of the usual order time (1 to 100)                        |
| `timed.rush.valuePct`               | A rush order's value, in % of what the same order would be worth normally                 |

The combo and rush numbers are placeholders until a Timed tuning pass. With the shipped numbers the waves at 75 s, 160 s and 245 s add 2, 3 and 4 rush orders.

Lengths in the JSON are in seconds, like `powerups.json` and `events.json`; the loader turns them into ticks.

## Types

```ts
type SurvivalMode = {
    startLives: number
    maxLives: number
    storageCap: number
    giantPenalty: { ticks: number; extraOrders: number }
}
type ComboRules = { stepPct: number; capPct: number; windowTicks: number }
type RushRules = {
    atTicks: number[]
    warnTicks: number
    orders: { start: number; addEveryTicks: number; max: number }
    timePct: number
    valuePct: number
}
type TimedMode = {
    runTicks: number
    openOrders: number
    orderIntervalTicks: number
    mixChancePct: number
    storageCap: number
    finaleTicks: number
    pairTicks: number
    giantPenalty: { ticks: number }
    combo: ComboRules
    rush: RushRules
}
type ModesConfig = { survival: SurvivalMode; timed: TimedMode }
```

## Exports

### `validateModes(raw: unknown): ModesConfig`

Checks a parsed JSON value and returns it typed, with `timed.runTicks = runSeconds × TICKS_PER_SECOND`. Throws an `Error` naming the bad field when:

- `survival` or `timed` is not an object.
- `survival.startLives` is not a whole number `>= 1`.
- `survival.maxLives` is not a whole number `>= startLives`.
- `survival.storageCap` or `timed.storageCap` is not a whole number `>= 1`.
- `timed.runSeconds`, `timed.openOrders` or `timed.orderIntervalSeconds` is not a whole number `>= 1`; `timed.mixChancePct` is not a whole number from 0 to 100.
- `timed.finaleSeconds` is not a whole number `>= 1` or is above `runSeconds`; `timed.pairSeconds` is not a whole number `>= 1`.
- `timed.combo` is not an object; `stepPct` or `windowSeconds` is not a whole number `>= 1`; `capPct` is not a whole number `>= 100`.
- `timed.rush` is not an object; `atSeconds` is not an array of whole numbers, strictly ascending, each `>= 1` and `< runSeconds` (an empty array means no waves); `warnSeconds` is not a whole number `>= 0`, or is not shorter than the first wave's time or the gap between two waves; `orders` is not an object, or its `start` or `addEverySeconds` is not a whole number `>= 1`, or its `max` is not a whole number `>= start`; `timePct` or `valuePct` is not a whole number `>= 1`; `timePct` is above 100.

`combo.windowTicks = windowSeconds × TICKS_PER_SECOND`; `orderIntervalTicks`, `rush.atTicks`, `rush.warnTicks` and `rush.orders.addEveryTicks` are the seconds times `TICKS_PER_SECOND`.

A bad config is a setup mistake, not a player move, so this throws instead of returning `null`.

### `MODES: ModesConfig`

`src/data/modes.json` passed through `validateModes` once, when the module loads.

### `comboPct(combo: number, rules: ComboRules = MODES.timed.combo, stepBonusPct = 0, startPct = 0): number`

The score multiplier, in percent, for the next order filled when `combo` orders have already been filled in a row: `min(100 + startPct + combo × (stepPct + stepBonusPct), capPct)`. The two bonuses are Combo builder's `comboStepBonusPct` and Head start's `comboStartPct`; `comboPctFor` in [scoring.md](scoring.md) passes them in. Whole percents keep the score a whole number (`completeOrder` rounds down).

### `rushWaveAt(tick: number, rules: RushRules = MODES.timed.rush): number | null`

The index (in `atTicks`) of the rush wave that starts on `tick`, or `null` when none does.

### `rushOrdersAt(tick: number, rules: RushRules = MODES.timed.rush): number`

Rush orders a wave starting on `tick` adds: `min(orders.max, orders.start + floor(tick / orders.addEveryTicks))`. Like Survival's difficulty, the rush grows as the run goes on and stops at a cap. Timed has no levels, so it grows with the run's time.

### `upcomingRushWave(tick: number, rules: RushRules = MODES.timed.rush): { index: number; startsAt: number } | null`

The wave whose warning is showing on `tick`: the first wave with `startsAt - warnTicks <= tick < startsAt`. `null` outside every warning (and always with `warnTicks` 0). The screen uses it for the warning banner.

Both work from `tick` alone, so `GameState` stores nothing about waves.

## Where it is read

- `createGame`: `lives` starts at `MODES.survival.startLives` in Survival, `0` otherwise.
- `maxLivesFor`: `MODES.survival.maxLives` plus Extra heart.
- `storageCap` (economy): each mode's `storageCap` plus Bigger barn.
- `isRunOver` (in `step`): Timed ends on tick `MODES.timed.runTicks`.
- `orderRules`: Timed holds at most `MODES.timed.openOrders` regular orders, arriving `orderIntervalTicks` apart, mixed at `mixChancePct`.
- `completeOrder` and `step`: the Timed combo (see [main.md](main.md)).
- `step`: Timed rush waves (`rushWaveAt` and `rushOrdersAt`, see [main.md](main.md)).
- The screen: the Timed countdown, the mode button text and the rush wave banner (`upcomingRushWave`).

## Rules

- No Phaser or browser imports. The JSON import is bundled by Vite and loaded by Vitest.
- Pure: nothing here reads the clock or draws random numbers.

## Tests (`modes.test.ts`)

- Accepts the shipped `modes.json`, with `runTicks = runSeconds × TICKS_PER_SECOND`.
- Ships 3 starting lives, a 300 s Timed run and at most 3 open Timed orders.
- Accepts a valid config.
- Throws for each bad field listed above, `giantPenalty` (missing, or a number below 1 or not whole), `orderIntervalSeconds`, `mixChancePct` and `rush.orders` (a plain number, `start` 0, `addEverySeconds` 0, `max` below `start`) included, and turns its seconds into ticks.
- `comboPct` (in `main.test.ts`): 100 with no streak, climbs by `stepPct`, stops at `capPct`.
- Ships rush waves inside the run, and accepts an empty `atSeconds`.
- `rushWaveAt`: the wave's index on each start tick, `null` on the ticks either side.
- `rushOrdersAt`: `start` until `addEveryTicks`, one more every `addEveryTicks`, never above `max`.
- The shipped waves add more rush orders as the run goes on (2, 3, 4), never above `max`.
- `upcomingRushWave`: `null` before the warning, the wave from `startsAt - warnTicks` to `startsAt - 1`, `null` on `startsAt`; never with `warnTicks` 0.

## Open items

- [x] Life price rule per mode: dropped. The price rises per life bought only (see [economy.md](economy.md)).
- [x] `survival.storageCap` and `timed.storageCap` (Day 6): each mode's storage limit, kept separate so they can be tuned apart (see [economy.md](economy.md)). Placeholders 25 and 30 until the Day 6 tuning pass.
- [x] Timed combo numbers (placeholders: +25% per fill, up to ×3, 20 s window).
- [x] Rush wave numbers (placeholders: 3 waves at 75 s, 160 s and 245 s, 5 s warning, 3 orders each at half time and 150% value).
- [x] Rush orders grow over the run (Dec 8, 2026): `rush.orders` is `{ start, addEverySeconds, max }` (placeholders 2, 90 s, 4), and rush orders no longer count toward `openOrders`.
- [x] Timed order arrivals and mixed orders (Dec 8, 2026): `orderIntervalSeconds` (placeholder 8 s) and `mixChancePct` (placeholder 25%). A Timed run starts with one order, not three.
- [x] Rush pay (Timed upgrade): `rushValuePct` is added to `rush.valuePct` (see [main.md](main.md)).
- [x] Combo builder and Head start: `comboPct` takes their bonuses. Combo keeper forgives failed orders in `step` (see [main.md](main.md)).
- [x] `finaleSeconds` (Grand finale, placeholder 30 s, from the design doc) and `pairSeconds` (Double delivery, placeholder 3 s).
- [x] Combo freeze (Day 9): a `comboRate` lasting effect that pushes `comboEndsAt` back each tick, like Order freeze (see [powerups.md](powerups.md)).
- [x] `giantPenalty` (Day 9, Giant order): placeholders 30 s and +1 order in Survival, 10 s in Timed.
- [ ] Puzzle's entry once it has an end rule.
