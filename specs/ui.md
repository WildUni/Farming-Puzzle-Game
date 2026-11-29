# Screens (`src/render/`)

What the player sees for each mode. Phaser code lives in `src/render/scenes` and `src/render/views`. Every piece of text comes from `src/render/format.ts`, which has no Phaser imports so it can be unit tested (`format.test.ts`).

## Art

Every screen except the loading screen is drawn from the Plot Rush art pack (`src/assets/PlotRush/Plot-Rush-Shared-UI`, `-Loading-and-Hub`, `-Section-3` … `-Section-6`), laid out after the Figma wireframes and the asset list. `render/art.ts` loads the whole pack in Preloader (texture key = file name without `.png`) and holds the helpers:

- `Slice`: a frame cut in nine so it stretches with sharp corners (wood frames, parchment cards, tickets, tiles, bars). Unlike Phaser's NineSlice it can be tinted, which tier ribbons, bars and disabled buttons need. Pill-shaped pieces (buttons, bars, ribbons) scale to their height so their caps stay round.
- `Bar`: the cream bar track with a fill tinted green, red or blue.
- `cropIcon`, `cropStage`, `powerUpIcon`, `upgradeIcon`, `eventIcon`: the picture for a crop, growth stage, power-up, upgrade or event, matched by id (`readyOne` → `powerup-ready-one`). Upgrades with no picture borrow one (`autoHarvester`, `fourLeaf`, `longLasting`, `smallOrder`); anything else missing falls back to the mystery box or news icon.
- Garlic has no field art in the pack: its icon is its round menu portrait, it grows as a plain sprout and shows the portrait once ready.
- The pack is drawn at 4x the 270 × 480 base screen, so on the 720 × 1280 canvas an image shows at 2/3 of its file size (`ART_SCALE`).
- Colours and text styles (`ART`, `ink`, `body`, `light` in `theme.ts`): dark brown on cream and parchment, cream with a dark outline on wood; selected is yellow, go and growing are green, tools are blue, power-ups purple.
- `views/Button.ts` is a pill button from the pack: green, yellow, neutral (cream), blue, or red (a tinted neutral), with an optional icon left of the label. Selected switches to yellow; disabled is greyed out.

## Game hub / title screen (MainMenu)

The landing page is the game hub, after the wireframe's Hub frame. Top to bottom:

- **Top bar** (wooden plank, shared by every hub page, `addTopBar` in `views/HubTabBar.ts`): the player's avatar and **name** on the left (tapping it opens the Profile page), and on the right the **seed currency** (golden seed token and `1,250`) and the **gear**. Name, avatar and currency are hard-coded in `render/placeholders.ts` (`PLAYER`) until accounts exist.
- **Settings pop-up** (the gear): a wooden panel over a shade with the **Sound** toggle (`soundButtonText`: `Sound: on` / `Sound: off`; flips the saved setting and mutes or unmutes the game at once) and, on the hub only, the **seed field** (placeholder `SEED_PLACEHOLDER`, `Seed: random`). The × or a tap on the shade closes it.
- **Banner:** the farm scene (`hub-banner-bg`) in a wooden frame, a ripe crop in each garden bed and the Plot Rush logo (`logo-emblem` + `logo-title`) over the barn.
- **Mode cards** (parchment), one per playable mode, in this order: **Survival**, **Timed**. Each shows the mode's icon (`mode-icon-*`), name (`modeName`), description (`modeDescription`), saved high score (`modeBestText`: `Best 465` or `No best yet`, see [saves.md](saves.md)) and its own green **Play** button.
    - Exactly one mode is selected at a time and has the yellow ring. Tapping a card selects it; it does not start the run.
    - Survival is selected when the menu opens. Coming back from a run selects the mode that was just played.
    - A card's **Play** starts that mode; Enter in the seed field starts the selected mode. Either uses the typed seed, or a random one if the field is blank. A bad seed opens the Settings pop-up with the error under the field and starts nothing.
    - The Game scene receives `{ seed, mode }` and passes `mode` to `createGame`.
- **Locked rows** (`LOCKED_HUB_ROWS`): **Puzzle** and **Daily Challenge**, greyed out with their mode icon and a padlock plank reading `Coming soon` (`COMING_SOON_TEXT`). Tapping one shows `Coming soon`.
- A round **?** button (`ui-icon-help`) opens the How to play screen. Coming back keeps the selected mode.
- **Bottom tabs** (`HUB_TABS`, drawn by `views/HubTabBar.ts`): **Hub**, **Inventory**, **Store**, **Profile**, each a parchment tile with its `ui-tab-*` icon on a wooden bar. The current page's tile is yellow; each other tile opens its page. Every hub page receives the hub's `{ mode }` and hands it on, so the selected mode survives a round trip.

## Inventory (Inventory scene)

A hub tab in the hub's style, without the banner. The game keeps no items between runs yet, so for now it is a guide to every crop and power-up.

- The shared wooden top bar.
- A two-way toggle (`INVENTORY_SECTIONS`): **Crops** (shown first) and **Power-ups**. The selected one is yellow.
- **Crops:** a two-column grid of parchment cards, one per crop in the crop table: the ripe crop on its garden bed (a crop with no field art shows its portrait in a wooden ring), the name (`cropName`: `Carrot`) and three stat lines (`cropStatsText`: `Grows in 0:15`, `Yield 2`, `Value 8 each`).
- **Power-ups:** a two-column grid, one card per power-up: its badge (`powerup-*`), the name and what it does (`powerUpButtonText` with no upgrades owned).
- The bottom tab bar with Inventory selected. It receives the hub's `{ mode }` and hands it back when going to Hub, so the selected mode stays selected.

## Store (Store scene)

A hub tab after the wireframe's Store frame. Nothing can be bought yet: the stock is hard-coded (`STORE_STOCK` in `placeholders.ts`) and tapping an item shows `Purchases coming soon` (`STORE_SOON_TEXT`).

- The shared top bar, then a row of section tabs (`STORE_SECTIONS`): **Featured** (shown first), **Skins**, **Crops**, **Power-ups**, **Coins**. The open one is yellow.
- A two-column grid of parchment item cards: the item's picture on a cream inset (skins, bundles, packs, crops, power-ups), its name, and a yellow price pill (the seed token and the price, or a money price such as `$1.99` with no token). An owned item (the crops already in the game) shows `Owned` with a check instead and takes no tap.
- Under the grid, a wooden strip: **Mystery boxes**, `Never sold · Earn them by finishing runs`.
- The bottom tab bar with Store selected.

## Profile (Profile scene)

A hub tab after the wireframe's Profile frame. Everything but each mode's best score (from the save) is hard-coded in `placeholders.ts` until runs are recorded.

- The shared top bar (its name pill doesn't open Profile again).
- A header card: the avatar in a wooden ring, the name with `(tap to edit)` (tapping shows `Name editing coming soon`), and `profileSummary`: `128 runs played`, `Almanac: 41 / 90 discovered`.
- Three section tabs (`PROFILE_SECTIONS`): **Stats** (shown first), **Run history**, **Almanac**.
- **Stats:** a card per playable mode with its icon and name and six stats with icons: Best score (the saved best, or `None yet`), Runs played, Orders filled / failed, Longest run (Survival) or Best combo (Timed), Most-used crop and Favorite upgrade (`MODE_STATS`). Under them: `Leaderboard rank comes once the server exists` (`LEADERBOARD_NOTE`).
- **Run history:** a row per recent run (`RUN_HISTORY`): the mode's icon and name, a detail line, the score and when.
- **Almanac:** a card per group (`ALMANAC`: Crops, Power-ups, Events, Upgrades) with its count (`3 / 4`) and every entry's icon; unseen entries are dark silhouettes.
- The bottom tab bar with Profile selected.

### `formatCount(n)`, `profileSummary(player)` (`placeholders.ts`)

`1250` → `1,250`; `["128 runs played", "Almanac: 41 / 90 discovered"]`.

### `cropName(crop): string`, `cropStatsText(crop): string[]`

`Carrot`; `["Grows in 0:15", "Yield 2", "Value 8 each"]` (grow time as `formatClock`, crops per harvest, order value per crop).

### `modeDescription(mode): string`

The second line of `modeButtonText(mode)`: `Last as long as you can`, `Best score in 5:00`.

### `LOCKED_HUB_ROWS`, `HUB_TABS`, `COMING_SOON_TEXT`, `SEED_PLACEHOLDER`

`["Puzzle", "Daily Challenge"]`, `["Hub", "Inventory", "Store", "Profile"]`, `"Coming soon"`, `"Seed: random"`.

### `modeBestText(best): string`

`Best {best}`, or `No best yet` when the mode has no saved score.

### `soundButtonText(soundOn): string`

`Sound: on` or `Sound: off`.

### `PLAYABLE_MODES: GameMode[]`

`["survival", "timed"]`, the modes the picker offers, in order.

### `modeName(mode): string`

`"Survival"`, `"Timed"` or `"Puzzle"`.

### `modeButtonText(mode): string`

Name on the first line, description on the second:

| Mode     | Text                                |
| -------- | ----------------------------------- |
| survival | `Survival\nLast as long as you can` |
| timed    | `Timed\nBest score in 5:00`         |

The Timed length comes from `MODES.timed.runTicks` (`modes.json`), so it stays right if the config changes.

## How to play (HowTo scene)

Four panels, one at a time, from `HOW_TO_PANELS` (`{ title, body }[]`, in `format.ts`): **Orders**, **Storage**, **Upgrades and the shop**, **Events**.

- Over the farm background (`bg-farm`): a wooden title plank, then each panel's title, its body on a parchment card in a wooden frame, and the page count (`howToPageText(i)`: `1 / 4`).
- **Back** goes to the previous panel and is disabled on the first. **Next** goes to the next; on the last panel it reads **Done** and returns to the title screen.
- **Close** (the round × in the top-right corner) returns to the title screen from any panel.
- Keys: Left and Right arrows page, Esc closes.
- It receives `{ mode }` from the title screen and hands it back, so the selected mode stays selected.

## Play screen layout

After the wireframe's play screen (`views/layout.ts` holds the positions), top to bottom, over the grass (`bg-board`):

- **HUD** (wooden bar, `StatsView`): lives as hearts (Survival) or the time left (Timed), the Score pill and the Coins pill, and the pause button; a second row of small icon chips with the rest of `statRows`.
- **Order tickets** (`OrdersView`) in a row.
- The **event / rush banner** (newsprint strip).
- The **plot grid**, between the **power-up tab** on the left edge and the **Buy life / Miracle grow tab** on the right edge.
- The **effects line**, the **crop bar**, the **drawer** sheet.
- The **bottom bar** (wooden): the **Storage** pill, the **Drawer** button and the **Shop** button.

## Pause menu (PauseView)

- The **pause** button (right end of the HUD) or P / Esc pauses. The board is shaded and swallows clicks, as before, and the clock stops.
- On a wooden `Paused` panel, three buttons, top to bottom:
    - **Resume:** unpauses (the same as the corner button, which reads `Resume` while paused).
    - **Restart:** a new run of the same mode on a new random seed, the same as the end-of-run Restart.
    - **Quit:** back to the title screen with this mode selected. The run is dropped and its score is not saved, since it never ended.
- The buttons only show, and only take clicks, while paused.

## Juice

Small animations that follow the state. They never change it: every one is worked out from the state before and after (`src/render/cues.ts`, Phaser-free so it can be unit tested) and only drawn by the views.

`cues(prev, next): Cue[]` compares two states and lists what happened:

| Cue                       | When                                                                                           | Drawn as                                                                           |
| ------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `harvest` (plot)          | a plot that was `ready` is `empty` (the player, Auto harvest or Helpful neighbor harvested it) | the plot punches up in size and a coin pops out of it (`fx-coin-pop-frame1` … 4)   |
| `score` (points, orderId) | `score` went up; `orderId` is the filled order that left, or `null` when none or several did   | `+N` floats up from that order's card and fades, or from the Score row when `null` |
| `lifeLost`                | Survival and `lives` went down                                                                 | the camera shakes briefly                                                          |

Orders slide (`orderChanges(prev, next)`, in `cues.ts`, gives `added` ids and `removed` `{ id, failed }`; an order is failed when it left after its `expiresAt` tick):

- A new order's ticket slides in from the left edge.
- An order that left slides out to the left and fades: a green-tinted `Filled!` ticket when filled, a red-tinted `Failed` one when failed.
- Tickets that move because one before them left glide to their new place.

Timer pulse (`lowTimePulse(state)`): in Timed, during the last `LOW_TIME_SECONDS` (10) of the run, the `Time left` value turns red and swells at the start of each second, shrinking back over the second. It gives a number from 1 (just ticked) down to 0, or `null` when the time is not low (Survival, before the last 10 seconds, or the run is over). It follows the sim's ticks, so it holds still while paused.

- A cue is only worked out between two states of the same run; a restart starts with no cues.
- Nothing is shown for a `harvest` on a plot that no longer exists (the plot count changed).

## Heads-up display (StatsView)

The HUD is drawn from `statRows`. Its first row shows Lives as heart icons (`ui-icon-heart` / `ui-icon-heart-empty` up to `maxLivesFor`; past 6, one heart and `x5`) in Survival, or `Time left` with a stopwatch in Timed, then Score (star) and Coins (coin). Every other row except Mode is a chip on the second row: an icon (`ui-icon-time`, `stat-icon-upgrade` for Level, `stat-icon-combo`, `ui-icon-check` for Filled, `ui-icon-close` for Failed, the crop's icon for each crop) and its value. Mode is not drawn; the screen itself shows which mode is on.

`statRows(state, crops)` gives the rows, in order. The two modes show different stats:

| Row    | Survival                                                   | Timed                                             |
| ------ | ---------------------------------------------------------- | ------------------------------------------------- |
| Mode   | `Survival`                                                 | `Timed`                                           |
| Time   | `Time`: counts **up** from 0:00                            | `Time left`: counts **down** to 0:00              |
| Score  | yes                                                        | yes                                               |
| Combo  | no                                                         | `comboText`: `x1.75 0:05`, or `x1` with no streak |
| Level  | yes, counted from 1                                        | no                                                |
| Lives  | yes, as full and empty hearts up to the cap (`heartsText`) | no                                                |
| Coins  | yes                                                        | yes                                               |
| Filled | yes                                                        | yes                                               |
| Failed | yes                                                        | yes                                               |
| Crops  | one row per crop, sorted                                   | one row per crop, sorted                          |

- Timed has no lives or levels (see [main.md](main.md)), so those rows are left out instead of showing zeros. It shows coins, since orders and selling earn them and rerolls spend them.
- The **Buy life** button only shows in Survival. At the lives cap it reads `Lives full` and is disabled.

## Upgrade pick (UpgradePickView)

Shown over the board while `state.upgradeOffer` is not `null` (Survival only). Cards are parchment, with a ribbon (`ui-card-band`) tinted the tier's colour and labelled with the tier, and the upgrade's picture (`upgradeIcon`).

- A shade covers the board and swallows clicks, like the pause shade. Any plot choosing (fertilizer, Miracle grow, a power-up) stops when it opens.
- Title `Choose an upgrade`, and one card per offered card, side by side.
- Each card's text (`upgradeCardText`): name, tier, the one-line description with the tier's values filled in, and how many copies the player will have after picking it out of `maxCopies`, e.g. `Fast growth
Rare
Crops grow 7% faster
2 / 5`. Non-tiered upgrades show their tier the same way.
- The card's frame is coloured by tier, one colour per tier, so the tier reads at a glance.
- **Untargeted card:** clicking it sends `chooseUpgrade` through `act()`, so it is logged; the view closes and time resumes.
- **Targeted card:** clicking it moves to a second step instead of picking. The title becomes `Choose a plot` or `Choose a crop`.
    - One button per target in `validTargets`, in that order: `Plot 1`, `Plot 2`, … for plot upgrades (`targetText`), crop ids for crop upgrades.
    - Clicking a target sends `chooseUpgrade { upgradeId, target }` through `act()`. A **Back** button returns to the cards without sending anything.
- **Reroll** button under the cards (`rerollText`): `Reroll` and the next reroll's price (`rerollPriceFor`). Disabled when `canReroll` is false. Clicking it sends `rerollOffer` through `act()`; the cards are rebuilt for the new offer, and the price shown rises.
- The game loop does not step while an offer is open. Pause still works on top of it.

## Crop bar (CropBar)

> Day 8b: replaces the plant picker that opened when an empty plot was clicked.

A row of wooden crop tiles on the play screen, always visible while the run is on, one per crop in id order: the crop's picture, its name (`cropName`) and grow time (`formatClock`).

- Clicking a crop selects it (yellow ring and a golden tile). One crop is selected at a time; the first crop is selected when the run starts. Clicking the selected crop again keeps it selected.
- Clicking an empty plot sends `plant { plot, cropId }` with the selected crop through `act()`. The crop stays selected, so several plots can be planted in a row.
- Clicking a ready plot harvests it and a plot with Crows scares them, whatever crop is selected, as before.
- Clicking a growing plot Birds seeded (`SEEDS`) sends `digUp { plot }`. Clicking any other growing plot sends `waterPlot { plot }`, which only works during a Drought; otherwise nothing happens.
- While a plot is being chosen for a power-up, fertilizer or Miracle grow, a plot click does that instead of planting.
- The selected crop is screen state kept by the Game scene, never part of `GameState`, so it is not logged.

## Drawer (BarnView becomes the drawer)

> Day 8b: the barn's selling and fertilizer-making move to the shop page's Storage section.

A parchment sheet above the bottom bar that never pauses the clock. It starts open; the blue **Drawer** button in the bottom bar folds it away and opens it again (the button is yellow while it is open).

- **Storage pill** in the bottom bar, always shown: a crate, `Storage`, the count from `storageText` (`12 / 25`) and a small bar filled by `storageFill`. It turns red and the count adds `FULL` when `isStorageFull`.
- **Fertilize** (`fertilizeText`: how many are held) starts choosing a plot: the plots in `fertilizerTargets` are outlined and the rest dimmed, as for a plot power-up, and the button says `Cancel`. Clicking a highlighted plot sends `useFertilizer`; clicking anything else, Esc, or starting a power-up cancels. Disabled with no fertilizer or nothing to fertilize.
- A fertilized crop shows a fertilizer badge along the top of its plot (`plotOverlays`).
- A plot Lucky clover marked shows a clover badge until its next harvest (`plotOverlays`).
- During a Drought, a growing crop it holds sits on cracked soil (`overlay-drought`), and one a tap is keeping watered shows a rain badge (`plotOverlays`). A crop Birds planted has a bird hopping on it while it grows.
- The drawer is off while paused, while an upgrade offer or the shop page is open, and after the run ends.

## Miracle grow (MiracleGrowView)

A button on the right-hand tab under Buy life, shown only once Miracle grow is owned (both modes): the Miracle grow picture with the text under it (yellow ring while choosing).

- Shows `miracleGrowText`: `Miracle grow` then `ready`, or the time left on the recharge (`formatClock(miracleReadyAt − tick)`).
- Enabled when `miracleTargets` is not empty. Clicking starts choosing a plot: the plots in `miracleTargets` are outlined and the rest dimmed, as for fertilizer, and the button says `Cancel`. Clicking a highlighted plot sends `useMiracleGrow { plot }`; clicking the button again, anything else, Esc, starting a power-up or fertilizer cancels.
- Choosing ends when no plot is a target any more, and when the game pauses, ends or opens an upgrade offer.

## Power-ups (PowerUpBar)

A tab on the left edge of the board with one round slot per power-up slot, in both modes. Hidden when `allowPowerUps` is off. The Game scene starts runs with `allowPowerUps: true` (the Daily Challenge will turn it off).

- One slot per `powerUpSlots`, top to bottom in `powerUps` order. A held power-up shows its badge (`powerup-*`); an empty slot is a dashed circle (`ui-slot-empty`). A slot that can't be used now is faded; the one being aimed has a yellow ring.
- Pointing at a slot, or aiming one, shows `Name: text` (`powerUpButtonText`, with `{seconds}` filled in from `durationFor`, so Long-lasting shows the longer time) on the line under the board, in place of the effects.
- A button is enabled only when `canUsePowerUp` is true for it (with any valid target, for a plot power-up), so the screen and the rules can't disagree.
- **Untargeted power-up:** clicking sends `usePowerUp { slot }` through `act()`.
- **Plot power-up (Ready one):** clicking enters target mode. The plots in `powerUpTargets` are highlighted and the rest greyed out; clicking a highlighted plot sends `usePowerUp { slot, target }` through `act()`. Clicking the button again, Esc (which pauses otherwise) or a click on a dimmed plot cancels without sending anything. Target mode also ends when no plot is a valid target any more, and when the game pauses, ends or opens an upgrade offer. While in target mode a plot click never plants or harvests.
- **Order power-up (Finish one):** the same, on the order cards: the cards in `powerUpTargets` (open order ids) are outlined and the rest dimmed; clicking one sends `usePowerUp { slot, target: orderId }`. A click on any card or plot that isn't a valid target cancels. While in target mode an order click never delivers.
- The bar is covered by the upgrade-pick shade like the rest of the board.

### Active effects

The line under the board lists each lasting effect **started by a power-up** with `endsAt > tick` and the seconds left (`activeEffectText`), e.g. `Order freeze 7s`. Seconds left are `ceil((endsAt − tick) / TICKS_PER_SECOND)`, so it never shows `0s` while the effect still has ticks to run. An effect on its `endsAt` tick has done its last tick and is not listed. While an Order freeze is active, order countdown bars are drawn in a frozen colour. Event effects are shown by the event banner instead, so they are not listed twice. The one exception is Scarecrow, whose guard outlasts its event: while `tick < scarecrowUntil` the line ends with `Scarecrow 45s` (`scarecrowText`). The line shows whenever it has something to list, even with power-ups off.

## Events (EventBanner)

A newsprint strip (`ui-news-banner`) above the plots with the event's icon (`event-*`), shown while `state.event` is not `null`. Hidden when `allowEvents` is off. It never blocks clicks, and moves down to stay clear of the order tickets.

- **News** (`tick < warnAt`, events with `news` only): the banner is the news ticker: plain newsprint with a rolled-up paper and `NEWS  Cold snap on the way` (`newsText`). `eventBannerText` is `null` then. The rush banner stacks above it as it does above an event banner.
- **Warning** (`warnAt <= tick < startsAt`): `eventBannerText` gives `Frost in 4s`, with the seconds until `startsAt` rounded up. A plot event adds its plot: `Moles → Plot 2 in 4s`.
- **Running** (lasting events, `startsAt <= tick < endsAt`): `Frost 6s`, with the seconds until `endsAt` rounded up.
- Instant events show their warning only; on the tick they start the banner is gone.
- The banner is green-tinted for good events and red-tinted for bad ones.

### Plot overlays

Each plot is a garden bed (`plot-soil`) with its crop drawn at its stage: the seed mound for the first quarter of growth, then `crop-*-stage2`, `stage3` from 60%, and `stage4` with a sparkle ring (`fx-ready-glow`) once ready. A growing crop has a growth bar under its bed. Drawn by `PlotsView` from the state:

| When                                       | Overlay                                                                                                        |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Moles announced, on its target plot        | Red outline and the event's icon                                                                               |
| Crows running, on each plot they landed on | A crow hopping on the bed; clicking the plot sends `scareCrows { plot }` through `act()` instead of harvesting |
| Frost running, on each plot not excluded   | Frost over the bed (`overlay-frost`) and a pale blue tint                                                      |
| Sunny spell running                        | A warm tint and a sun badge on every plot                                                                      |
| Worms running, on each plot not excluded   | A worm on the bed                                                                                              |
| Greenhouse plot (`shieldedPlots`)          | A small greenhouse badge, always                                                                               |

### Raccoon (RaccoonView)

While `raccoonAt` finds a raccoon, a red button with the raccoon on it covers the Storage pill in the bottom bar, with `raccoonText`: `Raccoon in the barn!` and `Tap to shoo  4s` on a second line (whole seconds until it leaves, rounding up). Clicking it sends `shooRaccoon` through `act()`. It is hidden otherwise, and doesn't work while paused, while an upgrade offer or the shop is open, or after the run ends.

### Fog

While `isFogged(state)` (a `fog` effect is working): growing plots show `?` instead of their growth bar, and order tickets show `?:??` instead of the time left (`orderFooterText`) and hide their countdown bar. Crop names, amounts and values stay visible.

## Order tickets (OrdersView)

Each open order is a pinned paper ticket (`ui-order-ticket`): its title and tags (`orderTitle`), one row per crop (`orderCropRows`: the crop's icon, `x4` and `have 2`), then the coins it pays and the time left (`orderFooterText`), and a countdown bar that is green, red in its last quarter, and blue while order timers are frozen. A ticket that can be filled now has a green ring; while an order power-up is aimed, the tickets it can fill have a yellow ring and the rest are dimmed.

### `orderCropRows(order, state)`, `orderFooterText(order, state)`

`[{ cropId: "garlic", amount: "x4", have: "have 2" }, …]`, one per crop in `required`; `{ value: "8", time: "0:50" }`, with `?:??` for the time in fog.

## Small orders (OrdersView)

An order Small order halved has `SMALL` after its number on the first line of its card (`Order #4  SMALL`), and so does a Sneak peek card for one (`Next order  SMALL`).

An order Generous customer tipped has `TIP +10` (its `tip`) after any other tags (`Order #4  SMALL TIP +10`).

An order a Mix-up changed has `MIXED` after its other tags, before any tip (`Order #4  SMALL MIXED TIP +10`), so the player sees which order wants something new. It keeps the tag until it is filled or fails.

A Giant order has `GIANT x3` (how many orders it merged) before any other tags (`Order #6  GIANT x3 TIP +4`). Its ticket lists one row per crop, so it is taller than the usual one; its row of tickets takes the height of the tallest. A Giant order is the only open order while it is open, so in practice it never pushes others.

## Rush waves (RushBanner, OrdersView)

Timed only.

- **Banner** (`rushBannerText`), orange-tinted newsprint, in the event banner's spot; while an event banner also shows, it moves up above it. It never takes clicks.
    - During a wave's warning (`upcomingRushWave`): `Rush wave in 3s`, seconds rounded up.
    - While any rush order is open: `Rush wave! 2 left`.
    - Hidden otherwise, in Survival and once the run has ended.
- **Tickets:** a rush order's ticket is tinted orange and has `RUSH` after its number (`Order #5  RUSH`, or `Order #5  RUSH SMALL`).
- **Layout:** up to 3 open orders sit in one row of wide tickets. With more, tickets narrow to 4 a row, list their crops two to a line without the `have` count (the HUD chips show what is held), and the rows stack down; the event and rush banners move down to stay clear of them.

## Sneak peek (OrdersView)

With Sneak peek, a dimmed ticket after the open orders (in the last row's free spot, or under the row when it is full) shows `nextOrderPreview(state, crops)` as `Next order`, one `crop xN` line per crop, and its value (`nextOrderText`). It takes no clicks. Hidden without the upgrade.

The overlay rules come from `plotOverlays(state)` in `format.ts`, which returns one list of overlay names per plot, so they can be unit tested without Phaser.

## Shop page (ShopScene)

> Day 8b: replaces the Day 8 `ShopView` that opened by itself on a schedule (see [shop.md](shop.md)).

A Phaser scene launched over the Game scene (`scene.launch`). The Game scene keeps the `GameState`, the tick loop and the action log; it hands the shop page a way to read the state and its `act()` function, so every move made in the shop is checked by the sim and logged.

- **Shop button** (yellow, with a market stall) at the right end of the bottom bar: `Shop`, with the free restocks banked when there are any (`shopButtonText`: `Shop\n2 free`). Clicking it sends `openShop`; the shop page opens and the clock stops. It is disabled while an upgrade offer is open (the pick comes first), while paused, and after the run ends.
- The page covers the whole screen. At the top, a wooden header: `Shop` with the paused sign, the coins held on a yellow pill, and a round × that closes the page. Then three section buttons, **Shop**, **Storage** and **Your upgrades**, the open one yellow. It opens on **Shop**. A green **Back to farm** button at the bottom (or the ×) sends `closeShop`; the clock resumes. Swiping between sections may come later. (`shopTitleText` is no longer drawn.)
- **Shop section:**
    - **Stock cards** (parchment), one per slot (`shopItemText`): a ribbon in the tier's colour for an upgrade, purple for a power-up, red for a life; the item's picture; and the text: an upgrade as on a pick card (name, tier, line, copy count after buying), a power-up's button text, a life with the hearts after buying, or `Lives full`.
    - Under each card a yellow **Buy** button with a coin and the price (`shopPriceText`: `Buy 18`), disabled when `canBuyAny` is false. A sold card shows `SOLD`; a Maxed card shows `Maxed` on a gold rosette and no button.
    - A targeted upgrade, or Promotion, moves to a second step: `Choose a plot`, `Choose a crop` or `Choose an upgrade to promote`, one button per valid target, and **Back**. Plot targets use `targetText`; Promotion targets show the copy's name and its tier now and after (`promotionTargetText`).
    - **Restock** (`restockText`: `Restock\nfree (2 left)` or `Restock\n10 coins`), disabled when `canRestock` is false, and the progress to the next free restock (`freeRestockText`: `Next free restock in 3 orders`, or `Free restocks full`).
- **Storage section** (moved from the barn): the storage bar; one button per crop with how many are held (`barnCropText`), clicking one selects it; **−** and **+** buttons with the amount between them (`sellAmount` keeps it from 1 to the amount held); **Sell** (`sellButtonText`) and **Sell all**; **Make fertilizer** (`makeFertilizerText`). The barn's HTML amount box is replaced by the Phaser buttons.
- **Your upgrades section:** every owned copy (`ownedUpgradeText`: name, tier, and its plot or crop; a fake copy adds `FAKE`), each with **Sell** and its refund, or the reason it can't be sold (`sellRefundText`: `Sell +15`, `Can't sell`, `Needed by Bigger bumper`, `Barn too full`, or `Fake: 3 orders left` for a fake copy). Past what fits, the list scrolls.
- **Fake cards** (Fake merchant): with Keen eye, a fake card's text ends with a `FAKE` line (`shopItemText`). Without it, it looks like any other card.
- Every button sends its action through `act()`, so it is logged.
- Built as the `Shop` scene (`scenes/Shop.ts`). The Game scene pauses itself (`scene.pause`) while the page is up and resumes on Close, so its keys (P, R, L) wait. Esc closes the page, or goes Back from choosing a target.
- The Shop button sits at the right end of the bottom bar, after the Drawer button.

## End of run (GameOverView)

Shown over the board as soon as `status` is `'ended'`: a wooden panel with trophies either side of the title and the summary on a parchment card.

- Title (`gameOverTitle`): `Game over` in Survival (lives ran out), `Time's up` in Timed.
- Summary (`gameOverText`), one item per line:
    - The score, from `scoreBreakdown` (see [scoring.md](scoring.md)): `Order points 340`, then one line per end-of-run line whose points aren't 0 (`Best combo bonus +140`, `Failed orders -15`, `Coins left +6`), then `Final score 465`.
    - Survival: `Orders filled`, `Orders failed`, `Time survived`, `Level reached`.
    - Timed: `Orders filled`, `Orders failed`, `Best combo` (the longest streak).
    - Last, the high-score line (`bestScoreText(best, newBest, debugged)`): `New best!` when the final score beat the mode's saved best (and was saved), else `Best 465`. A run changed by the debug menu is never saved and shows `Not saved (debugged run)`. The score is recorded once, when the run ends (see [saves.md](saves.md)).
- The HUD's `Score` row shows `GameState.score` (the order points) during the run; the end-of-run lines only appear on the summary.
- Two buttons:
    - **Restart:** a new run of the same mode on a new random seed.
    - **Menu:** back to the mode select, with the mode just played selected.
- The R debug key still restarts the same mode on the same seed.

## Debug overlay

`debugText` also shows the mode: `tick 0  seed 7  survival`. After the debug menu changes the run it adds `  DEBUGGED`, since the run can no longer be replayed.

## Debug menu

A panel of plain HTML controls fixed to the right edge of the page, beside the canvas, for testing by hand. It only exists in the dev build (`import.meta.env.DEV`); a production build has no panel and no key for it.

- A small **Debug** tab on the right edge opens and closes it; so does the backtick key (`` ` ``). It starts closed. It closes when the Game scene ends or restarts.
- It never pauses the game. Pause (P) works as usual, and the menu works while paused.
- Every change goes through [debug.md](debug.md)'s functions. A refused change leaves the run alone and the status line says `Not allowed`.

Three sections, top to bottom:

| Section   | Controls                                                                                                                                                                                                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Events    | Event list (name and good/bad); a plot list, shown only for plot events, listing `eventTargets`; a **Skip warning** checkbox; a **Trigger** button                                                            |
| Upgrades  | Upgrade list (all upgrades, by name); a tier list (every tier, or only the upgrade's own); a target list, shown only for targeted upgrades, listing `validTargets` as `Plot N` or crop ids; an **Add** button |
| Power-ups | Power-up list; an **Add** button                                                                                                                                                                              |

- The plot and target lists follow the state, so they only offer choices the debug functions accept. A button is disabled when its section has nothing to offer (for example, Moles with every plot empty, or power-ups with every slot full).
- The status line at the bottom says what the last click did, for example `Added Frost cover (rare)` or `Triggered Moles → Plot 2`.
- Once any change is accepted, the run is marked debugged: `debugText` shows it, and the L key prints a warning that the log won't replay before printing it.

## Tests (`format.test.ts`)

- `PLAYABLE_MODES` is Survival then Timed.
- `modeName` and `modeButtonText` for each mode; the Timed description follows `MODES.timed.runTicks`.
- `statRows`: the exact rows for Timed, and for Survival; Timed has no Level, Lives or Coins rows, and Survival no Combo row.
- `comboText` shows the multiplier and the time left on the streak, and `x1` with none.
- `gameOverTitle` and `gameOverText` for each mode.
- `debugText` includes the mode, and `DEBUGGED` only when the run was changed by the debug menu.
- `upgradeCardText` shows name, tier, description with that tier's values (a tiered and a non-tiered example, and one with two effects) and the copy count after picking.
- `buyLifeText` shows the price with the `lifePricePct` modifier applied.
- `powerUpButtonText` gives the name, then the text with `{seconds}` filled from `durationFor`, with and without Long-lasting.
- `shownEffects` and `ordersFrozen` leave out an effect on its `endsAt` tick; `shownEffects` lists only power-up effects.
- `newsText` gives the headline from announcement to `warnAt` and `null` after, and for events without news; `eventBannerText` is `null` during the news. `scarecrowText` counts down to `scarecrowUntil`. `plotOverlays` marks `cloverPlots`.
- `eventBannerText` for the warning of an untargeted and a plot event, for a running lasting event, rounding seconds up, and `null` with no event.
- `plotOverlays` for each row of the overlay table, including a shielded plot left out of Frost and Crows.
- `activeEffectText` shows the name and seconds left, rounding up: `1s` with one tick left, `10s` with 100.
- `isFogged` follows the fog effect's working ticks; `plotText` shows `?` for a growing crop in fog; `orderText` shows `?:??` in fog.
- `nextOrderText` lists the next order's crops and value.
- `orderText` and `nextOrderText` add `SMALL` to the title of a halved order; `orderText` adds `TIP +N` after it for a tipped order, and nothing with no tip; `MIXED` comes before the tip on a mixed order.
- `heartsText(lives, max)` shows a full heart per life and an empty one up to the cap; `buyLifeText` says `Lives full` at the cap.
- `plotOverlays` marks every plot Worms are working on.
- The Level row and the game-over level follow `runLevel` (Steady pace).
- Storage, selling, fertilizer and reroll text: see the "Screen text" tests in [economy.md](economy.md). `sellButtonText` shows Premium produce's boosted price, and a Price crash's lower one while it works.
- `miracleGrowText` reads `ready` with no recharge left (and on `miracleReadyAt` itself), and the time left otherwise.
- Shop: `shopItemText` for an upgrade, Promotion, a power-up and a life slot (and `Lives full`); `shopPriceText` follows `itemPrice` (with Discount card) and shows `SOLD` and `Maxed`; `sellRefundText` follows `sellRefund` and gives each refusal's label; `restockText` shows `free` with the count left while a free restock is banked, else the price; `freeRestockText` counts the orders left, and says full when the bank is; `shopButtonText` shows the banked count; `promotionTargetText` shows the tier now and after. (`shopTimerText` went with the running shop.)
- `shopItemText` adds `FAKE` to a fake card only with Keen eye; `ownedUpgradeText` adds `FAKE` to a fake copy; `sellRefundText` shows the orders left on a fake copy.
- `raccoonText` gives the text and seconds left, rounding up, while a raccoon works, and `null` before it starts and on its `endsAt`.
- `modeBestText`, `bestScoreText` (new best, not, debugged) and `soundButtonText`.
- `HOW_TO_PANELS` has the four panels in order, each with a title and body; `howToPageText` counts from 1.

## Tests (`cues.test.ts`)

- `cues`: a harvested plot gives `harvest`; a plot that went from `ready` to `growing` (Moles) does not; a score rise gives `score` with the one filled order's id, or `null` when two orders were filled; a lost life in Survival gives `lifeLost`; two equal states give no cues.
- `orderChanges`: a new id is `added`; an order that left before its `expiresAt` is removed and not failed; one that left after it is failed.
- `lowTimePulse`: `null` in Survival and before the last 10 seconds of a Timed run; 1 on the tick a second starts in the last 10 seconds, falling towards 0 through the second; `null` once the run has ended.

## Open items

- [ ] Garlic has no field art in the art pack (it grows as a sprout and shows its menu portrait when ready); the pack's launch crops are wheat, carrot and pumpkin. Add `crop-garlic-*` art, or change the crop list.
- [ ] Not built from the wireframes yet: the pre-run sheet and the leaderboard pop-up. Crop skins can't be equipped yet.
- [ ] The Store and Profile pages show hard-coded data (`placeholders.ts`): the player's name, avatar and seed currency, lifetime stats, run history, the almanac and the store stock. Replace them once runs are recorded and accounts exist; purchases and name editing are not built.

- [x] A Giant order that merged several crops overflowed its fixed 100 px card. Cards now grow to fit their text.
- [ ] Day 8b layout choices made as defaults, to confirm: the first crop starts selected in the crop bar; the drawer starts open and holds the storage bar and Fertilize only (power-ups, Miracle grow and Buy life stay where they are); Buy life stays on the play screen as well as in the shop.

- [ ] Plot upgrades: pick the plot on the board itself (valid plots highlighted, the rest greyed out) instead of a row of `Plot N` buttons, once a plot upgrade can be offered. Greenhouse is the first (see [events.md](events.md)).

- [x] Combo multiplier in Timed, with a Combo row in the HUD and best combo on the summary.
- [x] Rush waves in Timed (Day 5), with a warning banner.
- [x] High score per mode on the mode select (Day 5 saves).
- [ ] Puzzle in the picker once puzzle levels exist.
