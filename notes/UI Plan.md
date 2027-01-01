# Farming Puzzle Game — UI Plan

Nov 25, 2026 · @uni

## Overview

The game has five out-of-run pages around one hub: Loading leads into the hub, the hub starts runs, and Inventory, Store and Profile sit one tap away on a bottom tab bar. A leaderboard pop-up opens from the hub. The in-run screens (play screen, shop page, free upgrade pick) are set in the design doc; section 6 records the changes the Figma wireframe makes to them.

_(Screen map: 9 screens, hub at the center. The diagram lives in the online version of this doc.)_

A finished run always returns to the hub and writes itself to Profile's run history. The tab pages link back to the hub through the same tab bar.

### Shared parts on every out-of-run page

- Portrait layout at 720 × 1280, the same canvas as the game, scaled to fit the window. Windows wider than tall (computers, tablets held sideways) get a landscape layout: a menu on the left with one wide page beside it, the Play page holding mode select and the run setup together, and a run with the field in the middle, orders on a board to its left, and storage, the shop and upgrades on one to its right (`specs/ui.md`, "Landscape")
- One standard frame on every page (after the hub reference, Dec 2026): a background image with the farm and the Plot Rush banner sign, one framed parchment board, and the bottom tab bar. Switching pages only swaps what is inside the board. No board titles for now
- Top corners: player name on the top-left, meta currency balance and the settings gear on the top-right, over the banner. The paid coins show on the Store page's board
- Bottom tab bar with four tabs: Hub, Inventory, Store, Profile; the current tab is a yellow tile, the others cream tiles, and the bar hides during a run
- Tabs inside the board (Inventory's Crops | Power-ups, Profile's sections) are a segmented control; the selected one is blue
- Tier colors reused from the upgrade cards, so a rare skin and a rare upgrade share a color
- One back gesture or button on every sheet and detail view, returning to the page it opened from
- Anything that is a list scrolls inside its space instead of running off the board: drag or the mouse wheel scrolls it, a thin bar shows the position, and a drag never presses a button in the list. This covers the in-run shop's storage rows and Your upgrades, the Inventory's crops and power-ups, each Store section, Profile's run history and the pre-run selection pages
- Button labels return to their normal style after a tap (a selected tab's outlined text goes back to plain ink when another tab is picked)

## 1. Loading screen

The loading screen covers Phaser's Boot scene while config and art load, then waits for one tap before going to the hub. The tap matters: phone browsers block sound until the player touches the page.

Layout, top to bottom:

1. Game logo, centered in the top third
2. A small looping animation, such as a sprout growing from seed to ready (reuses the crop sprites)
3. Progress bar with a percent, filled from Phaser's load progress
4. One rotating tip, taken from the how-to-play panels (orders, storage, upgrades and the shop, events)
5. Version number in a corner, small

| State | What shows | Player action |
| --- | --- | --- |
| Loading | Progress bar and tip | None |
| Ready, logged in | Bar swaps for a pulsing "Tap to play" | Tap anywhere goes to the hub |
| Ready, not logged in | Bar and tip swap for the login choices under the crop plot | Google, Sign up, Log in, or Play as guest |
| Load failed | "Couldn't load the farm" and a Retry button | Retry reloads the assets |
| First launch | Same as Ready, then the hub opens with a tour of the main tabs | Take or skip the tutorial |

While it loads, the screen also reads saved data from localStorage (high scores, sound setting, run history). If the save is unreadable, start fresh rather than block the game.

## 2. Game hub (landing page)

The hub is home base: one big Play action, a card per mode, and the bottom tabs to every other page. Every session starts and ends here.

Layout, top to bottom:

1. Top corners (shared): player name, meta currency, settings gear
2. Farm banner: a small scene of the player's farm using their equipped crop skins, so skins show up outside a run. A trophy button in its top-left corner opens the leaderboard pop-up
3. Mode cards, stacked vertically: Daily Challenge, Survival, Timed, Puzzle
4. Pre-run sheet, which slides up when a mode card is tapped
5. Bottom tab bar (shared)

### Mode cards

| Mode | Card shows | State |
| --- | --- | --- |
| Daily Challenge | Name, today's modifiers, countdown to the next challenge | Playable |
| Survival | Name, one-line goal ("Last as long as you can"), best score, longest run | Playable |
| Timed | Name, one-line goal ("Top score before the clock runs out"), best score, best combo | Playable |
| Puzzle | Name, star total once levels exist | Locked card, "Coming soon" |

Mode cards don't show leaderboard rank; ranks live in the leaderboard pop-up. The locked Puzzle card stays visible so players know more is coming. It is greyed out and does nothing on tap except a short toast.

### Pre-run sheet

Tapping a playable mode opens a bottom sheet (drawer) instead of starting straight away. Top to bottom:

1. Mode name and its rules in two lines
2. **Standard | Boosted** switch. Standard runs bring no power-ups and go on the Standard leaderboard; Boosted runs bring power-ups and go on the Boosted leaderboard
3. Crops to bring: the 3 crops this run brings (orders only ask for these), with a **Change** button that opens the crop selection page. A run always brings exactly 3 crops (every crop while fewer than 3 are unlocked). The sheet doesn't list every crop: that list lives on the crop page
4. Power-up slots (Boosted only): 3 slots, an empty slot shows "+", a filled one the power-up's badge. Tapping a slot opens the power-up selection page for it. Greyed out when Standard is selected
5. Seed input: an optional text field. Blank means a random seed; typing or pasting a seed replays that run's layout. "Play this seed" in run history opens this sheet with the seed filled in
6. Note: "Boosted runs go on the Boosted leaderboard"
7. Start button

For the Daily Challenge the sheet hides the switch, power-up selector and seed input: the daily run has fixed modifiers, no power-ups and a shared seed.

#### Crop selection page

Opened from the sheet's Change button (or a tap on its crops), over the sheet:

- Title "Crops to bring" and a line saying orders only ask for the crops brought
- A scrolling list with a row per unlocked crop: picture, name, grow time, yield and value, and a Pick / Picked button
- Exactly 3 must be picked. With 3 picked, tapping another says "Unpick a crop first" rather than swapping one out silently
- Footer: the count ("2 / 3 picked", then "Ready: 3 crops") and **Done**, enabled only with 3 picked
- The × closes without keeping changes. The sheet remembers the last run's crops

#### Power-up selection page

Opened by tapping one of the sheet's 3 power-up slots:

- Title "Power-ups" and which slot is being filled
- When the slot holds a power-up, the first row is **Empty slot** with a **Remove** button: a player can bring 0 to 3 power-ups, so emptying a slot is an option
- Then a row per owned power-up that works in this mode: badge, name, what it does, and how many are owned and still free (copies already in the other slots count against it). Its button reads Pick, "In slot" for the slot's own power-up, or "None left"
- Picking (or Remove) fills (or empties) the slot and goes straight back to the sheet
- Pre-loaded power-ups are held from the start of the run. They can fill past the 2 starting slots; until some are used, drops have no free slot

### Other hub entry points

- Leaderboard: the trophy button on the farm banner opens the leaderboard pop-up
- How to play: a small "?" button that opens the 4 how-to-play panels
- Settings (gear): sound on/off, music on/off, reset save data (with a confirm)
- New-best toast: after a run that beat a high score, the matching mode card glows once on return

### Leaderboard pop-up

A pop-up over the dimmed hub with a close button and three tabs in this order: **Daily, Survival, Timed**.

- Daily tab: a strip with today's challenge and a countdown to the next board, then the board. No Standard / Boosted switch, since the daily run has no power-ups
- Survival and Timed tabs: a **Standard | Boosted** switch above the board
- Each board: the top entries with gold, silver and bronze badges for the top 3, then the player's own row pinned at the bottom
- Needs the server; until then the trophy button can show "Coming soon"

## 3. Inventory

Inventory shows what the player owns between runs, in two tabs: **Crops** and **Power-ups** (skins live in each crop's row, so there is no Skins tab). It is a page to browse and equip, not to buy: buying lives in the store, and each tab links there when something is missing.

### Crops tab

One full-width row per crop, unlocked first, then locked ones.

| Row part | Unlocked crop | Locked crop |
| --- | --- | --- |
| Picture (left, on a cream square) | Crop in its equipped skin | Dark silhouette |
| Name | Shown | Shown |
| Level | Level and an XP bar under the name | Hidden |
| Skins | A row of skin slots: the default skin always first, then the others | Hidden |
| Action | Tap the picture for the crop pop-up | "Unlock for X points" button |

Growth time and yield are not on the row; they are in the crop pop-up.

**Skin slots.** The equipped skin has a yellow border; an owned skin is a plain slot; a skin not owned is greyed out with a padlock. Tapping an owned skin asks first ("Equip Ruby carrot?") so a skin is never equipped by accident. Tapping a locked one says where to get it (store price or "From mystery boxes"). When a crop has more skins than fit, the row shows the first few and a "+N" slot that opens all of that crop's skins in a pop-up (a scrolling grid), rather than scrolling the row sideways inside a scrolling page.

**Crop pop-up** (tap the crop's picture): the crop's growth time, yield, order value and fertilizer rate, side by side for a Classic run (with this crop's level bonus) and a Standard run (base values, no bonus); its level, XP bar and the Level up button; its tradeoff line; and how often it has been planted and harvested across all runs.

### Power-ups tab

Power-ups can be pre-loaded before a run from the pre-run sheet, so this tab ships with that selector.

- Cards, 3 per row, in two groups under small headings: **Lasting** and **Instant**
- Only power-ups the player owns are shown. Each card: icon, name and count owned (×3)
- Tapping a card opens a pop-up with the details: what it does, how long it lasts (lasting ones), and how many are owned

### Empty and edge states

- A crop with only its default skin: the default slot shows equipped, and the rest of the row is a "Get more in the store" link
- No power-ups owned: a short line saying the player has none yet and how to get them (they drop from harvests during a run, or from the store)

## 4. Profile

Profile is the player's record: a header, then three tabs for Stats, Run history and the Almanac (everything discovered so far). It is read-only apart from editing the player name.

### Header

Player name (tap to edit), a small avatar or favorite crop icon, total runs played, and Almanac progress as one number ("41 / 90 discovered").

### Stats tab

One card per mode, so Survival and Timed numbers never mix.

| Stat | Survival | Timed |
| --- | --- | --- |
| Best score | Yes | Yes |
| Runs played | Yes | Yes |
| Orders filled / failed | Yes | Yes |
| Longest run (time survived) | Yes | No |
| Best combo | No | Yes |
| Most-used crop | Yes | Yes |
| Favorite upgrade (picked most often) | Yes | Yes |

Once the server exists, each card links to that mode's tab in the leaderboard pop-up (Standard and Boosted boards).

### Run history tab

A scrolling list of past runs, newest first, with a mode filter (All, Survival, Timed). The server keeps every checked run; the page shows the last 50 of each mode.

- Each row: mode icon, score, run length, orders filled, date, and a "New best" tag where it applies
- Tapping a row opens the run detail: upgrades taken (with tiers), power-ups used, events that hit, the cause of the end (last life lost or timer out) and the seed
- "Play this seed" button on the detail, which opens the pre-run sheet with the seed filled in (every run's seed and action log are already saved)

### Almanac tab

The discovery list: three sections for Power-ups, Events and Upgrades, each with a count ("9 / 14"). An entry unlocks the first time the player sees it in a run.

| Entry state | Shows |
| --- | --- |
| Discovered | Icon, name, effect, kind (lasting or instant; good or bad; tier range), times seen |
| Not yet seen | Silhouette and "???" |

Events also show the upgrade that counters them once both are discovered (for example Frost and Frost cover), which teaches the counter system without a tutorial.

## 5. Store

The store is the between-runs shop, where meta currency and (later) paid coins are spent. It is separate from the in-run shop page, which uses in-run coins and opens during play; the two should look related but never share a screen, so players don't mix up the currencies.

Layout, top to bottom:

1. Both balances: meta currency in the shared top corner, and the paid coins on a strip at the top of the store's board, with a "+" that opens the Coins section (a stand-in balance until monetization ships)
2. Section buttons: Featured, Skins, Crops, Power-ups, Coins
3. A grid of item cards for the chosen section, scrolling when a section has more than fits

| Section | What it sells | Paid with | Ships |
| --- | --- | --- | --- |
| Featured | A few rotating skins and any current bundle | Either currency | With skins |
| Skins | Every skin, grouped by crop, with a preview of all three growth stages | Paid coins (design doc), maybe meta currency too | After launch |
| Crops | Crop unlocks (same unlock as the Inventory button) | Unlock points | After launch |
| Power-ups | Power-ups to pre-load before a run | Meta currency or paid coins (TBD) | After launch, with the pre-run power-up selector |
| Coins | Currency packs and return packs | Real money | Later, needs the server |

Mystery boxes are never sold here. They stay free rewards for finishing a mode, so the store can show them only as "Earn by finishing runs".

### Buying flow

1. Tap an item card to open a preview sheet: the item, its price, and the balance after buying
2. Confirm button; disabled with "Not enough" when the balance is short, plus a link to the Coins section
3. While the server verifies the purchase, the button shows a spinner; the balance never changes on the device first
4. Success: the item shows "Owned" and an Equip button (skins) or a count (power-ups)
5. Failure: the balance is unchanged and a Retry button shows

Item cards marked with a paid-coin power-up tag remind the player that bringing it puts the run on the Boosted leaderboard.

## 6. In-run screens (wireframe changes)

The Figma wireframe changes two in-run screens from the design doc: the play screen and the shop page. The free upgrade pick pop-up is unchanged apart from its cards (Dec 8, 2026): the coloured ribbon carries the upgrade's name, with no tier text (the colour is the tier), and under the description a green line says what picking it changes, e.g. "Growth time 100% → 95%". Shop cards do the same.

### Play screen

- **Header, one row:** lives as hearts in Survival or time left in Timed, orders completed, score, coins, pause
- **News ticker** under the header for event warnings; it never stops play
- **Orders:** a row of order cards, each with the crops wanted (one row per crop, so an order for two crops is a row taller), a countdown bar (green, then orange when time is short), reward and time left. Orders arrive one at a time, so the row often has free places; the next free place says when the next order comes ("Next order in 0:05")
- **Plots:** up to 15, in 5 rows of 3, centered. Plots unlock during play and stay hidden until unlocked, so a new run shows only the unlocked rows. Plot art uses a slightly angled front view
- **Power-ups tab** on the left edge with the held power-up slots; it may overlap the outer plots
- **Crop bar:** always visible; the selected crop stays selected so several plots can be planted in a row
- **Bottom bar:** Storage (count and limit, e.g. 6 / 12), Drawer button, Shop button. This replaces the side Shop tab and drawer handle in the current wireframe

Not yet in Figma: the one-row header and the bottom bar. The wireframe still shows a two-row header and a side Shop tab.

### Shop page

Two tabs instead of the design doc's three sections. Opening the page pauses the clock; "Back to farm" resumes it.

- **Shop:** 6 items in 2 rows of 3 (upgrades, power-ups and, in Survival, lives), each with a tier band carrying the name (no tier text), icon, effect, what buying it changes ("Growth time 100% → 95%") and price. Maxed items stay on show, greyed out. Below: the restock button, free restocks banked and progress to the next one. Below that, storage: a storage bar, fertilizer held, and a row per crop with Sell and Compost buttons
- **Your upgrades:** one row per owned upgrade with an image, tier stripe, effect and a Sell back button, in a scrolling list (the storage rows under the shop's stock scroll the same way)

## 7. Build order and open questions

The 14-day build has only 1.5 hours for menus on Day 13, so ship a slim version of each screen at launch and fill them in as the after-launch systems arrive. Everything in the launch column runs on localStorage and lives in src/app/.

| Screen | In the 14-day build | After launch | Data it needs |
| --- | --- | --- | --- |
| Loading | Logo, progress bar, tap to start, load error | Rotating tips, sprout animation | Asset load progress, save data |
| Hub | Survival and Timed cards with best scores, Start, settings, how to play | Puzzle goes live; pre-run sheet with Standard / Boosted, crop picks, power-ups and seed; leaderboard pop-up | High scores per mode, settings |
| Profile | Stats cards and run history (local) | Almanac, Play this seed, leaderboard rank | Run summaries, seeds, discovery flags |
| Inventory | Hidden, or Crops tab read-only for the 3 crops | Skins, crop unlocks, power-ups | Owned skins, unlocked crops, power-up counts |
| Store | Hidden | Skins and crop unlocks first, then paid coins | Server-owned balances, catalog |

If Day 13 runs short, the hub alone is enough at launch: the run summary screen already shows the last run, and Profile can wait a week.

### Open questions

- [ ] What is the meta currency called, and how much does a finished run pay?
- [ ] Are crop unlocks paid with meta currency or with separate unlock points?
- [ ] Can skins be bought with meta currency, or only with paid coins?
- [ ] How many pre-loaded power-up slots does a Boosted run get (the wireframe shows 3)?
- [ ] Does a run started from a typed seed count on the leaderboards, or is it practice only?
- [ ] The wireframe shows the Daily Challenge as playable: is it in the 14-day build, or after launch with the server?
- [x] Does the Almanac include upgrades, or only power-ups and events? All three (Dec 29, 2026).
- [ ] How many past runs to keep in history (50 is a placeholder)?
- [ ] Can power-ups be upgraded? If so, the power-up pop-up gets a level and an upgrade button, like the crop pop-up
- [ ] The Store still tags power-ups bought with paid coins (Boosted reminder) while Inventory no longer does: keep the Store tag?
