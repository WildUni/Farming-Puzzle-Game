# orders.ts

Rules for a single order: creating one at random, checking whether the inventory can fill it, filling it, and checking whether it has run out of time. Like `plot.ts`, every function returns new values instead of changing its inputs.

`orders.ts` never touches `GameState` directly. `main.ts` decides when orders are created, passes in the id and RNG state, stores the results, and updates the counters (`nextOrderId`, `score`, `ordersCompleted`, `ordersFailed`).

## Order lifecycle

```
createOrder --> open --fulfill (on or before expiresAt)--> completed (removed by main.ts)
                     \--isExpired (tick passes expiresAt)--> failed (removed by main.ts)
```

## Constants (in `game_constants.ts`)

| Constant           | Value | Meaning                                                |
| ------------------ | ----- | ------------------------------------------------------ |
| `ORDER_TICKS`      | `600` | Time limit for a new order (60 s × `TICKS_PER_SECOND`) |
| `ORDER_MIN_AMOUNT` | `2`   | Smallest amount an order asks for                      |
| `ORDER_MAX_AMOUNT` | `6`   | Largest amount an order asks for                       |

These are starting values for tuning. With them, every order can be filled with one round of planting on a single plot or less, even for pumpkins (250 ticks).

## Exports

### `createOrder(id, now, rng, crops, rules?): [Order, RNGState]`

| Argument | Type         | Meaning                                                                    |
| -------- | ------------ | -------------------------------------------------------------------------- |
| `id`     | `number`     | The order's id. `main.ts` passes `GameState.nextOrderId`                   |
| `now`    | `number`     | Current tick                                                               |
| `rng`    | `RNGState`   | Current generator state                                                    |
| `crops`  | `CropTable`  | Crops that orders can ask for                                              |
| `rules`  | `OrderRules` | Time limit, amount range and mix chance. Defaults to `DEFAULT_ORDER_RULES` |

Returns the new order and the new RNG state, which the caller must store back into the stream it came from (`rng.orders` for regular orders, `rng.rush` for rush orders, `rng.events` for Emergency order).

Rules:

1. An order asks for **one crop type**, or, when it is **mixed**, for **two** (for example 2 garlic + 1 carrot).
2. **Crop:** chosen from the crop table's ids **sorted alphabetically**, using the first random draw: `pick(rng, ids)`. Sorting means the result doesn't depend on the order of crops in `crops.json`.
3. **Amount:** a whole number from `rules.minAmount` to `rules.maxAmount` inclusive, using the second random draw: `randomInt(state, rules.minAmount, rules.maxAmount)`. For a mixed order this is the **total** across both crops.
4. **Mix roll:** only when `rules.mixChancePct > 0`, the table has at least 2 crops and the amount is at least 2, a third draw `randomInt(state, 0, 99)`. Below `mixChancePct` the order is mixed:
    - a fourth draw picks the second crop from the other ids (sorted): `pick(state, ids without the first)`;
    - a fifth draw picks how many of the amount go to it: `randomInt(state, 1, amount − 1)`. The first crop keeps the rest, so both crops ask for at least 1.
5. **Draws:** exactly two when no mix roll is made (so `mixChancePct` 0, as in `DEFAULT_ORDER_RULES`, keeps every older seed's orders); three when the roll misses; five when it hits.
6. **Value:** `amount × crop.value`, added up over the order's crops (`orderValue`).
7. **Expiry:** `expiresAt = now + rules.orderTicks`, and `timeLimit = rules.orderTicks`. `rules.maxOpenOrders` and `rules.intervalTicks` are not used here. `small`, `rush` and `mixed` are `false` and `tip` is `0`; `main.ts` sets `small` and `rush` for Small order and rush waves, and Generous customer adds to `tip` (see [events.md](events.md)). `mixed` stays the Mix-up event's tag: an order made mixed here is not marked, since asking for two crops is normal.
8. **Only the crops brought:** the order asks only for crops in `crops`. `main.ts` passes the run's crop table, which the Game scene builds from the crops picked on the pre-run sheet (see [ui.md](ui.md)), so mixed orders never ask for a crop the player didn't bring.
9. **Deterministic:** the same arguments always give an equal result.
10. **Empty crop table:** throws an `Error`. This is a setup mistake, not a player move, so it doesn't return `null`.

### `orderValue(required, crops): number`

What an order for `required` pays: `amount × crop.value`, added up over its crops.

### `canFulfill(order, inventory): boolean`

- `true` if, for every crop in `order.required`, the inventory holds at least that amount.
- Crops missing from the inventory count as 0.
- Extra crops in the inventory don't matter.

### `fulfill(order, inventory): Record<string, number> | null`

- Returns a **new** inventory with each required amount subtracted.
- Crops whose amount drops to 0 are **removed** from the inventory, so it matches the "missing means 0" rule and two equal inventories always compare equal.
- Crops the order doesn't ask for are left as they are.
- Returns `null` if `canFulfill` is `false`. The inventory passed in is never changed.
- Does not add score. `main.ts` adds `orderPoints` from `scoring.ts`.

### `isExpired(order, now): boolean`

- `true` when `now > order.expiresAt`. `expiresAt` is the **last** tick the order can be filled: it is still open on tick `expiresAt` and has failed on tick `expiresAt + 1`.

### `timeLeft(order, now): number`

- Ticks left after the current one: `order.expiresAt − now`, never below 0.
- It is 0 on tick `expiresAt`, the last tick the order can still be filled. Use `isExpired`, not `timeLeft === 0`, to check whether an order has failed.
- Used by the order card's countdown bar and by the speed bonus in scoring.

### `fitAmounts(required, limit): Record<string, number>`

Shrinks an order's amounts to `limit` crops in total, in proportion, when they add up to more; otherwise returns them as they are. Every crop keeps at least 1, no amount grows, and crops left over from rounding down go to the largest remainders, ties by crop id. Giant order uses it with the storage cap (see [powerups.md](powerups.md)).

### `giantOpen(state): boolean`

`true` while an open order has `giant` set (a Giant order, see [powerups.md](powerups.md)).

### `ordersBlocked(state): boolean`

`true` while no new order may arrive: `giantOpen(state)`, or a Timed run with `tick < giantPenaltyUntil`. `step` and Emergency order read it.

## Tests (`orders.test.ts`)

**`createOrder`**

- Uses the given id, and `expiresAt` is `now + ORDER_TICKS`.
- Asks for exactly one crop, which exists in the crop table.
- Amount is always in range, and value is always `amount × crop.value` (checked over many seeds).
- Every crop and every amount in range shows up across many seeds.
- The same arguments give equal results.
- The returned RNG state equals the input state advanced twice.
- Gives the same order whatever order the crop list is in.
- Throws for an empty crop table.
- With custom rules: `expiresAt = now + rules.orderTicks`, `timeLimit = rules.orderTicks`, the amount stays in the rules' range, and still exactly two draws are used.
- Without rules, gives the same order as passing `DEFAULT_ORDER_RULES`.

**`createOrder`: mixed orders**

- With `mixChancePct` 100: two different crops from the table, each at least 1, adding up to an amount in range.
- A mixed order keeps the first crop, and the total, of the single-crop order the same seed gives without mixing.
- Its value is `amount × value` added up over its crops, and equals `orderValue`.
- Asks only for crops in the table it is given (a table of the crops brought).
- Mixed at roughly `mixChancePct` across many seeds, and never with `mixChancePct` 0.
- Three draws when the roll misses, five when it hits.
- Never mixed, and two draws, with a one-crop table or an amount of 1.
- `mixed` stays `false`.

**`canFulfill`**

- `true` with exactly enough and with more than enough.
- `false` when short, and when the crop is missing from the inventory.
- Checks every crop in an order that asks for several (a mixed order).

**`fulfill`**

- Subtracts the required amounts and keeps other crops.
- Removes crops that drop to 0.
- Returns `null` when short.
- Never changes the inventory passed in.

**`isExpired` / `timeLeft`**

- Open on `expiresAt − 1` and on `expiresAt`, expired on `expiresAt + 1` and after.
- `timeLeft` counts down to 0 and stays at 0.

**`fitAmounts`**

- Amounts at or under the limit (`Infinity` included) are unchanged.
- Over it, they add up to exactly the limit, stay in proportion, keep at least 1 of each crop and never grow; ties go by crop id, whatever the key order.

**`giantOpen` / `ordersBlocked`**

- `giantOpen` is `true` only with a giant order open.
- `ordersBlocked` is `true` with a giant order open in either mode, and in Timed while `tick < giantPenaltyUntil`; a Survival penalty never blocks.

## Open items

- [x] Orders with several crop types: mixed orders ask for two, at `mixChancePct` (Dec 8, 2026). Survival's chance rises with the level, from 0 on level 1 (see [difficulty.md](difficulty.md)); Timed's is fixed (see [modes.md](modes.md)).
- [x] Ask only for crops the player brought into the run: the Game scene passes the brought crops' table to `step`, so `createOrder` only sees those.
- [ ] Mixed orders with three crops, once runs bring more than three.
- [x] Scale the time limit and amount with difficulty (`rules`, from [difficulty.md](difficulty.md)).
- [ ] Scale the time limit with the crop's growth time or the amount asked for.
- [ ] Picky customers (an event from the design doc). Rush orders are Timed rush waves (see [main.md](main.md)).
- [x] Use `pick` and `randomInt` from `mulberry.ts` instead of a local helper (see [mulberry.md](mulberry.md)).
