# almanac.ts (`src/app/`)

The almanac on the Profile page: every power-up, event and upgrade in the game, and which of them the player has seen in a run. No Phaser; tests in `almanac.test.ts`. How it looks is in [ui.md](ui.md), how it is stored in [saves.md](saves.md) and [online.md](online.md).

## Exports

### `ALMANAC: AlmanacGroup[]`, `ALMANAC_TOTAL`

Three groups, **Power-ups**, **Events** and **Upgrades**, each `{ title, entries }`, built from the game's data in file order, so new content joins by itself. An entry is `{ key, kind, id, name }`; its key is `powerup:`, `event:` or `upgrade:` and the id. `ALMANAC_TOTAL` counts them all.

### `seenIn(state): string[]`

The keys of what the player can see in this state, once each:

- power-ups held;
- upgrades owned, and those on offer;
- the event, from its warning on (its news doesn't name it);
- the open shop's upgrades and power-ups.

The Game scene calls it on every redraw and saves keys that are new, so an entry counts from the moment it is on screen, even if the run is abandoned. A run changed by the debug menu adds nothing.

### `foundCount(seen, groups = ALMANAC): number`

How many of the groups' entries are in `seen`. Keys the game no longer has don't count.

### `upgradesFor(event: EventDef): AlmanacEntry[]`

The upgrades that soften a bad event or improve a good one: those with an effect on the stats its definition names (`durationStat`, `amountStat`, `blockStat`, `banStat`), or on the one in `EXTRA_STATS` for events whose stat is only in the rules.

## Tests

- `ALMANAC` has every entry once, in three groups.
- `seenIn`: empty at the start; power-ups, owned and offered upgrades without repeats; an event from its warning; the shop's stock only while it is open.
- `foundCount` skips unknown keys and can count one group.
- `upgradesFor` finds the right upgrades, at most 3 per event (what the page fits).

## Open items

- [ ] How many times each entry was seen (UI plan).
