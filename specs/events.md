# events.ts

Events: good and bad things that happen to a run on their own, on a schedule. Every event is **announced** first, with a warning countdown, and then **starts**: it fires one effect from [effects.md](effects.md), either instant (Rain shower, Moles) or lasting (Frost, Crows). The player can't trigger or cancel an event; the warning is their chance to prepare.

Events come only from `step`. There is no event action, so the action log doesn't change: a run with events is still fully rebuilt from its seed, config and log.

What each event does lives in **`src/data/events.json`**. The announced or running event lives in **`GameState.event`**, and lasting effects it started live in **`GameState.activeEffects`**, next to power-ups' effects.

This spec covers the scheduler, news, sixteen events and their counter upgrades. Tradeoff events (Bee swarm, Festival, …) and the events that need new player actions or systems come later (see Open items).

## Concepts

- **Announcement.** The tick an event is chosen. From then on the player sees its name, its countdown and, for a plot event, its plot.
- **News.** Some events are announced earlier, with a headline: the `news` lead comes before the warning. During it the screen shows the headline on a ticker and nothing else; the rules treat the event as announced. Play never stops for it.
- **Warning.** The ticks between the end of the news (or the announcement, with no news) and the start: the event's `warnSeconds`, plus the Early warning upgrade. So Early warning brings both the news and the warning sooner.
- **Start.** The tick the event fires. Instant events are over on the same tick; lasting ones run for their length.
- **Gap.** The ticks from the end of one event to the next announcement. In Survival it shrinks as the level rises.
- **One at a time.** At most one event is announced or running. The next one is only scheduled once it ends.
- **Events allowed.** A run's `GameConfig.allowEvents`, copied into `GameState.allowEvents`. With it off nothing is ever announced and upgrades that only matter for events are never offered. The game turns it on; tests and replays made before events keep it off, so their results don't change.
- **Shielded plot.** A plot with the Greenhouse upgrade. Bad events never target it, and bad lasting effects skip it.

## `src/data/events.json`

```json
{
    "firstEventSeconds": 30,
    "timedGapSeconds": 40,
    "badRamp": { "everyOrders": 10, "pctStep": 5, "maxPct": 30 },
    "events": [
        {
            "id": "frost",
            "name": "Frost",
            "kind": "bad",
            "modes": ["survival", "timed"],
            "weight": 30,
            "warnSeconds": 5,
            "seconds": 8,
            "effect": { "kind": "growthRate", "pct": 0 },
            "durationStat": "frostDurationPct"
        }
    ]
}
```

| Field               | Meaning                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| `firstEventSeconds` | Seconds from the start of a run to the first announcement. Whole number `>= 1`                 |
| `timedGapSeconds`   | The gap between events in Timed. Whole number `>= 1`. Survival reads its gap per level (below) |
| `badRamp`           | How bad events grow likelier as orders are filled (see `goodEventChance`)                      |
| `events`            | Non-empty list of event definitions                                                            |

Each event:

| Field          | Required     | Meaning                                                                                                                                            |
| -------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`           | yes          | Unique id, stored in `GameState.event` and used as the `source` of its effect. Must not be a power-up id                                           |
| `name`         | yes          | Shown on the banner                                                                                                                                |
| `kind`         | yes          | `"good"` or `"bad"`                                                                                                                                |
| `modes`        | yes          | Non-empty list of `survival`, `timed`, no repeats. It only happens in these modes                                                                  |
| `weight`       | yes          | Relative chance among events of the same kind. Whole number `>= 1`                                                                                 |
| `warnSeconds`  | yes          | Seconds of warning. Whole number `>= 1`                                                                                                            |
| `seconds`      | lasting only | How long its effect lasts. Whole number `>= 1`                                                                                                     |
| `effect`       | yes          | One `Effect` from [effects.md](effects.md). Not one of the power-up-only kinds (see `validateEvents`)                                              |
| `target`       | no           | `"plot"` when the event hits one plot. Required exactly when the effect is `stealCrop`                                                             |
| `durationStat` | no           | A `…Pct` modifier that scales `seconds`. Lasting events only                                                                                       |
| `amountStat`   | no           | A `…Pct` modifier that scales the effect's amount (`ticks` of `cutGrowth`, `coins` of `tipOrder`)                                                  |
| `blockStat`    | no           | A `…Chance` modifier: the % chance the event does nothing when it starts (see [Starting](#starting-an-event))                                      |
| `banStat`      | no           | A `…Ban` modifier: while it is above 0 the event is never announced (Pest control)                                                                 |
| `news`         | no           | `{ "seconds": n, "headline": "…" }`: announce the event `n` seconds (whole, `>= 1`) before its warning, with this non-empty headline on the ticker |
| `scaredOff`    | no           | `true` on a bad event a running Scarecrow keeps away. Bad events only                                                                              |

The four `…Stat` fields are how counter upgrades work without any rule reading an event id: the event names the stat that changes it, and the stat comes from upgrades like any other.

### Shipped events

All numbers are placeholders until playtesting.

| id                 | name              | kind | modes           | weight | warn | effect                 | lasts | target | stat fields                        |
| ------------------ | ----------------- | ---- | --------------- | ------ | ---- | ---------------------- | ----- | ------ | ---------------------------------- |
| `rainShower`       | Rain shower       | good | survival, timed | 30     | 3 s  | `cutGrowth` 50 ticks   | –     | –      | `amountStat: rainCutPct`           |
| `sunnySpell`       | Sunny spell       | good | survival, timed | 20     | 3 s  | `growthRate` 150%      | 15 s  | –      | `durationStat: sunnyDurationPct`   |
| `generousCustomer` | Generous customer | good | survival, timed | 15     | 5 s  | `tipOrder` 10 coins    | –     | –      | `amountStat: deliverBonusPct`      |
| `frost`            | Frost             | bad  | survival, timed | 30     | 5 s  | `growthRate` 0%        | 8 s   | –      | `durationStat: frostDurationPct`   |
| `crows`            | Crows             | bad  | survival, timed | 30     | 5 s  | `blockHarvest` 2 plots | 6 s   | –      | `durationStat: crowDurationPct`    |
| `moles`            | Moles             | bad  | survival, timed | 25     | 5 s  | `stealCrop`            | –     | plot   | `blockStat: moleBlockChance`       |
| `slowDay`          | Slow day          | good | survival, timed | 15     | 3 s  | `orderRate` 50%        | 15 s  | –      | –                                  |
| `worms`            | Worms             | good | survival, timed | 15     | 3 s  | `harvestBonus` 1 crop  | 20 s  | –      | `amountStat: wormBonusPct`         |
| `helpfulNeighbor`  | Helpful neighbor  | good | survival, timed | 10     | 5 s  | `harvestAll`           | –     | –      | –                                  |
| `birds`            | Birds             | bad  | survival, timed | 20     | 5 s  | `seedPlots` 3 plots    | –     | –      | `amountStat: birdPlotsPct`         |
| `emergencyOrder`   | Emergency order   | bad  | survival, timed | 15     | 5 s  | `addOrder` 50% time    | –     | –      | `amountStat: emergencyTimePct`     |
| `rot`              | Rot               | bad  | survival, timed | 15     | 5 s  | `rotStorage` 30%       | –     | –      | `amountStat: rotPct`               |
| `fog`              | Fog               | bad  | survival, timed | 15     | 3 s  | `fog`                  | 10 s  | –      | `durationStat: fogDurationPct`     |
| `luckyClover`      | Lucky clover      | good | survival, timed | 15     | 5 s  | `luckyClover` 1 plot   | –     | –      | –                                  |
| `scarecrow`        | Scarecrow         | good | survival, timed | 15     | 3 s  | `scarecrow` 60 s       | –     | –      | –                                  |
| `drought`          | Drought           | bad  | survival, timed | 20     | 5 s  | `drought` 3 s a tap    | 10 s  | –      | `banStat: pestBan`                 |
| `priceCrash`       | Price crash       | bad  | survival, timed | 15     | 5 s  | `sellRate` 50%         | 20 s  | –      | `amountStat: crashPricePct`        |
| `mixUp`            | Mix-up            | bad  | survival, timed | 15     | 5 s  | `mixOrder`             | –     | –      | –                                  |
| `raccoon`          | Raccoon           | bad  | survival, timed | 15     | 3 s  | `raccoon` 40%          | 6 s   | –      | `durationStat: raccoonDurationPct` |
| `fakeMerchant`     | Fake merchant     | bad  | survival, timed | 10     | 5 s  | `fakeStock` 5 orders   | –     | –      | –                                  |

News (all placeholders): Frost "Cold snap on the way", Fog "Fog rolling in", Rain shower "Rain in the forecast", Sunny spell "Sunny skies ahead" and Price crash "Market prices wobbling", each 10 s ahead. Crows and Birds have `scaredOff: true`.

**Lucky clover** marks up to `amount` plots that hold a crop (one, plus Four-leaf's `cloverExtraPlots`). The next harvest of a marked plot gives double its usual crops (`yield + yieldBonus`, doubled; Bumper harvest and Worms are added on top, not doubled), then the mark is gone. A mark stays until that plot is harvested, even if its crop is lost or replaced first. Storage still caps the harvest, and a harvest refused for full storage keeps the mark.

**Drought** stops every crop growing (Greenhouse plots excepted) for its length, unless the player waters it. `waterPlot { plot }` on a growing plot under the drought waters it for `waterSeconds + waterBonusSeconds` (Irrigation): a watered plot ignores the drought and grows at its usual speed. Watering again while still watered adds the same time again. Frost is different: tapping never helps.

**Birds' seeds** are marked: a plot Birds planted is `seeded` while it grows. `digUp { plot }` empties a seeded plot that is still growing. Harvesting it, or anything that empties it, clears the mark.

**Price crash** makes crops sell for `pct`% of their usual price while it works (`sellRateAt`, see [effects.md](effects.md)); Premium produce still applies on top. Price floor raises `crashPricePct`, which scales the `pct`; the result is capped at 100, so a crash can be softened but never turned into a rise. `validateEvents` takes a `sellRate` `pct` from 1 to 99. It is a bad event, but it touches no plot, so Greenhouse doesn't matter to it.

**Fake merchant** slips a fake into the shop (`fakeStock(state, orders)`). When it starts, it picks one card from the current stock with `randomInt(rng.events, 0, n − 1)` over the candidates in stock order: unsold upgrade cards, not already fake, whose upgrade is **fakeable** (`isFakeable(def)`: a lasting upgrade with no target that is `sellable`; plot and crop upgrades, Promotion, and the structural ones like Extra plot and Extra heart are left out). The card gets `fakeOrders: orders` (5 for now, from `events.json`). With no stock yet (the shop never opened) or no candidate, nothing happens and nothing is drawn. A fake card looks the same as a real one and costs the same, unless the run has Keen eye (`fakeReveal` above 0), which labels it `FAKE`. It stays until bought or until the stock is replaced by a restock.

Buying a fake card adds a **fake copy**: `{ id, tier, target: null, fakeOrdersLeft: fakeOrders }`. A fake copy works as the negative of the upgrade: each of its effects is subtracted from its stat instead of added. The stat's `min` still holds, so a fake can only take away what the run has above that (a fake Patient customers can't push order timers below their usual length). Each filled order takes 1 from every fake copy's `fakeOrdersLeft`; at 0 the copy is removed (`wearFakes`). Fake copies don't count as copies (`copyCount`), can't be sold or promoted, and are shown as fake in Your upgrades once bought. The news warns of it: "Shady trader spotted".

**Raccoon** gets into the barn when it starts and stays for its length (a `raccoon` effect). The player taps it away with `shooRaccoon` (see [main.md](main.md)), which removes the effect and ends the event at once (`event = null`, `nextEventAt = tick + gapTicks(state)`), so nothing is taken. If it is still there when the event ends, it takes `pct`% of each stored crop, rounded down (the `rotStorage` rule), through `endEvent`. Guard dog raises `raccoonDurationPct`, so the raccoon stays longer and is easier to tap away. It comes even when storage is empty; then it takes nothing. It touches no plot, so Greenhouse doesn't matter to it. `validateEvents` takes a `raccoon` `pct` from 1 to 100.

**Mix-up** changes what one open order wants (`mixOrder(state, crops)`). The order is picked when the event starts, not at announcement, so the warning is the player's chance to fill what they can. It only picks orders that are open on this tick (not failing), not a Giant order, and that ask for one crop (so it skips mixed orders `createOrder` made); a crop table with one crop gives it nothing to switch to. The order wants the same total amount of a different crop; with Clear orders, `floor(total × mixKeepPct / 100)` of it stays the original crop, so the order can end up asking for two. Its `value` is worked out again from the new crops (`amount × crop.value`, added up); its deadline, time limit, `small`, `rush` and `tip` stay. It is marked `mixed`.

**Scarecrow** guards the field for `amount` seconds after it starts (`scarecrowUntil`). While it guards, events with `scaredOff` (Crows, Birds) are left out of `eligibleEvents`; other bad events still come. It is an instant event, so the next event is scheduled as usual and the guard can outlast it.

Crows, Birds and Drought have `banStat: pestBan` (Pest control bans all three). They land on up to 2 plots that hold a crop when they start, and stop each one being harvested until the player taps it to scare them off (`scareCrows`) or they leave on `endsAt`. They can't be scared during the warning, which is the player's chance to harvest first.

Generous customer was Survival only when it shipped, because Timed earned no coins then; now that Timed orders pay coins it is in both modes. Since the Day 8b design change it tips **one random open order** (`tipOrder`) instead of adding coins to every delivery for 20 s; the 10 coins are a placeholder, raised from 3 because one order now gets the whole bonus.

| Constant (in `events.json`) | Value |
| --------------------------- | ----- |
| `firstEventSeconds`         | 30    |
| `timedGapSeconds`           | 40    |
| `badRamp.everyOrders`       | 10    |
| `badRamp.pctStep`           | 5     |
| `badRamp.maxPct`            | 30    |

## Bad-event ramp (Dec 8, 2026)

The later in a run, the likelier an event is bad. The good-event chance (40% to start, more with Good fortune) drops by `pctStep` (5) for every `everyOrders` (10) filled orders, by at most `maxPct` (30). With the shipped numbers it is 40% for the first 9 filled orders, 35% from 10, … and 10% from 60 on. It counts filled orders in both modes, so a strong Timed run sees more bad events too. Good fortune still adds its full amount on top.

## Survival gap (in [difficulty.md](difficulty.md))

Each row of `difficulty.json`'s `levels` gets an `eventGapSeconds` field (whole number `>= 1`), which never goes up from one level to the next. Shipped: 45, 42, 38, 34, 30, 26, 22, 18, 18 (the slower ramp of Dec 8, 2026, see [difficulty.md](difficulty.md)).

`difficulty.ts` adds `eventGapTicks(level, config?)`: `eventGapSeconds × TICKS_PER_SECOND` for the level's row (the last row past the end).

## Types (in [types.md](types.md))

```ts
type EventKind = "good" | "bad"

type EventDef = {
    id: string
    name: string
    kind: EventKind
    modes: GameMode[]
    weight: number
    warnTicks: number // warnSeconds × TICKS_PER_SECOND
    durationTicks: number | null // seconds × TICKS_PER_SECOND for lasting effects, null for instant
    effect: Effect
    target: "plot" | null
    durationStat: ModifierStat | null
    amountStat: ModifierStat | null
    blockStat: ModifierStat | null
    banStat: ModifierStat | null
    news: { leadTicks: number; headline: string } | null // seconds × TICKS_PER_SECOND
    scaredOff: boolean
}

type EventConfig = {
    firstEventTicks: number
    timedGapTicks: number
    events: Record<string, EventDef> // id -> definition
}

// The announced or running event.
type RunEvent = {
    id: string
    announcedAt: number
    warnAt: number // the tick the news ends and the warning starts; announcedAt with no news
    startsAt: number // the tick it fires on
    endsAt: number // last tick its effect works; equals startsAt for instant events
    plot: number | null // the target, for plot events
    amount: number | null // effect amount after amountStat, fixed at announcement
}
```

`GameState` gains:

| Field            | Starting value           | Meaning                                         |
| ---------------- | ------------------------ | ----------------------------------------------- |
| `allowEvents`    | `config.allowEvents`     | Copied from the config so the rules can read it |
| `event`          | `null`                   | The announced or running `RunEvent`             |
| `nextEventAt`    | `EVENTS.firstEventTicks` | The first tick a new event may be announced on  |
| `cloverPlots`    | `[]`                     | Plots Lucky clover marked, ascending            |
| `scarecrowUntil` | `0`                      | First tick Scarecrow no longer guards           |

`GameConfig` gains `allowEvents: boolean`.

## Exports

### `validateEvents(raw: unknown): EventConfig`

Checks a parsed JSON value and returns it in the typed shape. Throws an `Error` naming the bad entry when:

- `raw` is not an object; `firstEventSeconds` or `timedGapSeconds` is not a whole number `>= 1`; `badRamp` is not an object, its `everyOrders` is not a whole number `>= 1`, or its `pctStep` or `maxPct` is not a whole number `>= 0` (`maxPct` at most 100); `events` is not a non-empty list.
- `id` or `name` is not a non-empty string; an `id` is used twice or is also a power-up id.
- `kind` is not `good` or `bad`.
- `modes` is empty, has a repeat, or has a value other than `survival` or `timed`.
- `weight` or `warnSeconds` is not a whole number `>= 1`.
- `effect` breaks the rules in [effects.md](effects.md), or is a power-up-only kind (`finishGrowth`, `grantCoins`, `finishAll`, `clearField`, `fillOrder`, `fillAllOrders`, `goodEvent`, `grantRestock`, `comboRate`, `autoHarvest`, `giantOrder`). `addOrder`'s `timePct` and `rotStorage`'s `pct` must be from 1 to 100.
- `seconds` is missing for a lasting effect, present for an instant one, or not a whole number `>= 1`.
- `target` is not `"plot"` when present; it is missing on a `stealCrop` event or present on any other.
- `news` is not an object with a whole `seconds >= 1` and a non-empty `headline`; `scaredOff` is not a boolean, or is `true` on a good event.
- `durationStat` is on an instant event; `amountStat` is on an effect with no amount (`growthRate`, `orderRate`, `blockHarvest`, `stealCrop`, `fog`, `harvestAll`); a stat field names something that isn't a `Modifiers` stat; `durationStat` or `amountStat` names a stat that doesn't end in `Pct`; `blockStat` names one that doesn't end in `Chance`; `banStat` names one that doesn't end in `Ban`.

### `EVENTS: EventConfig`

`events.json` passed through `validateEvents` once, when the module loads. Every function below takes an optional last argument `config: EventConfig = EVENTS`.

### `gapTicks(state: GameState, config?): number`

The gap after an event ends: `eventGapTicks(levelFor(ordersCompleted))` in Survival, `timedGapTicks` in Timed, then `scalePct(…, eventGapPct)`.

### `shieldedPlots(state: GameState): number[]`

Plot indexes where `modifiersAt(upgrades, { plot, cropId: null }).shielded > 0`, ascending.

### `eventTargets(state: GameState, def: EventDef): number[]`

For a plot event, the plots it can hit, ascending: plots that are `growing` or `ready`, minus shielded plots when `kind` is `bad`. `[]` for events without a target.

### `eligibleEvents(state: GameState, kind: EventKind, config?): string[]`

Ids of `kind` that can be announced now, sorted: in `modes` for the run's mode, not banned (`banStat` is null or its value is 0), not `scaredOff` while `tick < scarecrowUntil`, and with at least one target if they need one.

### `goodEventChance(state: GameState, config?): number`

The % chance the next announced event is good: `max(0, goodEventPct − min(maxPct, floor(ordersCompleted / everyOrders) × pctStep))`, with `goodEventPct` from `modifiersFor(upgrades)` and the numbers from `config.badRamp`.

### `announceEvent(state: GameState, config?, kind: EventKind | null = null): [RunEvent | null, RNGState]`

Picks the next event from `state.rng.events`. Returns the event (or `null`) and the new state of the stream.

With `kind` given (the Good omen power-up), step 2 is skipped: only `eligibleEvents(state, kind)` are used, and if there are none the result is `[null, rng.events]` with no draw. So a forced announcement uses one draw, or two for a plot event.

1. If both `eligibleEvents(state, "good")` and `(state, "bad")` are empty: `[null, rng.events]`, no draw.
2. **Kind.** `roll = randomInt(rng.events, 0, 99)`; good when `roll < goodEventChance(state)`. If that kind has no eligible events, the other kind is used. One draw.
3. **Event.** `r = randomInt(0, W − 1)`, where `W` is the sum of the weights of that kind's eligible ids. Walking the sorted ids and subtracting each weight, the id where `r` drops below its weight is chosen. One draw.
4. **Target.** For a plot event, `pick` one of `eventTargets`. One draw.
5. With `now = state.tick`, `lead = news.leadTicks` (0 with no news) and `warn = warnTicks + warnBonusSeconds × TICKS_PER_SECOND`:
    - `warnAt = now + lead`
    - `startsAt = warnAt + warn`
    - `endsAt = startsAt + scalePct(durationTicks, durationStat)` for a lasting event, `startsAt` for an instant one (no `durationStat` means 100%)
    - `amount` = the effect's amount scaled by `amountStat` (`scalePct`), or `null` for effects without one. For `luckyClover`, `cloverExtraPlots` is then added.

Rules:

- Two draws per announcement, three for a plot event. Never more, never fewer.
- Draws only from `rng.events`.
- Every number the event uses is fixed here, so the banner can show it and an upgrade picked during the warning doesn't change an event already announced. `blockStat` is the one exception: it is rolled when the event starts (see below).

### `buildEvent(state: GameState, def: EventDef, plot: number | null): RunEvent`

Step 5 of `announceEvent` on its own: the `RunEvent` for `def` announced on `state.tick`. The debug menu uses it too (see [debug.md](debug.md)).

## In `main.ts` (see [main.md](main.md))

### Starting and ending (step 2 of `step`)

On each tick, before effects move any clocks:

1. If `event` is set and `tick === event.startsAt`, the event **starts** (see below).
2. Then, if `event` is set and `tick >= event.endsAt`, the event **ends**: `event` becomes `null` and `nextEventAt = tick + gapTicks(state)`.

An instant event starts and ends on the same tick.

### Starting an event (`startEvent(state, crops, rules, config?): GameState`, in `events.ts`)

`step` calls `startEvent` with the new tick, the crop table and the current `orderRules`; it returns `state` unchanged unless the announced event starts on that tick.

1. **Block roll.** If the event has a `blockStat` whose value is above 0, draw `roll = randomInt(rng.events, 0, 99)` and store the stream. If `roll < value`, the event does nothing more. With no `blockStat` or a value of 0, nothing is drawn.
2. **Fire the effect**, with `amount` in place of the definition's amount:

| Effect         | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cutGrowth`    | `plots = cutGrowth(plots, amount, tick)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `stealCrop`    | If `plots[event.plot]` is `growing` or `ready`, it becomes `empty`. If the player emptied it during the warning, nothing happens and the block roll is skipped                                                                                                                                                                                                                                                                                                                                                                                                   |
| `harvestAll`   | Every `ready` plot is harvested into `inventory` (`yield + yieldBonus` from `modifiersAt`; no bumper roll and no drop, so no draws) and becomes `empty`. With `neighborReplant` above 0 it is replanted with the same crop on this tick (growth from `plantGrowthPct`)                                                                                                                                                                                                                                                                                           |
| `seedPlots`    | Up to `amount` of the `empty`, unshielded plots get a crop planted on this tick (growth from `plantGrowthPct`). For each: `pick` a plot from those still free, then `pick` a crop id from the sorted crop table, both from `rng.events`. With no free plot nothing is drawn                                                                                                                                                                                                                                                                                      |
| `addOrder`     | `createOrder(nextOrderId, tick, rng.events, crops, rules)` with `orderTicks = scalePct(rules.orderTicks, amount)` and `mixChancePct = 0` (always one crop), appended to `orders` even past `maxOpenOrders`; `nextOrderId` goes up by 1. Two draws. It counts as a regular order toward `maxOpenOrders` afterwards, so the next regular arrival waits until the board has room. Nothing happens, and nothing is drawn, while new orders are blocked (`ordersBlocked`: a Giant order is open, or Timed's Giant order penalty runs; see [powerups.md](powerups.md)) |
| `blockHarvest` | Crows land: from the `growing` or `ready` plots not in `exclude`, `pick` up to `amount` plots one at a time from those still free, all from `rng.events`, then `startEffect(…, exclude, only)` with the chosen plots ascending. With no such plot nothing happens and nothing is drawn                                                                                                                                                                                                                                                                           |
| `luckyClover`  | From the `growing` or `ready` plots not already in `cloverPlots`, `pick` up to `amount` plots one at a time from those still free, all from `rng.events`; they join `cloverPlots` (ascending). With no such plot nothing happens and nothing is drawn                                                                                                                                                                                                                                                                                                            |
| `scarecrow`    | `scarecrowUntil = max(scarecrowUntil, tick + amount × TICKS_PER_SECOND)`. No draws                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `drought`      | `startEffect(…, exclude)` as for any lasting bad event; `waterSeconds` stays in the effect for `waterPlot` to read                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `fakeStock`    | `fakeStock(state, orders)`: from the unsold, fakeable, not-yet-fake upgrade cards in stock, in stock order, `pick` one with `randomInt(rng.events, 0, n − 1)` and set its `fakeOrders`. One draw. With no stock or no candidate nothing happens and nothing is drawn                                                                                                                                                                                                                                                                                             |
| `raccoon`      | `activeEffects = startEffect(…, { kind: "raccoon", pct }, …)` with the definition's `pct`, for the event's length (scaled by `raccoonDurationPct`)                                                                                                                                                                                                                                                                                                                                                                                                               |
| `sellRate`     | `activeEffects = startEffect(…, { kind: "sellRate", pct: min(100, amount) }, …)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `mixOrder`     | From the open orders not failing on this tick, not Giant and asking for one crop, in board order, `pick` one with `randomInt(rng.events, 0, n − 1)`; then `pick` its new crop from the other crop ids, sorted. Two draws. With no such order, or only one crop in the table, nothing happens and nothing is drawn. Reads `mixKeepPct` (Clear orders) when it starts                                                                                                                                                                                              |
| `rotStorage`   | Each stored crop loses `floor(amount_held × amount / 100)`; crops that reach 0 are removed (`rotStorage(inventory, pct)`)                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `tipOrder`     | From the open orders not failing on this tick, in board order, `pick` one with `randomInt(rng.events, 0, n − 1)` and add `amount` to its `tip` (`tipOrder(state, coins)`). Filling it pays the tip on top of the usual coins (see [main.md](main.md)). With no open order nothing happens and nothing is drawn                                                                                                                                                                                                                                                   |
| other lasting  | `activeEffects = startEffect(activeEffects, id, effect, tick, endsAt − startsAt, exclude)`; `deliverBonus` and `harvestBonus` use `amount` as their coins or crops                                                                                                                                                                                                                                                                                                                                                                                               |

For a lasting **bad** event, `exclude` is `shieldedPlots(state)` at the start; for a good one, `[]`. A plot shielded later is not added to a running effect.

`stealCrop`'s empty-plot check, and Crows' check for a plot with a crop, come before the block roll, so a fizzled Moles or Crows draws nothing.

### Ending an event (`endEvent(state): GameState`, in `events.ts`)

`step` calls it on the tick the event ends (`tick >= event.endsAt`), before clearing `event`. It returns `state` unchanged except for Raccoon: if a `raccoon` effect from the event's id is still in `activeEffects` (not shooed), `inventory = rotStorage(inventory, effect.pct)`. Draws nothing. An instant event ends on its start tick, so its `endEvent` runs right after `startEvent` and does nothing.

### Announcing (step 8 of `step`)

After new orders, and only if the run didn't end on this step: if `allowEvents`, `event` is `null` and `tick >= nextEventAt`, call `announceEvent(state)` and store the stream. If it returns an event, store it in `event`. If it returns `null` (nothing eligible, for example a Moles-only config with every plot empty), set `nextEventAt = tick + gapTicks(state)` and try again then.

### Reading active effects in actions

- **`harvest`** returns `null` while `harvestBlocked(activeEffects, plot, tick)` (see [effects.md](effects.md)).
- **`scareCrows`** clears the crows from one plot (see [main.md](main.md)).
- **`deliver`** adds `deliverBonusAt(activeEffects, tick)` (Gold rush) and the order's `tip` (Generous customer) to the coins paid.

## Upgrades this unlocks (in [upgrades.md](upgrades.md))

All have `"needs": ["events"]`. `GameSystem` becomes `"powerUps" | "events"`.

| id             | name          | pools           | tier   | maxCopies | effects (common → legendary)                | target                | sellable |
| -------------- | ------------- | --------------- | ------ | --------- | ------------------------------------------- | --------------------- | -------- |
| `earlyWarning` | Early warning | survival, timed | rare   | 1         | `warnBonusSeconds` +3                       | –                     | yes      |
| `goodFortune`  | Good fortune  | survival, timed | tiered | 5         | `goodEventPct` +3, +5, +8, +12, +15         | –                     | yes      |
| `calmSkies`    | Calm skies    | survival, timed | tiered | 5         | `eventGapPct` +5, +8, +12, +18, +25         | –                     | yes      |
| `rainmaker`    | Rainmaker     | survival, timed | tiered | 3         | `rainCutPct` +20, +30, +50, +75, +100       | –                     | yes      |
| `longSummer`   | Long summer   | survival, timed | tiered | 3         | `sunnyDurationPct` +15, +25, +40, +60, +100 | –                     | yes      |
| `bigSpender`   | Big spender   | survival, timed | tiered | 3         | `deliverBonusPct` +20, +35, +50, +75, +100  | –                     | yes      |
| `frostCover`   | Frost cover   | survival, timed | tiered | 3         | `frostDurationPct` −10, −15, −25, −35, −50  | –                     | yes      |
| `crowDecoy`    | Crow decoy    | survival, timed | tiered | 3         | `crowDurationPct` −10, −15, −25, −35, −50   | –                     | yes      |
| `moleTraps`    | Mole traps    | survival, timed | tiered | 3         | `moleBlockChance` +10, +15, +20, +30, +40   | –                     | yes      |
| `greenhouse`   | Greenhouse    | survival, timed | epic   | 2         | `shielded` +1                               | plot, `oncePerTarget` | no       |

The second batch adds Pest control, Worm farm, Good neighbors, Bird net, Root cellar, Lantern, Calm nerves, Price floor, Clear orders, Guard dog and Keen eye, listed with their stats in [upgrades.md](upgrades.md#shipped-with-the-second-batch).

New stats:

| Stat               | base | min | max | Read by                                         |
| ------------------ | ---- | --- | --- | ----------------------------------------------- |
| `warnBonusSeconds` | 0    | 0   | 5   | `announceEvent`                                 |
| `goodEventPct`     | 40   | 0   | 70  | `announceEvent` (kind roll)                     |
| `eventGapPct`      | 100  | 100 | 200 | `gapTicks`                                      |
| `rainCutPct`       | 100  | 100 | 300 | Rain shower's `amountStat`                      |
| `sunnyDurationPct` | 100  | 100 | 250 | Sunny spell's `durationStat`                    |
| `deliverBonusPct`  | 100  | 100 | 250 | Generous customer's `amountStat`                |
| `frostDurationPct` | 100  | 25  | 100 | Frost's `durationStat`                          |
| `crowDurationPct`  | 100  | 25  | 100 | Crows' `durationStat`                           |
| `moleBlockChance`  | 0    | 0   | 75  | Moles' `blockStat`                              |
| `shielded`         | 0    | 0   | 1   | `shieldedPlots`, through `modifiersAt` per plot |

`shielded` joins the stats a targeted upgrade may use (read per plot). Greenhouse is not sellable for the same reason as other plot upgrades.

## Rules

- No Phaser or browser imports. Pure: never changes its inputs.
- Draws only from `rng.events`: in `announceEvent`, and in the block roll when an event starts. No draw depends on another stream, so events never change which orders come next, which upgrades are offered, or which power-ups drop.
- No rule reads an event id except to look up its definition. What an event does is its `effect` and its stat fields.
- Events never change `tick`, the run timer, `score`, `lives`, `coins` or `ordersCompleted`. They can change `plots` (Rain shower, Moles, Helpful neighbor, Birds), `inventory` (Helpful neighbor, Rot, Raccoon), `shop.stock` (Fake merchant marks a card), `orders` / `nextOrderId` (Emergency order) and an open order's `required`, `value` and `mixed` (Mix-up).
- Birds and Emergency order draw from `rng.events` when they start; the number of Birds draws depends on how many plots are free, which is fixed by the state, so replays stay exact.

## Tests (`events.test.ts`)

**`validateEvents`**

- Accepts the shipped `events.json`.
- Throws for each case in its list above, one test per case, using a small valid config with one field changed.
- Turns seconds into ticks and missing optional fields into `null`.

**`gapTicks` / `eventGapTicks`**

- Survival follows the level's row and shrinks from level to level; Timed uses `timedGapTicks`; Calm skies stretches both.

**`shieldedPlots` / `eventTargets` / `eligibleEvents`**

- A Greenhouse plot is shielded; Moles targets only plots with a crop, and never a shielded one.
- Generous customer is eligible in both modes; Moles is not eligible with every plot empty.

**`announceEvent`**

- No draw when nothing is eligible; two draws for an untargeted event and three for Moles; only `rng.events` changes.
- The same state gives the same event.
- `startsAt`, `endsAt` and `amount` follow the warning, length and stat rules, including Early warning, Long summer, Frost cover and Rainmaker.
- With `goodEventPct` 0 every event is bad, and the other kind is used when the rolled kind has nothing eligible.
- Over many seeds, the good/bad split and the split within a kind are close to `goodEventPct` and the weights (a loose bound).
- `goodEventChance` is `goodEventPct` with no orders filled, drops `pctStep` every `everyOrders` filled orders, stops at `maxPct` below it and never goes under 0; Good fortune still adds its full amount; over many seeds, a run with 100 filled orders gets fewer good events than a fresh one; the shipped ramp is on and capped.
- `validateEvents` throws for a missing `badRamp`, `everyOrders` 0, a negative `pctStep` and `maxPct` above 100.

**Lifecycle through `step` (also in `events.test.ts`)**

- With events off, nothing is ever announced and `rng.events` never moves.
- The first event is announced on `firstEventTicks`; the next one `gapTicks` after the previous one ends; never two at once.
- Nothing is announced, started or ended while an upgrade offer is open; the warning resumes where it stopped.
- **Rain shower** brings every growing crop `amount` ticks closer on its start tick, and crops brought to that tick are ready on it.
- **Sunny spell** and **Frost** move crops by the rate rule for exactly their length; Frost skips a shielded plot.
- **Generous customer** has no length; on its start tick it tips one open order (one draw from `rng.events`), and filling that order pays the tip while the others pay as usual. With no open order it does nothing and draws nothing.
- **Crows** land on up to 2 plots holding a crop (never a shielded or empty one), drawing one `pick` per plot from `rng.events`; with no crop on the field they do nothing and draw nothing. They refuse `harvest` on those plots from `startsAt` to `endsAt − 1`, never on the others, and allow it on `endsAt`.
- **Scaring Crows:** `scareCrows` on a crow plot lets it be harvested on the same tick while the other crow plot stays blocked; scaring the last one removes the effect; it is refused on a plot without crows and during the warning. A run that scares crows replays equal.
- **Moles** empties its plot on `startsAt`; does nothing (and draws nothing) if the plot was harvested during the warning; does nothing when the Mole traps roll hits.
- Two runs on the same seed and the same actions, one with events on and one off, create the same orders (same `rng.orders`).

**Second batch (also in `events.test.ts`)**

- `validateEvents` accepts each new kind (`tipOrder` included) and `banStat`, and throws for a zero or out-of-range amount (`tipOrder` of 0 coins), `seconds` on `tipOrder`, a power-up-only kind, Fog without seconds, an `amountStat` on Fog, and a `banStat` that isn't a `…Ban` stat.
- Pest control removes Crows from `eligibleEvents`. A forced kind uses one draw and only that kind; with nothing of that kind eligible it gives `null` and draws nothing.
- **Slow day** holds open orders' timers by half its length.
- **Worms** add 1 crop to harvests while they work (3 with a legendary Worm farm) and none after.
- **Helpful neighbor** harvests every ready plot without touching `rng.harvest` or `rng.drops`; with Good neighbors the plots are replanted.
- **Birds** seed 3 free plots with two draws each, skip a Greenhouse plot and ready plots, seed 1 with Bird net at its cap, and only as many as are free.
- **Emergency order** adds a single-crop order past the limit with `scalePct(orderTicks, 50)` (75% with a legendary Calm nerves), draws twice from `rng.events` even where the order rules have a mix chance, and leaves `rng.orders` alone.
- **Rot** removes `floor(30%)` of each crop (`floor(15%)` with a legendary Root cellar).
- **Fog** starts a `fog` effect for its length, halved by a legendary Lantern.
- **Fake merchant** on a fixed seed marks one fakeable unsold upgrade card with `fakeOrders: 5`, drawing once from `rng.events` and never from `rng.shop`; it leaves sold cards, power-ups, lives, targeted and unsellable upgrades alone, and does nothing, drawing nothing, with no stock or no candidate. A run that buys a fake replays equal.
- **Raccoon** starts a `raccoon` effect for its length; left alone, on its `endsAt` tick it takes `floor(40%)` of each stored crop, and the event clears. Shooed, nothing is taken, the event clears on the tick of the tap and the next one is scheduled a gap later. With a legendary Guard dog it stays twice as long. `shooRaccoon` is refused with no raccoon working (during the warning, after it leaves). A run that shoos a raccoon replays equal.
- **Mix-up** on a fixed seed changes one single-crop order to a different crop with the same amount, works its value out again, keeps its deadline and tip, and marks it `mixed`; draws twice from `rng.events` and never from `rng.orders`. With a legendary Clear orders (50%) an order for 5 keeps 2 of the old crop and asks for 3 of the new. Nothing happens, and nothing is drawn, with no open order, only a Giant order, or a one-crop table.
- **Price crash** starts a `sellRate` effect at 50% for its length: selling during it pays half (rounded down), and the usual price after it ends. A legendary Price floor makes it 95%. `validateEvents` refuses a `sellRate` `pct` of 0 or 100.

**Replay (`verification.test.ts`)**

- Scripted Survival and Timed runs with events (and power-ups) on replay equal, and their final states show at least one event has run.

**News, Lucky clover and Scarecrow (Day 10)**

- `validateEvents` accepts `news` and `scaredOff`, and throws for a news `seconds` of 0, an empty headline, a non-boolean `scaredOff` and `scaredOff` on a good event; it accepts `luckyClover` and `scarecrow` and refuses them as power-up effects.
- An event with news is announced `leadTicks` before its warning (`warnAt = announcedAt + leadTicks`); one without has `warnAt = announcedAt`; Early warning moves `startsAt` later but not `warnAt`, so news and warning both come sooner. Announcing still draws two numbers (three for a plot event).
- Lucky clover marks one crop plot from `rng.events` (one draw), never an empty or already marked one; with Four-leaf it marks more; with no crop on the field it draws nothing. The next harvest of a marked plot gives `2 × (yield + yieldBonus)` (plus Bumper and Worms), clears the mark, and leaves other marks; full storage refuses it and keeps the mark; Helpful neighbor's harvest doubles and clears it too.
- Scarecrow sets `scarecrowUntil`; while `tick < scarecrowUntil`, Crows and Birds are never eligible and other bad events still are; afterwards they come back. A second Scarecrow never shortens the guard.
- A run with events on, news, Lucky clover and Scarecrow replays equal (`verification.test.ts`).

**Drought, digging up seeds and Pest control (Day 11)**

- `validateEvents` accepts a `drought` effect and throws for `waterSeconds` below 1; `validatePowerUps` refuses it.
- Drought holds every unwatered crop for its length and skips Greenhouse plots; a watered plot grows at its usual speed for `waterSeconds` ticks' worth, then stops again; watering again adds time; Irrigation makes a tap last longer.
- `waterPlot` is refused with no drought, on a plot the drought doesn't cover (Greenhouse), on an empty or ready plot, and while an offer or the shop is open. It draws nothing.
- Birds mark the plots they seed; `digUp` empties a seeded growing plot and is refused on any other plot; the mark is gone once the crop is ready.
- Pest control keeps Drought, Birds and Crows from ever being eligible.
- Crow decoy shortens Crows.
- A run with Drought, watering and digging replays equal (`verification.test.ts`).

## Open items

- [ ] Tune every number (weights, warnings, lengths, gaps, stat caps) after playtesting.
- [x] Bad events grow likelier as orders are filled (`badRamp`, Dec 8, 2026). Placeholders: 5% every 10 filled orders, at most 30%.
- [x] Slow day, Worms, Helpful neighbor (good); Birds, Emergency order, Rot, Fog (bad).
- [x] Scarecrow, Lucky clover and Four-leaf (Day 10).
- [x] Fake merchant and Keen eye (Day 12): a fake card in the shop gives a negative copy that wears off after 5 filled orders; Keen eye labels fake cards.
- [ ] Fake merchant numbers (5 orders, weight 10) are placeholders. Should Keen eye refuse the buy instead of only labelling the card? Should the fake also be marked when the stock is first drawn, if the shop hasn't been opened yet?
- [x] Raccoon and Guard dog (Day 12): the raccoon stays for a few seconds and takes crops when it leaves unless tapped away; Guard dog makes it stay longer.
- [ ] Raccoon numbers (40%, 6 s, 3 s warning, weight 15) and Guard dog's (+15% to +100%) are placeholders. Should the raccoon take a share, or a fixed number of crops?
- [x] Mix-up and Clear orders (Day 12).
- [ ] Should Mix-up pick its order at announcement, so the warning names it? For now it picks at the start, like Generous customer.
- [ ] Mix-up numbers (weight 15) and Clear orders' (10% to 50% kept) are placeholders.
- [x] Price crash and Price floor (Day 12).
- [ ] Price crash numbers (50% for 20 s, weight 15) and Price floor's (+20 to +90) are placeholders.
- [ ] Should Birds' seeds be the crops orders want, or random as now? (Digging a seeded plot up is built: `digUp`.)
- [ ] Tradeoff events (Bee swarm, Market day, Festival, …), which need a choice from the player.
- [x] News broadcasts: a ticker that announces some events earlier and in words (Day 10).
- [ ] Which events get news, how far ahead, and the headlines are placeholders (the weather four, 10 s).
- [ ] Scarecrow keeps away Crows and Birds for 60 s. Should it scare off Moles too, or every bad event for a shorter time?
- [ ] Lucky clover doubles `yield + yieldBonus`. Should it double the whole harvest (Bumper, Worms) instead?
- [x] Pest control, as a `banStat` (`pestBan`) on Crows instead of an `"event"` upgrade target. Banning Frost or Moles too would be one more stat each.
- [x] Pest control bans Drought, Birds and Crows together (Day 11). Should it be three upgrades, one per event, instead?
- [x] Drought, Irrigation, and digging up Birds' seeds (Day 11).
- [ ] Drought numbers (10 s, 3 s a tap, weight 20) and Irrigation's (+1 to +3 s) are placeholders.
- [ ] Calm skies lengthens the gap between every event, good ones too; the design doc says bad events should come less often. Good fortune already shifts the odds toward good events. Keep it, or make Calm skies cut only bad events?
- [ ] Should a good event be allowed to overlap a bad one, or run back to back with no gap?
- [x] Good omen power-up: announce a random good event now (`announceEvent` takes a forced kind).
- [x] Generous customer tips one random open order (`tipOrder`, the order's `tip` field) instead of a 20 s bonus on every delivery (Day 8b design change).
- [x] Generous customer and Big spender are in both modes, now that Timed orders pay coins.
- [ ] Generous customer's tip is 10 coins for now. Tune it, and decide whether the tipped order should be picked at announcement (so the warning names it) instead of at the start.
