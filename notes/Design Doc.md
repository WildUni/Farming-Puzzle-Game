# Farming Puzzle Game — Design Doc

Nov 15, 2026 · @uni

## Overview

Players fill timed crop orders by choosing what to plant and when, on a limited number of plots. Order countdowns and plant growth both run in real seconds. Each crop has its own growth time and yield, so every order is a small scheduling puzzle.

## Decided

The game has three modes built on the same loop, plus shared systems for events, crops and rewards.

### Modes

| Mode | Goal | How it ends | Mode-specific features |
| --- | --- | --- | --- |
| Survival | Last as long as possible | Lives run out | Limited lives; coins buy lives back |
| Timed | Highest score in a set time | Timer runs out (it is never extended) | Orders arrive every few seconds up to a cap; combo multiplier; rush waves that grow over the run |
| Puzzle | Solve handcrafted levels | Order filled or failed | Orders and time limits shown before the start; plan first, then play in real time |
|  |  |  |  |

### Systems

- **Upgrades:** available in both Survival and Timed. Every few orders the player picks 1 of 3 for free. Paying in-run coins rerolls the 3 choices, as many times as the player can afford. Each reroll of the same pick costs more than the last, and the price goes back to its base on the next pick.
- **Shop:** a second upgrade system where players spend in-run coins on the specific upgrades they want, so they can build toward a plan instead of relying on the free picks. It shows 6 items at a time (2 rows of 3) and also sells power-ups and, in Survival, lives. Players can also sell an owned upgrade back for coins. The shop can be opened at any time, and opening it pauses the clock in both modes. The stock only changes when the player restocks, so an item they are saving up for never disappears. Filling orders earns free restocks: one for every 7 filled orders (the number is per mode in config), banked up to 2; while the bank is full, filled orders don't count toward the next one. Free restocks are always used first; with none banked, a restock costs a fixed price in coins (it doesn't rise, and paid restocks aren't capped). The first stock is drawn the first time the shop is opened. The shop can't be opened while a free upgrade pick is waiting: the pick comes first. How prices rise is an open question. See Screen layout below.
- **Buying lives:** the price rises each time, or scales with elapsed time, depending on mode.
- **Power-ups:** available in both Survival and Timed. Dropped randomly from harvests or bought with coins. Can also be pre-loaded before a run from the pre-run sheet, which makes the run a Boosted run (see Leaderboards); which currency buys them is TBD.
- **Currencies:** in-run coins have three uses during a run: the shop, rerolling the free upgrade pick, and lives (Survival only). They reset when the run ends. Meta currency (earned from finished runs) and paid coins (bought with real money) carry over between runs.
- **Plots:** limited, so players must choose what to plant. A farm has at most 15 plots, in 5 rows of 3. A run starts with 6 (2 rows); more unlock only through the Extra plot upgrade, a full row of 3 at a time, and a plot stays hidden until it is unlocked.
- **Storage:** a limit on how many harvested crops the player can hold. Storage upgrades raise it. When storage is full, the player can't harvest until they free up space: sell crops for coins, turn some crops into fertilizer, or raise their storage. Selling crops and making fertilizer happen in the storage part of the shop page's Shop tab; using fertilizer on a plot happens from the drawer on the play screen. Fertilizer speeds up growth for one crop on one plot. Each crop has its own fertilizer rate: how many of that crop make one fertilizer, so a pumpkin is worth more fertilizer than a garlic. Making and using fertilizer needs the Compost upgrade (epic, not tiered); a config switch can make it a basic action instead. Each mode has its own storage limit.
- **Events:** bad events (hindrances such as weeds, crows, picky customers and blocked plots) and good events. Every event gives a warning before it hits; some are announced by a news broadcast or newspaper. See Events (draft) below. Events with tradeoffs are planned (TBD).
- **Crops:** players earn points to unlock new crops with different tradeoffs. Before a run, players pick which crops to bring, and orders only ask for those crops.
- **Daily Challenge:** fixed modifiers (starting upgrades, boosts, selected crops), no power-ups, and a shared random seed so every player gets the same run. Has its own leaderboard.
- **Standard modes:** Standard Survival and Standard Timed play like Survival and Timed, but power-ups never drop, can't be pre-loaded, and crop level bonuses don't apply. They are the pure-skill modes, picked with the Classic | Standard switch on the pre-run sheet, and keep their own high scores.
- **Crop levels:** each crop has a level from 1 to 9, kept between runs. Each level above 1 cuts the crop's growth time (4% a level for now), and every 3 levels add one crop per harvest. Crops earn XP from runs: for each crop, 10 XP per filled order it was delivered in, plus 1 XP per 100 points of the run's final score if it was delivered at least once (Standard runs earn XP too). Levels can also be bought with meta currency on the Inventory page. Level bonuses apply only in Classic runs. Crop skins will give bonuses as well (later).
- **Leaderboards:** high scores per mode, split into Standard and Boosted boards. Standard boards hold the Standard modes; a Classic run counts there too when it brings no pre-loaded power-ups and no levelled crops, and is Boosted otherwise. The Daily Challenge has its own board. All boards open from the leaderboard pop-up on the hub.
- **Collectibles:** mystery boxes after a finished mode grant cosmetic skins or small boosts.
- **Scoring:** calculated on the player's device for now.

### Screen layout

The game has two screens during a run: the play screen and the shop page. The Figma wireframe and section 6 of the UI plan show the layout.

- **Play screen:** a one-row header (lives in Survival or time left in Timed, orders completed, score, coins, pause), a news ticker, orders, up to 15 plots, and the crop bar, which is always visible. The player selects a crop in the crop bar, then clicks plots to plant it; the crop stays selected, so several plots can be planted in a row without picking the crop again. Clicking a ready plot harvests it as before. Held power-ups sit in a tab on the left edge.
- **Bottom bar:** storage (count and limit), the Drawer button and the Shop button.
- **Drawer:** opened with the Drawer button, a panel along the bottom of the play screen that does not pause the clock. It holds actions that need the board, such as using fertilizer on a plot.
- **Shop page:** opened at any time with the Shop button in the bottom bar; opening it pauses the clock in both modes, and closing it ("Back to farm") resumes play. It has two tabs:
  - **Shop:** 6 items in 2 rows of 3: upgrades and power-ups (and lives in Survival) to buy. An item that can no longer be bought (its stat is capped, or it reached its copy limit) stays on show, marked "Maxed". Below the items: a Restock button (free while a free restock is banked, otherwise its coin price), the free restocks banked, and how many more filled orders earn the next one. Below that, storage: the crops held, with selling and making fertilizer.
  - **Your upgrades:** the upgrades the player owns, each with its picture, with selling them back.
  - **Moving between tabs:** tab buttons for now. Swiping may come later.
- **Free upgrade pick:** stays a pop-up over the play screen, since it is a choice the player must make, not a page to browse.

## Upgrades (draft)

Most upgrades come in five tiers: common, uncommon, rare, epic and legendary. A few are not tiered: they exist at one tier only, which tier TBD. A higher tier is a stronger version of the same effect. For example, Fast growth might give +2% growth speed at common and +20% at legendary. Higher tiers show up less often and cost more in the shop. All values are TBD.

Survival and Timed each have their own pool, and some upgrades are in both. The free pick draws from the current mode's pool. The shop draws from the same pool, plus shop-only upgrades.

Upgrades stack, but each stat has a cap on its total change. An upgrade that would pass the cap only adds what is left. For example, if growth time can drop by at most 80% and the player is at 75%, a 10% upgrade adds only 5%. Caps per stat are TBD.

Once a stat reaches its cap, upgrades for it stop being offered, in both the free pick and the shop. Non-tiered upgrades have a maximum number of copies per run instead (for example, max 1 Sneak peek); once the player holds that many, the upgrade stops being offered too.

| Upgrade | Effect | What improves with tier | Pool |
| --- | --- | --- | --- |
| Fast growth | All crops grow faster | Growth speed bonus | Both modes |
| Bumper harvest | A harvest sometimes yields an extra crop | Chance of an extra crop | Both modes |
| Patient customers | Order timers last longer | Extra time per order | Both modes |
| Big tips | Filled orders pay more coins | Coin bonus per order | Both modes |
| Lucky drops | Harvests drop power-ups more often | Drop chance | Both modes |
| Early warning | Events warn earlier before they hit | Not tiered (one tier, TBD) | Both modes |
| Favorite crop | One chosen crop grows faster and yields more | Size of the bonus | Both modes |
| Bigger bumper | Bumper harvest gives more extra crops when it triggers | Extra crops per trigger | Both modes |
| Small order | A new order sometimes asks for fewer crops | Chance to shrink an order | Both modes |
| Good fortune | Good events happen more often | Good event chance | Both modes |
| Calm skies | Bad events happen less often | Bad event chance cut | Both modes |
| Premium produce | Crops sell for more | Sell price bonus | Both modes |
| Sneak peek | See the next order before it arrives | Not tiered (one tier, TBD) | Both modes |
| Compost | Lets the player turn crops into fertilizer and use it to speed up a growing crop | Not tiered (epic) | Both modes |
| Pest control | Certain bad events never happen again this run (candidates: Drought, Birds, Crows) | Not tiered (one tier, TBD) | Both modes |
| Miracle grow | A button that instantly finishes one plot, then recharges | Shorter recharge | Both modes |
| Early bird | Filling an order with lots of time left pays a bonus | Bonus size | Both modes |
| Greenhouse | One chosen plot is safe from bad events | Not tiered (one tier, TBD) | Both modes |
| Long-lasting | Power-ups last longer | Extra duration | Both modes |
| Big pockets | Carry one extra power-up | Not tiered (one tier, TBD) | Both modes |
| Bigger barn | Storage holds more crops | Extra capacity | Both modes |
| Rainmaker | Rain shower cuts more growth time | Seconds cut | Both modes |
| Long summer | Sunny spell lasts longer | Extra duration | Both modes |
| Worm farm | Worms give even more extra crops | Extra crops | Both modes |
| Four-leaf | Lucky clover hits more than one plot | Plots affected | Both modes |
| Good neighbors | Helpful neighbor also replants the plots they harvest | Not tiered (one tier, TBD) | Both modes |
| Big spender | Generous customer pays even more | Coin bonus | Both modes |
| Irrigation | Drought needs fewer taps to keep crops growing | Taps saved | Both modes |
| Frost cover | Frost stops growth for less time | Seconds saved | Both modes |
| Bird net | Birds drop seeds on fewer plots | Plots protected | Both modes |
| Crow decoy | Crows block harvesting for less time | Seconds saved | Both modes |
| Mole traps | A chance to stop Moles before they steal | Block chance | Both modes |
| Guard dog | The Raccoon moves more slowly, so it is easier to tap away | Slowdown | Both modes |
| Root cellar | Rot removes a smaller share of storage | Share saved | Both modes |
| Lantern | Fog lasts less time | Seconds saved | Both modes |
| Clear orders | A Mix-up keeps some of the original crops | Crops kept | Both modes |
| Price floor | A Price crash drops prices less | Price protected | Both modes |
| Calm nerves | Emergency orders give a bit more time | Extra seconds | Both modes |
| Keen eye | Reveals the Fake merchant | Not tiered (one tier, TBD) | Both modes |
| Festival spirit | Festival orders need fewer extra crops | Crop cut | Both modes |
| Weed killer | Fewer weeds during Overgrowth | Weed cut | Both modes |
| Haggler | Bulk buyer pays a better price | Price bonus | Both modes |
| Loaded coin | Better odds on Coin flip | Odds boost | Both modes |
| Second chance | A failed order sometimes costs no life | Chance to keep the life | Survival |
| Life discount | Lives cost less to buy back | Price cut | Survival |
| Steady pace | Difficulty rises more slowly | How much slower | Survival |
| Extra heart | +1 to maximum lives | Not tiered (one tier, TBD) | Survival |
| Last stand | Crops grow faster while the player is on their last life | Speed bonus | Survival |
| Second wind | After losing a life, the next order has a longer timer | Extra order time | Survival |
| Combo keeper | The combo multiplier survives a missed order | Misses forgiven, or grace time | Timed |
| Combo builder | The combo multiplier climbs faster | Climb rate | Timed |
| Rush pay | Rush waves pay more points | Points bonus | Timed |
| Head start | Combos start above 1x | Starting multiplier | Timed |
| Grand finale | Points are boosted in the last 30 seconds | Points bonus | Timed |
| Double delivery | Filling two orders back to back pays extra | Bonus size | Timed |
| Extra plot | A row of 3 more plots to plant on (up to 3 copies) | Not tiered (one tier, TBD) | Shop only |
| Interest | Unspent coins grow every 30 s of play, by at most 15 coins each time (numbers to tune); the clock it counts stops while the shop is open | Interest rate | Shop only |
| Discount card | Shop prices drop | Price cut | Shop only |
| Lucky stars | Free picks roll higher tiers more often | Tier odds boost | Shop only |
| Rich soil | One chosen plot yields extra crops | Not tiered (one tier, TBD) | Shop only |
| Quick soil | One chosen plot grows crops a fixed number of seconds faster | Not tiered (one tier, TBD) | Shop only |
| Auto-harvester | One chosen plot harvests itself when crops are ready | Not tiered (one tier, TBD) | Shop only |
| Promotion | Raise one owned upgrade by one tier | Not tiered (one tier, TBD) | Shop only |
| Free restock | Each free restock earned from orders comes as two instead of one (still up to the bank cap) | Not tiered (one tier, TBD) | Shop only |
| Fast restock | Fewer filled orders are needed to earn a free restock | Orders saved | Shop only |
| Rain check | More free restocks can be banked | Extra bank slots | Shop only |

## Power-ups (draft)

Power-ups are either lasting (they work for a while) or instant (they happen right away). Every power-up is available in both Survival and Timed (coin power-ups included, since Timed orders pay coins), but not in the Daily Challenge. Durations and amounts are TBD.

| Power-up | Type | Effect | Notes |
| --- | --- | --- | --- |
| Order freeze | Lasting | Order timers stop for a while | The run timer keeps running |
| Combo freeze | Lasting | The combo timer stops for a while | Timed only |
| Auto harvest | Lasting | Ripe crops harvest themselves for a while | Can fill storage fast |
| Good omen | Lasting | Calls a random good event |  |
| Growth boost | Instant | Cuts the remaining growth time of all crops, by a percent or by seconds | Close to Ready one; may keep only one of the two |
| Ready all | Instant | All crops on the field are ready to harvest |  |
| Ready one | Instant | One chosen crop is ready to harvest |  |
| Finish one | Instant | Completes one current order |  |
| Finish all | Instant | Completes all current orders | Skips the puzzle: make it very rare, or give no combo or points bonus (TBD) |
| Gold rush | Lasting | Every order pays extra coins for a while |  |
| Coin bag | Instant | Grants coins |  |
| Merchant call | Instant | Calls the merchant: grants one free restock | The shop is always open, so it grants a restock instead of opening the shop; up to the bank cap |
| Giant order | Instant | Removes all current orders and creates one giant order that pays more coins. No new orders arrive until it is done | Failing it counts as a failed order, plus a mode penalty: in Survival, even more orders arrive; in Timed, no orders arrive for a short time |
| Clean slate | Instant | Removes all crops from the field so the player can replant | Clears seeds dropped by Birds |

## Events (draft)

Events are good or bad, and every one gives a warning before it hits. Every event happens in both Survival and Timed. Some are announced by a news broadcast or newspaper: a small ticker or banner that does not stop play. The Early warning upgrade makes the news arrive sooner. Durations and amounts are TBD.

| Event | Kind | Effect | Notes |
| --- | --- | --- | --- |
| Rain shower | Good | Cuts the remaining growth time of crops by a few seconds |  |
| Worms | Good | Enriched soil gives extra yield |  |
| Scarecrow | Good | Blocks some bad events for a while |  |
| Sunny spell | Good | All crops grow faster for a while | Lasting, unlike Rain shower's one-time cut |
| Generous customer | Good | A random order pays extra coins |  |
| Lucky clover | Good | One random plot gives double crops on its next harvest |  |
| Helpful neighbor | Good | Harvests all ripe crops for the player | Storage limits still apply |
| Slow day | Good | Order timers tick more slowly for a while | The run timer is not affected |
| Drought | Bad | Crops only keep growing while the player taps them | Keep it short so it doesn't become a chore |
| Birds | Bad | Drop random seeds on empty plots | Players need a way to dig them up (Clean slate helps) |
| Crows | Bad | Prevent harvesting |  |
| Emergency order | Bad | A forced order with a shorter timer than usual | Unlike Rush order, which the player can skip |
| Fake merchant | Bad | Sells fake upgrades with negative effects | Hinted by the news, or revealed by an upgrade (TBD); fake effects wear off after a few orders (TBD) |
| Frost | Bad | Crops stop growing for a few seconds | Tapping doesn't help, unlike Drought |
| Moles | Bad | Steal the crop from one plot, which has to start over |  |
| Raccoon | Bad | Takes crops from storage unless the player taps it away in time |  |
| Rot | Bad | A percentage of the crops in storage is removed | Pushes players to use or sell stored crops |
| Fog | Bad | Growth timers or order details are hidden for a while |  |
| Mix-up | Bad | One order changes which crops it wants partway through |  |
| Price crash | Bad | Crops sell for less for a while | Works against Premium produce |

## Design notes

### Ending a Survival run

Difficulty keeps rising until the player runs out of lives: tighter timers, more orders at once, orders arriving closer together, more orders asking for two crops, and more frequent events. Rising life prices make sure every run ends eventually.

The ramp is deliberately slow (Dec 8, 2026): a level takes 6 filled orders, and each level changes the order rules only a little, so the last hand-tuned level comes after about 48 filled orders instead of 30. See `specs/difficulty.md` for the table.

**There is no last level** (Dec 8, 2026). A strong farm could hold the last hand-tuned level for ever, so past it every level gets a step harder on its own: less time per order (down to 15 s), more orders open (up to 6), orders arriving closer together (down to 3 s), more mixed orders (up to 60%), and amounts that keep rising with no limit. That last one is what makes every run end, however good the build.

**Bad events grow likelier** as the run goes on: the good-event chance (40%) drops 5 points for every 10 filled orders, down to 10% after 60. Good fortune still adds on top.

### How orders arrive

- **One at a time.** Orders don't refill every free place at once. A new order arrives every few seconds (Survival: 20 s on level 1 down to 6 s on the last; Timed: 8 s), up to the most the board can hold (the level's open-order count, 3 in Timed). An empty board gets an order at once, and while the board is full the clock waits, so a freed place fills a few seconds later. The board often shows fewer than its most, which gives the player room to breathe after a good stretch.
- **Mixed orders.** An order can ask for two crops, for example 2 garlic + 1 carrot. The total amount is the same as a one-crop order's; it is split between the two. They only ask for crops the player brought. Survival starts with none and brings them in from level 2 (10%, rising to 40%); Timed has a flat 25%.
- **Rush waves (Timed).** Rush orders sit outside the cap, so a wave never stops regular orders arriving. Later waves bring more: 2, then 3, then 4 (one more every 90 s of the run, at most 4).

There is no early cash-out. A Survival run only ends when the player runs out of lives.

### Puzzle mode

- Star ratings (finished, finished fast, finished with crops to spare) give a reason to replay solved puzzles.
- Keep the plan visible during play, or allow a quick peek, so a forgotten detail doesn't ruin the run.

### Leaderboards

The Boosted board will favor players who have saved more currency from past runs. The Standard board is the pure-skill board.

### Seed and action log

Save each run's random seed and a log of the player's actions. A server can then replay the log to check scores later. The same log helps with the daily challenge and with debugging. Players can also type a seed into the pre-run sheet to replay a run's layout; "Play this seed" in run history fills it in.

## Tradeoff event ideas

These are candidates, not yet decided. Each one asks the player to give something up for a gain.

| Event | Gain | Cost |
| --- | --- | --- |
| Traveling merchant | A rare seed or a power-up | Spends harvested crops needed for current orders |
| Bee swarm | All plots grow 50% faster for 20 s | No harvesting while the bees are there |
| Market day | One crop type pays double for a while | Plots must be switched over in time |
| Golden seed | A very large reward | Very slow; takes up a plot for a long time |
| Rush order | A huge reward | A very short timer; take it or skip it |
| Festival | Orders pay triple | Orders ask for twice as many crops |
| Overgrowth | Crops grow faster | Weeds show up more often |
| Bulk buyer | Buys everything in storage, freeing all the space at once | Pays a low price per crop |
| Coin flip | A chance to double the coins bet | A chance to lose them |

## Monetization (later)

Paid coins, bought with real money, carry over between runs and are separate from both in-run coins and meta currency (name TBD). They spend on skins, power-ups and return packs. None of this ships at launch.

| Item | What the player gets | Paid with |
| --- | --- | --- |
| Currency pack | A set amount of paid currency | Real money |
| Skin | A cosmetic look, no gameplay effect | Paid currency |
| Power-up | A boost for one run | Paid currency |
| Return pack | Currency paid back as the player reaches gameplay goals | Paid coins or real money (TBD) |

### Payments

- **iOS and Android:** currency packs are consumable in-app purchases through Apple and Google Play. RevenueCat's Capacitor plugin handles both stores.
- **Web:** Stripe checkout.
- **US iOS links to web checkout:** allowed, but Apple's in-app purchase must still be offered. The rules are still changing in court; recheck before launch.

### Rules this sets

- **The server owns the balance.** A purchase is verified on the server (RevenueCat webhook to Supabase) before currency is granted. Spending also happens on the server; the device never writes the balance.
- **Leaderboards stay fair.** Power-ups bought with paid currency count only on the Boosted board. The Standard board and the Daily Challenge stay free of them.
- **Mystery boxes are not sold.** They stay free rewards for finishing a mode, which avoids loot-box rules (published odds, bans in some countries).
- **Return packs pay out by goals, not chance.** A fixed payout per goal keeps them from counting as loot boxes.

## Backend (draft)

Vercel serves the game as a static site, and Supabase holds everything else: player identity, submitted runs, leaderboards, the daily seed and, later, the coin balance. No game logic runs on Vercel. Accounts, checked runs and leaderboards are built (Dec 2026, `specs/online.md`) and running on Supabase; putting the website on Vercel is described in `notes/Deploy.md`; the Daily Challenge and purchases are not built.

| Piece | Runs on | What it does |
| --- | --- | --- |
| Web build | Vercel, static `dist/` from `npm run build` | Serves the game, with a preview link for each pull request |
| Player identity | Supabase Auth: anonymous, Google, and email with a password; Apple later | Gives every player a user id, guests included. Creating an account links a login to that same id |
| Run check | Supabase Edge Functions `start-run` and `submit-run` | Replays the seed and action log with the same `src/sim` code and stores a summary of the run |
| Data | Supabase Postgres | Profiles, runs, leaderboard views and daily challenges; later the wallet and purchases |
| Daily seed | One Postgres row per date, written by a scheduled job | Gives everyone the same seed and modifiers that day |
| Purchases (later) | RevenueCat webhook to an Edge Function | Grants paid coins, as in Payments |

### Accounts

The landing page first asks how to play: Google, email, or as a guest. A guest is an anonymous Supabase user, so playing takes one tap and signing up can wait.

- **Anonymous players are checked like everyone else.** Their runs go through the same replay and are kept on the server, so their progress is never just the device's word.
- **Create an account** there or from Profile, with Google or with an email and password (Apple later). An emailed code verifies the address, then the player picks a unique username. Supabase links the new login to the same user id, so runs, stats and coins carry over with nothing uploaded.
- **Sign in on another device** and the cloud runs and stats come with you.
- **Signing in to an existing account on a device with anonymous progress:** the account's progress replaces the anonymous player's, and the pop-up says so first. Moving anonymous progress into an empty account could come later.
- **A login lasts an hour after the game was last open,** and logging out removes it from the device. Guests stay, since they can't log back in.
- **Anonymous runs never go on a leaderboard.** Only players with an account appear on the boards.
- **Buying paid coins needs an account,** so a purchase can't be lost with an anonymous one.
- **Anonymous sign-up has a CAPTCHA,** so scripts can't make players in bulk, and a scheduled job deletes anonymous players who stay inactive too long.
- **iOS needs Sign in with Apple** (or another login that meets the same privacy rules) once Google sign-in is offered, under App Store guideline 4.8.
- **An anonymous player can lose everything** by clearing the browser or losing the device. Profile suggests creating an account once there is something to keep, such as a first best score.

### What the cloud keeps for a run

The cloud keeps a summary of each run, not its action log. The log still travels once, because the leaderboards need a replay: the function replays the run, builds the summary from the replayed state, then drops the log. So every stored number is the server's, not the device's.

| Kept | Why |
| --- | --- |
| Mode, board, seed, rules version, time played | Run history, filters and Play this seed |
| Server score and its breakdown | Best scores, leaderboards and the run detail |
| Length, orders filled and failed, best combo | Run history rows and Profile stats |
| Upgrades taken, with tiers | Favorite upgrade and the run detail |
| Crops planted and power-ups used, with counts | Most-used crop and power-up stats |

Without the log, a stored run can't be rechecked after a rules change or watched back. Play this seed still works, since it only needs the seed.

### Rules

- **The device never writes a score.** Row-level security lets clients read leaderboards and their own runs, but only the Edge Function writes to `runs`.
- **The server hands out the seed.** A leaderboard run starts with a `start-run` call. It returns a run id and a seed the server picked, tied to that player, single-use and expiring, so nobody can practise a board's seed in advance. Runs from a typed seed, or started offline, count for history and stats but never for a board.
- **The server sets the config.** `start-run` takes the mode and board, builds the config (events, power-ups) from that board's rules and stores it with the run id. `submit-run` replays with the stored config and ignores any config the client sends, so a run played with events turned off fails its replay.
- **Each run is submitted once.** The run id is unique in `runs`, so a second submission is refused and rewards and stats can't be doubled.
- **The server's score is the score.** The claimed score is kept for debugging. A run whose replay disagrees is stored as rejected and stays off the boards.
- **Both sides run the same rules.** The Edge Function bundles `src/sim` and the data JSON from the same commit as the web build. Each run carries a rules version, and the server rejects runs from any other version.
- **Inputs are checked before the replay.** The request is checked against a schema (action types, field types, value ranges) and a size cap, and anything malformed is refused without replaying. Log length and `finalTick` are capped too; at 10 ticks a second, a 30-minute run is 18,000 ticks.
- **Submissions are rate-limited** per player and per IP address, since each one runs a full replay.
- **Play stays local first.** The game works offline. Finished runs wait on the device and are sent once online. Once a run is synced, the cloud copy feeds run history and stats on every device.

### Tables

- `profiles`: user id, display name, avatar. Linked logins live in Supabase Auth.
- `runs`: user id, mode, board, seed, config, rules version, status, server score and breakdown, length, orders filled and failed, best combo, upgrades with tiers, crops planted, power-ups used, time played. No action log.
- `daily_challenges`: date, seed, modifiers.
- Leaderboards are a view: each account's best accepted run per board. Profile stats are another view over `runs`.

### Run submission

```mermaid
flowchart LR
    A["Game in the browser<br/>Served from Vercel<br/>Plays offline, logs moves"] -- sends run --> B["submit-run function<br/>Checks version and limits<br/>Replays with src/sim"]
    B -- writes --> C["Postgres runs table<br/>Stores the run summary<br/>Accepted or rejected"]
    C --> D["Leaderboard view<br/>Best run per board"]
    D -- game reads the boards --> A
```

The device sends the run id from start-run and the action log with the player's token. The function replays the run with the seed and config stored for that id, writes its summary and drops the log; boards show only accepted runs.

### Backend open questions

- [x] Replaying a long Survival run took at most 75 ms in local Node (about 14 minutes of play); the limit is 2 s. Not measured on Supabase yet.
- [x] The Edge Functions need a bundling step: `npm run build-functions`.
- [x] The rules version is a hash of `src/sim` and `src/data`.
- [x] Accounts pick a unique name, checked against a list of blocked words; a player can be banned from the boards.
- [ ] Is the daily seed random and stored, or derived from the date and a server secret?
- [x] No action logs are kept, not even for top runs, for now.
- [ ] How long can an anonymous player stay inactive before the cleanup job deletes them (90 days)?
- [ ] Which checks for impossible play to run, such as a cap on actions per second?
- [x] A run that arrives sooner after its `start-run` than its own length is rejected.
- [x] A leaderboard run must have ended.

## Open questions

- [ ] How is scoring calculated in each mode?
- [ ] How are power-ups earned and priced (harvest drops, coins, meta currency)?
- [ ] How is meta currency earned, and what does it buy?
- [ ] What is the starting crop list, and what are each crop's stats?
- [ ] How fast does difficulty rise in Survival?
- [ ] Which tradeoff events make the cut?
- [ ] Return packs (decide later): which gameplay goals pay out, how much each pays, and whether a pack costs paid coins or real money.
- [ ] The shop pauses the clock in both modes for now. In Timed this lets the player stop the clock whenever they like and still act (buy, sell, make fertilizer). Keep it, give each run a limited amount of shop time, or keep the clock running while the shop is open in Timed?
- [ ] Restock numbers: free ones every 7 filled orders, a bank of 2, and the fixed paid price. Tune after playtesting.
- [ ] How do shop prices rise: with run progress (measured in filled orders, so it never moves while the shop is open), with each copy of the same upgrade, or both?
- [ ] Upgrade tiers: what each tier costs in the shop, and the effect values per tier. Starting tier odds are common 40%, uncommon 30%, rare 15%, epic 10%, legendary 5%, to be tuned.
- [ ] Should a paid reroll roll better tiers than a free pick?
- [ ] Should order timers have a floor at their normal length? For now no upgrade can shorten them, which also rules out fake upgrades (Fake merchant) that do.
- [ ] How do luck upgrades (Lucky stars) change the tier odds?
- [ ] Per-category limits on copies (for example, at most 5 growth upgrades of any kind), on top of the per-upgrade limit.
- [ ] Plot-targeted upgrades: for now only one of each per plot, and they can't be sold. If they become sellable, what is the tradeoff? For example, a limit on upgrades per plot, with same-type upgrades allowed to stack on one plot.
- [ ] Stat caps and copy limits: the cap for each stat, and the max copies for each non-tiered upgrade.
- [ ] Fake merchant: how long do fake upgrades last? (Keen eye can reveal it.)
- [ ] Finish all: for now it gives no score, still counts the orders as filled and pays their coins, and is the rarest power-up. Is that the right way to stop it skipping the puzzle?
- [ ] Gold rush: for now every order pays +5 coins for 15 s. Should it double coins for 15 s instead?
- [ ] Storage overflow: for now a harvest that doesn't fit adds what fits and the rest is lost. Should it be refused instead? (Helpful neighbor does nothing when its harvest would overflow.)
- [ ] Sell price: for now every crop sells for 25% of its order value. Should each crop have its own sell price?
- [ ] Fertilizer: for now it cuts a share of the crop's remaining growth time, works once per plot per planting, has no holding limit and doesn't count toward storage. Which of these should change?
- [ ] Compost: for now it can't be sold, so fertilizer the player holds never becomes useless. Should it be sellable once the shop buys upgrades back?
- [x] Life price that scales with elapsed time instead of (or as well as) per life bought. Dropped: the price rises per life bought only.
- [ ] Should Timed orders pay coins, and how many? For now they pay the same as Survival (base pay, Big tips, Early bird). Revisit once the shop exists: Timed may want its own, lower rate.
- [ ] Should Scarecrow be an upgrade, an event or a power-up? For now it is a good event that keeps Crows and Birds away for 60 s.
- [ ] Tune how long Combo freeze and Auto harvest last. Both are 10 s for now.
- [ ] Tune how hard orders are: amounts, time limits and how they change with difficulty. The Dec 8 slower Survival ramp, the arrival intervals, the mixed-order chances and the growing rush waves are first guesses; check them in the Day 12 balance pass. A slower ramp means longer runs, so the 5–10 minute target may need revisiting.
- [ ] Should Survival get rush waves too, with the count rising with the level?
- [ ] Calm skies: for now it lengthens the gap between every event, good ones too, while Good fortune raises the share of good events. Should Calm skies cut only bad events instead?
- [ ] Pest control: for now one upgrade bans Drought, Birds and Crows together. Should it be three upgrades, one per event?
- [x] Plot unlocks: every run starts with 6 plots (2 rows). Filling orders adds none; only the Extra plot upgrade adds plots, a full row of 3 per copy, up to 3 copies, so a farm can reach all 15.
