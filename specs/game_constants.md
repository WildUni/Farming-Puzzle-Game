# game_constants.ts

Tuning numbers that are the same for every run. Changing one should never require changing code elsewhere.

## Exports

| Constant               | Value        | Meaning                                                                                                                                                                                                                          |
| ---------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TICKS_PER_SECOND`     | `10`         | Simulation rate. One tick is 100 ms of real time                                                                                                                                                                                 |
| `START_PLOTS`          | `6`          | Number of plots a run starts with (2 rows). Only the Extra plot upgrade adds more (`plotCountFor` in [main.md](main.md))                                                                                                         |
| `MAX_PLOTS`            | `15`         | The most plots a farm can have, with every Extra plot copy (5 rows of `PLOT_COLUMNS`)                                                                                                                                            |
| `PLOT_COLUMNS`         | `3`          | Plots per row on the play screen                                                                                                                                                                                                 |
| `ORDER_TICKS`          | `600`        | Time limit for a new order (`TICKS_PER_SECOND × 60 s`)                                                                                                                                                                           |
| `ORDER_MIN_AMOUNT`     | `2`          | Smallest amount an order asks for                                                                                                                                                                                                |
| `ORDER_MAX_AMOUNT`     | `6`          | Largest amount an order asks for                                                                                                                                                                                                 |
| `MAX_OPEN_ORDERS`      | `2`          | Most regular orders Puzzle holds at once (Timed uses `MODES.timed.openOrders`, Survival its level row)                                                                                                                           |
| `ORDER_INTERVAL_TICKS` | `100`        | Ticks between one regular order arriving and the next in Puzzle (10 s; Timed and Survival read theirs from JSON)                                                                                                                 |
| `ORDERS_PER_UPGRADE`   | `5`          | Survival and Timed offer an upgrade after every this many filled orders (see [upgrades.md](upgrades.md))                                                                                                                         |
| `UPGRADE_CHOICES`      | `3`          | Upgrades shown on one offer                                                                                                                                                                                                      |
| `TIERS`                | list         | Upgrade tiers in order: `common`, `uncommon`, `rare`, `epic`, `legendary`                                                                                                                                                        |
| `DEFAULT_ORDER_RULES`  | `OrderRules` | The order constants above as one object, with `mixChancePct` 0 (one crop per order). Puzzle uses it as is and Timed with `maxOpenOrders`, `intervalTicks` and `mixChancePct` from `modes.json`; Survival reads `difficulty.json` |

`ORDER_TIMELIMIT` (60 seconds) is used to calculate the tick values but are not exported.

## Rules

- Every duration the simulation uses is in ticks. Convert from seconds here, using `TICKS_PER_SECOND`, not in other modules.
- Per-crop numbers (growth time, yield, value) belong in `src/data/crops.json`, not here.
- Power-up numbers (weights, lengths, amounts) belong in `src/data/powerups.json`. Lengths there are in seconds and `validatePowerUps` turns them into ticks with `TICKS_PER_SECOND` (see [powerups.md](powerups.md)).
- Upgrade numbers (stat caps, tier weights, per-tier amounts) belong in `src/data/upgrades.json`. `MIN_MODIFIER_PCT` was removed when each stat got its own `min` and `max` there (see [upgrades.md](upgrades.md)).

## Open items

- [x] Scoring numbers (level, speed, best combo, failed orders, coins) live in `src/data/scoring.json` (see [scoring.md](scoring.md)), not here.
- [x] Mode rules (Survival's starting lives and lives cap, Timed's run length and open orders) live in `src/data/modes.json` (see [modes.md](modes.md)). The Timed length was `TIMED_MODE_TICKS` here.
- [x] Survival numbers: starting lives, coins, life prices and the difficulty curve live in `src/data/difficulty.json` (see [difficulty.md](difficulty.md)), not here.
