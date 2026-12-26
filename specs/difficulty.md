# difficulty.ts

Survival tuning: coins, life prices and the difficulty curve. Every number lives in **one file**, `src/data/difficulty.json`, so tuning a run never needs a code change. `difficulty.ts` loads that file, checks it, and turns it into the rules `main.ts` uses.

Only Survival reads this module. Timed and Puzzle keep the fixed order rules in `game_constants.ts`. Starting lives and the lives cap are per-mode rules, so they live in `modes.json` (see [modes.md](modes.md)).

## `src/data/difficulty.json`

```json
{
    "coinsPerOrder": 4,
    "lifePrice": { "base": 10, "growth": 1.5 },
    "ordersPerLevel": 6,
    "levels": [
        {
            "orderTimeMultiplier": 1.5,
            "maxOpenOrders": 1,
            "minAmount": 2,
            "maxAmount": 4,
            "eventGapSeconds": 45,
            "orderIntervalSeconds": 20,
            "mixChancePct": 0
        },
        ...
    ]
}
```

| Field                  | Meaning                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| `coinsPerOrder`        | Coins paid for each filled order                                                           |
| `lifePrice.base`       | Price of the first life bought                                                             |
| `lifePrice.growth`     | Each later life costs this many times the one before                                       |
| `ordersPerLevel`       | Filled orders needed to go up one level                                                    |
| `levels`               | One row per level, easiest first. Levels past the last row follow `endless`                |
| `orderTimeMultiplier`  | Time limit of a new order, as a multiple of `ORDER_TICKS` (600 ticks = 60 s)               |
| `maxOpenOrders`        | Most regular orders open at once at this level (rush and event orders don't count)         |
| `minAmount, maxAmount` | Range (inclusive) for the amount a new order asks for                                      |
| `eventGapSeconds`      | Seconds between one event ending and the next being announced (see [events.md](events.md)) |
| `orderIntervalSeconds` | Seconds between one regular order arriving and the next (see `step` in [main.md](main.md)) |
| `mixChancePct`         | % chance a new order asks for two crops (0 to 100, see [orders.md](orders.md))             |

The default values are listed in the file itself. They were chosen so that:

- Level 1 is gentle: one order at a time, 90 s to fill it, small amounts, one crop per order.
- Each level adds pressure through shorter timers, more open orders, bigger amounts, shorter gaps between arriving orders or more mixed orders, and only a little at a time.
- The last level asks for crops faster than the farm's plots can grow them, so a run that reaches it loses lives steadily (see "Why every run ends").

| Level | Time × | Open | Amount | Event gap | Order every | Mixed |
| ----- | ------ | ---- | ------ | --------- | ----------- | ----- |
| 1     | 1.5    | 1    | 2–4    | 45 s      | 20 s        | 0%    |
| 2     | 1.4    | 2    | 2–4    | 42 s      | 18 s        | 10%   |
| 3     | 1.25   | 2    | 2–5    | 38 s      | 16 s        | 15%   |
| 4     | 1.1    | 2    | 3–5    | 34 s      | 14 s        | 20%   |
| 5     | 1.0    | 3    | 3–6    | 30 s      | 12 s        | 25%   |
| 6     | 0.85   | 3    | 3–7    | 26 s      | 11 s        | 30%   |
| 7     | 0.7    | 3    | 4–8    | 22 s      | 10 s        | 35%   |
| 8     | 0.55   | 4    | 5–9    | 18 s      | 8 s         | 40%   |
| 9     | 0.45   | 4    | 6–10   | 18 s      | 6 s         | 40%   |

**Slower ramp (Dec 8, 2026).** Survival got hard too fast: the old curve went from level 1 to its hardest row (0.45×, 4 open, 6–10 crops) in 6 rows and 30 filled orders, and level 2 already doubled the open orders and cut the time by a sixth. Changes:

- `ordersPerLevel` 5 → 6, so each level lasts longer.
- 9 rows instead of 7, with the same first and last rows. The steps in between are small: the time multiplier drops by at most 0.15 a level, and open orders, `minAmount` and `maxAmount` each rise by at most 1. Levels 2–4 keep 2 open orders and at least 1.1× time.
- Reaching the hardest row now takes 48 filled orders instead of 30.
- New orders no longer refill every empty place at once: they arrive `orderIntervalSeconds` apart (20 s on level 1 down to 6 s on the last), which also spreads the pressure out.
- Mixed orders (two crops) start on level 2 at 10% and reach 40%, so planning for two crops comes in gradually.

**Endless levels (Dec 8, 2026).** The last row used to be the last level, and a well-built farm (more plots, faster growth, bigger yields) could keep up with it for ever, so Survival runs stopped ending. Now there is no last level: each level past the last row moves it one `endless` step harder, so the hardest row is only where the hand-tuned curve stops.

| `endless` field          | Shipped | Each level past the last row                                                    |
| ------------------------ | ------- | ------------------------------------------------------------------------------- |
| `orderTimeStep`          | 0.01    | The time multiplier drops by this…                                              |
| `minOrderTimeMultiplier` | 0.25    | …but never below this (15 s an order)                                           |
| `amountEveryLevels`      | 2       | `minAmount` and `maxAmount` rise by 1 every this many levels, **with no limit** |
| `openOrderEveryLevels`   | 4       | `maxOpenOrders` rises by 1 every this many levels…                              |
| `maxOpenOrdersCap`       | 6       | …up to this                                                                     |
| `intervalStepSeconds`    | 1       | `orderIntervalSeconds` drops by this…                                           |
| `minIntervalSeconds`     | 3       | …but never below this                                                           |
| `mixStepPct`             | 5       | `mixChancePct` rises by this…                                                   |
| `maxMixChancePct`        | 60      | …up to this                                                                     |
| `eventGapStepSeconds`    | 1       | `eventGapSeconds` drops by this…                                                |
| `minEventGapSeconds`     | 10      | …but never below this                                                           |

Every value but the amounts stops at a limit, so the screen never gets absurd (at most 6 tickets, at least 15 s an order). The amounts never stop, which is what makes every run end: sooner or later an order asks for more crops than the biggest possible farm can grow in its time. In practice the limit is the player's hands long before that: 10 levels past the last row (60 more filled orders) orders ask for 11–15 crops each in 21 s, up to 6 open, one every 3 s; the time reaches its 15 s floor 20 levels past it.

The tests pin the shape (small steps, at least 6 filled orders a level, more than 30 to the top, at least 80 s per order and at most 2 open on the first two levels) rather than each number.

**Tuning results (Nov 19, 2026, old curve).** Scripted players that plan for the most urgent order and buy a life whenever they can, 12 seeds each, acting every 0.1 s / 2 s / 4 s / 7 s to stand in for reaction time. With `ordersPerLevel: 3` the median run lasted 4.0–5.7 min, too short. With `ordersPerLevel: 5` (shipped) the medians were 6.0 / 6.6 / 7.2 / 8.4 min, every run fell between 5.5 and 9.1 min, and every run ended. A player who does nothing lasts 4 min 30 s. Real players still need to try it (Day 7 playtest).

## Types

```ts
type LevelRow = {
    orderTimeMultiplier: number
    maxOpenOrders: number
    minAmount: number
    maxAmount: number
    eventGapSeconds: number
    orderIntervalSeconds: number
    mixChancePct: number
}
type EndlessRules = {
    orderTimeStep: number
    minOrderTimeMultiplier: number
    amountEveryLevels: number
    openOrderEveryLevels: number
    maxOpenOrdersCap: number
    intervalStepSeconds: number
    minIntervalSeconds: number
    mixStepPct: number
    maxMixChancePct: number
    eventGapStepSeconds: number
    minEventGapSeconds: number
}
type DifficultyConfig = {
    coinsPerOrder: number
    lifePrice: { base: number; growth: number }
    ordersPerLevel: number
    levels: LevelRow[]
    endless: EndlessRules
}
```

`OrderRules` (in [types.md](types.md)) is what a level means for orders:

```ts
type OrderRules = {
    maxOpenOrders: number
    orderTicks: number
    minAmount: number
    maxAmount: number
    intervalTicks: number
    mixChancePct: number
}
```

## Exports

### `validateDifficulty(raw: unknown): DifficultyConfig`

Checks a parsed JSON value and returns it typed. Throws an `Error` naming the bad field when:

- `ordersPerLevel` is not a whole number `>= 1`.
- `coinsPerOrder` is not a whole number `>= 0`.
- `lifePrice.base` is not a whole number `>= 1`, or `lifePrice.growth` is not a number `>= 1`.
- `levels` is not a non-empty array.
- A row's `orderTimeMultiplier` is not a number `> 0`, or gives fewer than 1 tick once rounded.
- A row's `maxOpenOrders` or `minAmount` is not a whole number `>= 1`, or `maxAmount` is not a whole number `>= minAmount`.
- A row's `eventGapSeconds` or `orderIntervalSeconds` is not a whole number `>= 1`.
- A row's `mixChancePct` is not a whole number from 0 to 100.

- `endless` is not an object; `orderTimeStep` is not a number `>= 0`; `minOrderTimeMultiplier` is not a number `> 0` or gives fewer than 1 tick once rounded; `amountEveryLevels`, `openOrderEveryLevels`, `maxOpenOrdersCap`, `minIntervalSeconds` or `minEventGapSeconds` is not a whole number `>= 1`; `intervalStepSeconds`, `mixStepPct` or `eventGapStepSeconds` is not a whole number `>= 0`; `maxMixChancePct` is not a whole number from 0 to 100.

A bad config is a setup mistake, not a player move, so this throws instead of returning `null`.

### `DIFFICULTY: DifficultyConfig`

`src/data/difficulty.json` passed through `validateDifficulty` once, when the module loads. A bad file fails at startup and in every test run.

Every function below takes an optional last argument `config: DifficultyConfig = DIFFICULTY`, so tests can use their own numbers.

### `levelFor(ordersCompleted: number, config?): number`

The level for a run, counted from 0: `floor(ordersCompleted / ordersPerLevel)`. There is no last level. The level is worked out from `ordersCompleted`, so it is not stored in `GameState`. Players see it counted from 1.

### `runLevel(state: GameState, config?): number`

The Survival level a run is on: `levelFor(floor(ordersCompleted × 100 / levelPacePct))`, with `levelPacePct` from `modifiersFor(upgrades)` (Steady pace; 100 without it). `orderRules` (main), `gapTicks` (events) and the screen read the level through it.

### `rowFor(level: number, config?): LevelRow`

The row for a level. Up to the last row (`levels.length − 1`) it is that row. Past it, with `n = level − (levels.length − 1)` and `last` the last row:

- `orderTimeMultiplier = max(minOrderTimeMultiplier, last − n × orderTimeStep)`, rounded to 3 decimals;
- `maxOpenOrders = min(maxOpenOrdersCap, last + floor(n / openOrderEveryLevels))`;
- `minAmount` and `maxAmount` each `+ floor(n / amountEveryLevels)`, with no limit;
- `orderIntervalSeconds = max(minIntervalSeconds, last − n × intervalStepSeconds)`;
- `eventGapSeconds = max(minEventGapSeconds, last − n × eventGapStepSeconds)`;
- `mixChancePct = min(maxMixChancePct, last + n × mixStepPct)`.

A value only ever moves the harder way: if the last row is already past a limit (say 7 open orders with a cap of 6), it keeps the last row's value.

### `orderRulesFor(level: number, config?): OrderRules`

The order rules at a level, from `rowFor(level)`.

- `orderTicks` is `round(ORDER_TICKS × orderTimeMultiplier)`.
- `maxOpenOrders`, `minAmount`, `maxAmount` and `mixChancePct` are copied from the row.
- `intervalTicks` is `orderIntervalSeconds × TICKS_PER_SECOND`.

### `eventGapTicks(level: number, config?): number`

The gap between events at a level: `eventGapSeconds × TICKS_PER_SECOND` from `rowFor(level)`. `gapTicks` in `events.ts` applies the Calm skies modifier on top.

### `lifePrice(livesBought: number, config?): number`

Price of the next life when `livesBought` lives have already been bought this run: `round(base × growth ^ livesBought)`. With the defaults the sequence is 10, 15, 23, 34, 51, …

## Rules

- No Phaser or browser imports. The JSON import is bundled by Vite and loaded by Vitest, so the sim still runs in plain Node.
- Pure: nothing here reads the clock, draws random numbers or changes its input.

## Why every run ends

- A player who does nothing never fills an order, so stays on level 1. Each order fails after its time limit and costs a life, so the run ends after a fixed number of ticks (see the test below). Level 1 holds one order at a time, and an empty board gets its next order at once, so the arrival interval doesn't change this.
- A player who keeps filling orders keeps climbing: there is no last level. Past the last row the amounts rise without limit while the time per order shrinks to its floor, so sooner or later orders ask for more crops than any farm (every plot, every growth and yield upgrade) can grow in time, and they fail and cost lives. The test below finds that level for the shipped numbers.
- Coins per order are fixed but life prices grow geometrically, and lives are capped at `MODES.survival.maxLives`, so buying lives only delays the end.

## Tests (`difficulty.test.ts`)

**`validateDifficulty`**

- Accepts the shipped `difficulty.json`.
- Throws for each bad field listed above, `orderIntervalSeconds` and `mixChancePct` included.

**`levelFor`**

- Is 0 at the start, goes up by one every `ordersPerLevel` filled orders, and keeps going past the last row.

**`rowFor`** (endless levels)

- Is the config's row up to the last row; one and three levels past it, matches the steps above.
- Far past the end, every value sits at its limit except the amounts, which have kept rising.
- Never eases a value the last row already has past its limit.
- `orderRulesFor` and `eventGapTicks` read the endless rows.

**`runLevel`** (in `main.test.ts`, with Steady pace)

- Equals `levelFor(ordersCompleted)` without Steady pace, and stays a level lower with it.

**`orderRulesFor`**

- Matches each row of the config, with `orderTicks = round(ORDER_TICKS × multiplier)` and `intervalTicks = orderIntervalSeconds × TICKS_PER_SECOND`.
- Levels past the last row follow `rowFor`.

**`eventGapTicks`**

- Matches each row's `eventGapSeconds × TICKS_PER_SECOND`, and the endless rows past the end.

**`lifePrice`**

- The price sequence matches `round(base × growth ^ n)` from the config.
- With the defaults: 10, 15, 23, 34, 51.

**Curve sanity** (so tuning can't quietly make the game easier as it goes)

- From one level to the next, `orderTicks` never goes up, `maxOpenOrders` never goes down, `minAmount`/`maxAmount` never go down, `intervalTicks` never goes up, `mixChancePct` never goes down, and `eventGapSeconds` never goes up.
- Level 1 has no mixed orders; the last level has some.

- The never-easier checks run 60 levels past the last row too.

**Shipped endless levels**

- Some level past the last row asks for more crops (`minAmount × maxOpenOrders`) than a generous bound on any farm can grow in one order's time (all `MAX_PLOTS` plots on the fastest crop at the lowest growth time, at the biggest yield every bonus allows, doubled by Lucky clover).
- 8 levels past the last row, every value is harder than the last row's.

**Slow ramp** (the Dec 8, 2026 change)

- `ordersPerLevel` is at least 6.
- From one level to the next the time multiplier drops by at most 0.15, and `maxOpenOrders`, `minAmount` and `maxAmount` rise by at most 1.
- Reaching the last row takes more than 30 filled orders (the old curve's 30), and the first two levels give at least 80 s per order with at most 2 open.

## Open items

- [ ] Pass the config into `createGame` (or record a rules version in the log) so a server replay knows which numbers a run used.
- [x] Order arrivals and mixed orders per level: `orderIntervalSeconds` and `mixChancePct` (Dec 8, 2026).
- [x] Slower Survival ramp (Dec 8, 2026): see "Slower ramp" above.
- [x] Endless levels (Dec 8, 2026): no last level; `endless` steps past the last row.
- [ ] Re-run the scripted-player tuning on the new curve and arrival rule, then a real playtest.
- [x] Events get more frequent as the level rises: `eventGapSeconds` per row (shipped 45, 42, 38, 34, 30, 26, 22, 18, 18 since Dec 8, 2026).
- [x] Upgrades that change prices, timers and coins read from `modifiersFor(state.upgrades)` on top of these numbers (see [upgrades.md](upgrades.md)). The functions here stay unmodified; `main.ts` applies the modifiers.
