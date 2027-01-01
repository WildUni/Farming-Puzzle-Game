# crop_levels.ts

Crop levels: each crop has a level from 1 to `maxLevel` (9), kept between runs in the save. A level makes the crop grow faster and, every few levels, adds crops to each harvest. Crops earn XP from the runs they are used in, and can also be levelled up with meta currency from the Inventory. Classic runs (Classic Survival, Classic Timed) ignore levels. Crop skins will give bonuses too; not built yet.

The module is pure (no Phaser, no clock, no randomness). The save keeps each crop's `CropProgress`; a run gets each crop's level through `GameConfig.cropLevels` (see [main.md](main.md)), so a run is still reproducible from its seed, config and log.

## Data: `src/data/crop_levels.json`

```json
{
    "maxLevel": 9,
    "growthCutPctPerLevel": 4,
    "extraCropEveryLevels": 3,
    "xpPerLevel": 100,
    "xpPerOrder": 10,
    "scorePerXp": 100,
    "metaPerXp": 1
}
```

| Field                  | Meaning                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| `maxLevel`             | Levels run from 1 to this. Whole number `>= 1`                                                |
| `growthCutPctPerLevel` | Growth time cut, in %, for each level above 1. `>= 0`, and `× (maxLevel − 1)` must be `< 100` |
| `extraCropEveryLevels` | One more crop per harvest every this many levels. `>= 1`                                      |
| `xpPerLevel`           | XP to go from level L to L + 1 is `xpPerLevel × L`. `>= 1`                                    |
| `xpPerOrder`           | XP a crop earns per filled order it was delivered in. `>= 0`                                  |
| `scorePerXp`           | A crop delivered in the run earns 1 XP per this many points of the final score. `>= 1`        |
| `metaPerXp`            | Meta currency per missing XP when buying a level. `>= 0`                                      |

With these numbers: level 9 grows in 68% of the time and adds 3 crops per harvest; reaching it from level 1 takes 3,600 XP.

## Exports

### `type CropProgress = { level: number; xp: number }`

A crop's level and its XP toward the next one (0 at the max level). `START_PROGRESS` is `{ level: 1, xp: 0 }`.

### `validateCropLevels(raw): CropLevelConfig`, `CROP_LEVELS`

Checks the JSON and returns it typed; throws naming the bad field (`crop levels config: …`). `CROP_LEVELS` is the shipped file, checked when the module loads.

### `clampLevel(level): number`

Whole, between 1 and `maxLevel`; anything not finite is 1.

### `levelBonus(level): { growthPct, extraCrops }`

`growthPct = 100 − growthCutPctPerLevel × (level − 1)`, `extraCrops = floor(level / extraCropEveryLevels)`. Level 1 gives `{ 100, 0 }`.

### `cropLevelBonus(state, cropId): LevelBonus`

The bonus of `state.cropLevels[cropId]` (missing means level 1); level 1's in a Classic run. Used by:

- `plantGrowthPct` (upgrades.ts): the level's `growthPct` multiplies the upgrades' growthPct (`scalePct`), before Last stand.
- Harvesting (`harvestPlot` in main.ts, Helpful neighbor's `harvestAll` in events.ts): `extraCrops` is added to the crop's yield, with `yieldBonus`, before Lucky clover doubles it.

### `xpToNext(level): number | null`

`xpPerLevel × level`; `null` at `maxLevel`.

### `addXp(progress, xp): CropProgress`

Adds whole, non-negative XP and levels up as many times as it covers, keeping the rest. At the max level the XP is dropped and stays 0. Never changes its input.

### `runXp(state, score): Record<cropId, number>`

The XP each crop earns from a finished run: `xpPerOrder × state.cropOrders[crop] + floor(score / scorePerXp)` for every crop delivered in at least one order. `score` is the run's `finalScore`. Crops never delivered get nothing. Earned in every mode, Classic included, but not in a run on a seed the player typed (the Game scene and `submitRun` see to that).

### `levelUpCost(progress): number | null`

Meta currency for the next level: `(xpToNext − xp) × metaPerXp`; `null` at the max level.

### `buyLevel(progress, meta): { progress, meta } | null`

One level up with 0 XP, paid from `meta`. `null` at the max level or when `meta` is below the cost.

## Tests (`crop_levels.test.ts`)

- The shipped file passes and has a max level of 9; bad configs throw (not an object, `maxLevel` 0, `extraCropEveryLevels` 0, a missing field, `scorePerXp` 0, a negative or fractional number, a growth cut that reaches 100%).
- `clampLevel` clamps and makes whole; `levelBonus` for levels 1, 2, 3, 6, 9 and past the max.
- `cropLevelBonus` uses the run's levels, level 1 for a crop with none, and nothing in Classic.
- `xpToNext`, `addXp` (no level, one level, several levels, the max level, negative XP).
- `runXp` from `cropOrders` and the score; a run with no deliveries gives nothing.
- `levelUpCost` and `buyLevel` (paid, refused when short, refused at the max).

`main.test.ts` covers the run side: a run brings its clamped levels and a Classic run none and no power-ups; a levelled crop grows faster and harvests more, and Classic ignores it; a Classic run never gets a drop; deliver counts each crop the order asked for in `cropOrders`.

## Open items

- [ ] All numbers are placeholders to tune (growth cut, XP per order and per score, level costs).
- [ ] Crop skins will give bonuses too.
- [ ] Meta currency isn't earned yet: a new save starts with `START_META` (1,250) so levels can be bought.
- [ ] Orders filled by power-ups (Finish one, Finish all) don't count toward XP, since no crops were delivered. Should they?
