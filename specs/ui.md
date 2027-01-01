# Screens (`src/render/`)

What the player sees for each mode, after the UI plan (`notes/UI Plan.md`). Phaser code lives in `src/render/scenes` and `src/render/views`. Every piece of text comes from `src/render/format.ts`, which has no Phaser imports so it can be unit tested (`format.test.ts`).

## Art

Every screen except the loading screen is drawn from the Plot Rush art, laid out after the Figma wireframes and the asset list. `render/art.ts` loads it in Preloader (texture key = file name without its extension) and holds the helpers. Most of it is **Plot Rush v2** in `src/assets/PlotRush v2/` (each folder with an `asset-manifest.json`). v2 renamed four files, so `V2_ALIASES` in `art.ts` points the old keys at them: `ui-frame` → `ui-board-frame`, `ui-icon-shop` → `ui-icon-shop-stall`, `ui-icon-storage` → `ui-icon-storage-crate`, and the hub background `bg-farm-portrait` → `bg-board` (v2's plain farm; its `bg-hub-page` has the title sign painted in for v2's new hub layout, and would clash with the logo and board drawn today). From the cartoon redraw in `src/assets/PlotRush-CartoonArt/` come the power-up and upgrade icons (`powerup-*`, `upgrade-*`) and what v2 doesn't have: the play screen's background (`bg-run-farm`), the plot tiles (`plot-tile-left`, `-middle`, `-right`) and `mode-icon-daily`. The original pack in `src/assets/PlotRush/` only supplies the loading screen, its title (also on the hub pages) and the landscape farm. Files the game doesn't use stay in the repo as source art but aren't matched by `art.ts`, so they aren't shipped; new art goes in the v2 folder. v2 art not used yet: `bg-hub-page`, `logo-emblem`, `logo-title`, `plot-bed-raised`, `fx-sparkle`, and the new hub layout's pieces (`ui-nav-tile`, `ui-nav-tile-selected`, `ui-button-tab-blue`, `ui-button-primary`, `ui-ribbon`, `ui-segment-track`, `ui-board-vines`, `ui-picture-inset`, `ui-skin-slot`, `-locked`, `-ring`, `ui-icon-yield`, `ui-wheat-sprig`).

- The big images (the farm backgrounds and the loading screen's) ship as the `.webp` next to their PNG, about a tenth of the size. The PNG is the source art: after changing one, run `python scripts/compress_art.py`, and list a new big image there and in `art.ts`.
- `Slice`: a frame cut in nine so it stretches with sharp corners (wood frames, parchment cards, tickets, tiles, bars). Unlike Phaser's NineSlice it can be tinted, which tier ribbons, bars and disabled buttons need. Pill-shaped pieces (buttons, bars, ribbons) scale to their height so their caps stay round.
- `Bar`: the cream bar track with a fill tinted green, red or blue.
- `cropIcon`, `cropStage`, `powerUpIcon`, `upgradeIcon`, `eventIcon`: the picture for a crop, growth stage, power-up, upgrade or event, matched by id (`readyOne` → `powerup-ready-one`). Upgrades with no picture borrow one (`autoHarvester`, `fourLeaf`, `longLasting`, `smallOrder`); anything else missing falls back to the mystery box or news icon.
- Every crop has its icon (`crop-*-icon`, 64 px) and crop-bar picture (`crop-*-bar`, 96 px), both the crop out of the ground, and its growth stages. Garlic's icon and crop-bar picture were made from its harvested picture (`crop-garlic-harvested`), framed like the others.
- The pack is drawn at 4x the 270 × 480 base screen, so on the 720 × 1280 canvas an image shows at 2/3 of its file size (`ART_SCALE`).
- Colours and text styles (`ART`, `ink`, `body`, `light` in `theme.ts`): dark brown on cream and parchment, cream with a dark outline on wood; selected is yellow, go and growing are green, tools are blue, power-ups purple.
- `views/Button.ts` is a pill button from the pack: green, yellow, neutral (cream), blue, or red (a tinted neutral), with an optional icon left of the label. Selected switches to yellow; disabled is greyed out. Every repaint sets the label's whole text style: `ink`, `body` and `light` each say what outline they have (`ink` and `body` none), because Phaser's `setStyle` keeps any field a new style leaves out, and a tab going from blue (outlined cream text) back to cream used to keep its outline. A pressed button springs back on any release, and when hidden, so it never stays shrunk under a pop-up the click opened.

## Phones

The web build is also the phone version, so every screen has to work by touch in a phone browser.

- The page is as tall as the space the browser's own bars leave free (`100dvh` in `public/style.css`), and holding, double-tapping or dragging the game never selects, zooms or refreshes the page.
- Nothing needs hovering: what a mouse shows on hover, a finger shows by holding (see Power-ups).
- A 390 px wide phone shows the canvas at about half size, so 14 px text is about 7 px there. Text in a card with room to spare is drawn as big as fits (`largestFont` in `views/fitText.ts`): stock cards 18 to 14 px, upgrade pick cards 21 to 17 px, order titles 19 to 15 px (17 to 13 px on narrow tickets).

## Landscape (`wide.ts`, `layoutRule.ts`)

The game has two layouts, picked by the window's shape: portrait (720 × 1280) and landscape (2276 × 1280, a 720 px middle column with a 778 px space on each side). The rules, scoring and saves are the same in both.

- `fitsWide({ w, h, phone })`: landscape when the window is at least 1.3 times wider than tall, and never on a phone. `isPhone(touch, screenW, screenH)`: a touch screen whose shorter side is under 500 px.
- Every page draws on its own 720 × 1280 whatever the layout; `placeColumn` puts its camera in a column (the left, middle or right), or for a hub page around the page's wooden board (`page`) and for a run around the window's middle (`run`), where it sees the whole window. Code must not use `scene.scale.width`, `pointer.x` / `pointer.y` or `scene.add.dom` directly for a page's own positions: use `W` / `H`, `localPoint` and `addField`.
- The Backdrop scene draws one wide farm (`bg-farm-landscape`) behind everything, and a wooden board with a rounded wooden border in the middle of each side space, with the farm in view all around it. On the hub pages there are two other boards instead: the menu's on the left and a wide one for the page (`MENU_BOARD`, `PAGE_BOARD`), and during a run one on each side of the field (`RUN_BOARDS`). The boards are drawn in code. Behind the landing page it shows `plot-rush-background-landscape.webp` instead (this one has no PNG source), from its first frame on, also while the art still loads. How to play has no side pages, so it hides them.
- A side panel is centred on its board and drawn a little smaller (`SIDE_ZOOM`, 93%), so the wood shows around it. The landing page stands on the wide background.
- **Shades:** a pop-up's shade darkens the whole window, not just its own column, and nothing behind it can be used. Shades are made with `addShade` (`views/shade.ts`; `spreadShade` for one drawn another way), and the Veil scene, on top of every other, covers the columns the shade's own page can't reach. A tap there counts as a tap on the shade.
- **Hub pages:** one page at a time, as in portrait, with a menu on the left instead of the nav bar.
    - The menu, top to bottom: the logo, a tile for each page (`WIDE_HUB_TABS`: **Play**, **Inventory**, **Store**, **Profile**, **Leaderboards**; the open one yellow), then **How to play** (`HOW_TO_TEXT`), which opens its drawer over any page.
    - The name pill is in the top-left corner of the page's wooden board, the meta currency and the gear in its top-right.
    - **Play** has two parchment boards: the mode cards on the left (Survival and Timed first, then the locked rows; no Play buttons), and on the right the run setup for the mode picked, always open (see Pre-run sheet). So starting a run again is one click.
    - **Inventory:** the tabs and the list on the left board; on the right one the details of what is picked (`views/DetailPane.ts`), which portrait shows in a pop-up. The first crop is picked at the start; the picked row or card has a yellow ring. A tap anywhere on a crop's row picks it. The crop's skins, with their names, are in its details instead of in its row.
    - **Store:** one board across the page. The tabs and the paid coins share a row, and the cards are 4 to a row, taller when a tab has only one row.
    - **Profile:** the header card and the stats on the left board, always up; on the right one the tabs, without Stats: **Run history** (shown first) and **Almanac** (6 to a row).
    - `contentArea(page, board)` gives the edges of a page's content on its `left`, `right` or `full` board. In portrait each is the one board.
- **During a run** the Game scene sees the whole window (place `run`) and lays the same views out anew (`playLayout` in `views/layout.ts` holds both layouts' positions):
    - Middle, top to bottom: the header, the ticker, the field, the effects line and the crop bar, with the power-up tab on the field's left. The field is portrait's background and plots, `FIELD_SCALE` (1.6) times bigger; the Backdrop scene draws its picture, faded out at the sides (under the boards). The crop bar's tiles are bigger and also say how many are held (`7 held`).
    - Left, a wooden board with the **Orders**: one column of big tickets, then two columns once those don't fit, then two of narrow tickets (`WIDE_LOOKS`). However many there are, the field stays where it is.
    - Right, a wooden board (`RUN_BOARDS`), top to bottom: the Storage pill (the raccoon covers it), the **Shop** button, **Fertilize** and, once owned, **Miracle grow** (portrait's drawer, always open here, so there is no Drawer button), then two read-only lists (`views/FarmBoardView.ts`): **Your upgrades**, each with what it does, alike copies counted together (`stackUpgrades`), and **Farm news**, the last 6 events, newest first. An event is added when its warning starts, not during its hint in the ticker (`farmNews`); its line is the banner's text while it is on, then `Frost · at 1:05` (`newsEntryText`).
    - The upgrade pick is 1.4 times bigger. The shop is one page without tabs over the darkened farm: the stock and Restock (or a targeted buy's targets) on the left half, storage and Your upgrades on the right.
    - Both layouts show the same facts and offer the same moves, and the shop and the upgrade pick stop the clock in both, since they share the leaderboards. Landscape saves opening the drawer, and nothing more.
- When the window changes shape the hub is redrawn in the new layout. A run carries on where it was with its screen made anew (`clearViews` and `makeViews` in the Game scene), and an open shop reopens on its stock. While a text field is being typed in on a touch screen the layout waits, because the keyboard shrinks the window.
- A phone held sideways shows `TURN_PHONE_TEXT` over everything, and a run is paused.

## Lists (`views/ScrollList.ts`)

Every list that can grow past its space scrolls inside a fixed window instead of running off the board: the in-run shop's storage rows, target picks and Your upgrades; the Inventory's crop rows and power-up cards (and the all-skins pop-up); each Store tab's grid; Profile's run history; and the pre-run sheet's crop and power-up pages.

- Items go in a container whose y = 0 is the window's top; what lies outside the window is masked (a Phaser 4 mask filter), and taps there are ignored (each interactive object in the list is clipped to the window).
- Drag (mouse or touch) or the mouse wheel scrolls it. A thin brown bar on the right shows where the window is, only when there is more than fits; rows leave room for it.
- A press that moves more than 10 px is a drag, not a tap: buttons in a list click on release (`tap()`), and only when the pointer didn't drag, so scrolling never sells, buys or picks by accident.
- A list keeps its scroll position when it is redrawn (the shop redraws after every move), and starts at the top when its tab changes.

## Landing page (Preloader)

UI plan, section 1. The logo, the bobbing sprout plot, the progress bar with its percent, a tip and the version.

- **Before the first frame:** `index.html` shows the same background picture where the canvas will be (`#splash`), in the window's layout, so no other colour or picture comes first. Preloader fades it out once the game has drawn. The picture is preloaded, a tiny blurred copy of it in the page itself shows until it is in, and pulsing shapes (a skeleton) stand where the title, the plot, the bar, the tip and the side boards will be. The canvas's own colour is the same green.
- **Loaded:** once everything has loaded (and the bar has shown for at least 1.2 s) the bar gives way to one of these, and changes with the player's login:
    - **Logged in:** a pulsing `Tap to play` (`TAP_TO_PLAY_TEXT`). A tap anywhere opens the hub, on the tap's release, so the same touch can't also press something on the hub. Also shown with no server set up, when the server can't be reached, or when it hasn't answered after 8 s (`Connecting...` until then).
    - **Not logged in:** the ways to log in, under the crop plot, in place of the tip: **Continue with Google** (when it is on), **Sign up** and **Log in**, and **Play as guest**. Sign up and Log in open the account pop-up over the page. A returning guest sees these too, with **Continue as guest**, which goes straight to the hub.
    - **No username yet:** the pop-up that asks for one, then `Tap to play`.
- **Side panels** (landscape only, `scenes/LandingPanels.ts`): parchment sheets on the wooden boards, there from the first frame, so they are drawn without the loaded art. The words are in `render/news.ts`; add an entry there with each update. A tap on a sheet doesn't start the game.
    - Left, **News**: the updates, newest first, each with its date, a title, what is **New** and what is **Fixed**. It scrolls.
    - Right, **From the creators**: a message to the players, and under it **Send feedback** (a pulsing shape until the art has loaded, `views/Skeleton.ts`). It opens a pop-up with a text box (`views/FeedbackView.ts`, up to `MAX_FEEDBACK` characters) and **Send**; `feedbackResultText` says how it went, and the text stays when it couldn't be sent. A signed-out player is told that sending makes them a guest. See [online.md](online.md), "Feedback".
- Logging out, or a login that ran out, comes back here without the progress bar. Phone browsers only allow sound after a touch.
- **Load failed:** if any file failed to load, `Couldn't load the farm` (`LOAD_FAILED_TEXT`) and a **Retry** button that reloads the page.
- The save is read in Boot; an unreadable save starts fresh (see [saves.md](saves.md)).

## Hub page frame (`addPageFrame` in `views/HubTabBar.ts`)

The hub reference layout (Dec 2026), shared by the Hub, Inventory, Store and Profile pages, and in landscape Leaderboards. Only what is inside the board changes between pages.

- **Background:** the farm (`bg-farm-portrait`, from `Plot-Rush-Menu-Assets`) covering the screen, with the landing page's title (`loading-title`), smaller, bobbing at the top.
- **Top corners:** the player's avatar and **name** in a cream pill at the top-left (tapping it opens the Profile page, except on Profile); the **meta currency** (golden seed token and the save's `meta`, `1,250` on a new save) and the **gear** at the top-right. Name and avatar are hard-coded in `render/placeholders.ts` (`PLAYER`) until accounts exist.
- **Board:** one framed parchment board (`ui-frame`, stretched with its corners kept) between the logo and the nav bar. Pages draw inside it (`CONTENT`: the board less its frame and padding). No board titles.
- **Nav bar** (`HUB_TABS`): a wooden bar (`ui-bottombar-frame`) with four tiles, **Hub**, **Inventory**, **Store**, **Profile**, each its `ui-tab-*` icon above its label. The current page's tile is yellow (#F9D028), the others cream (#FBDEB3), with a brown outline; each other tile opens its page. Every hub page receives the hub's `{ mode, standard }` and hands it on, so the ring stays on the same mode and the sheet opens on the last run's kind.
- **Tabs inside the board** (`views/BoardTabs.ts`): a segmented control on a wooden track; the open tab is blue, the others cream.
- **Tab switching** (`views/slide.ts`, 200 ms): on the nav bar the yellow slides from the old page's tile to the new one and the page's content slides and fades in from the side it was picked on; the same happens with the blue and the content of the tabs inside the board. Nothing slides on a page's first tab or on a redraw. See Motion for the rest.
- **Pop-ups** (`views/Popup.ts`): a smaller board in the same frame over a 45% dark shade; the ×, a tap on the shade or Esc closes it, except on one that needs an answer (`closable` false). A pop-up can hold a scrolling list (`addList`), destroyed with it.
- **Account gate** (`addAccountGate`): on any hub page a signed-out player goes back to the landing page, and an account without a username has to pick one (see [online.md](online.md)).
- **Toast:** a short message near the bottom of the board, over any pop-up, that fades out.
- **Spinner** (`views/Spinner.ts`): the growth ring turning, while something loads.

## Game hub (MainMenu)

UI plan, section 2, in the hub page frame. Top to bottom:

- A **trophy** button beside the logo. It opens the **leaderboard pop-up** (`LeaderboardView`; in landscape it is a page of its own, see Leaderboards): Survival / Timed, Classic / Buffed, the top 50 in a scrolling list with your row highlighted, and your own row (or what you need to be ranked) under it. Without a server set up it shows the toast `Leaderboards coming soon` (`LEADERBOARD_SOON_TEXT`).
- **Settings pop-up** (the gear, `SettingsView`): a wooden panel over a shade with the **Sound** toggle (`soundButtonText`: `Sound: on` / `Sound: off`; flips the saved setting and mutes or unmutes at once) and **Reset save data** (`RESET_SAVE_TEXT`). Reset asks first: the first tap turns the button red and reads `Tap again to reset`; the second clears the save to `defaultSave()`, shows `Save data cleared` and reopens the page so it shows the cleared save. Closing the pop-up cancels a pending reset. The × or a tap on the shade closes it. (The seed field moved to the pre-run sheet.)
- **Mode cards** on the board, stacked in the UI plan's order:
    - **Daily Challenge**, locked: greyed out with its icon and a padlock plank reading `Coming soon` (`COMING_SOON_TEXT`). Tapping it shows `Coming soon`.
    - **Survival** and **Timed** (parchment cards): the mode's icon (`mode-icon-*`), name (`modeName`), description (`modeDescription`), saved high score (`hubBestText`: `Best 465` or `No best yet`; `Buffed 465 · Classic 120` once the Classic board has a score, in a smaller font; see [saves.md](saves.md)) and a green **Play** button. Tapping the card or Play opens the pre-run sheet for that mode. The mode played last (Survival when the hub first opens) has the yellow ring.
    - **Puzzle**, locked like the Daily Challenge.
    - `LOCKED_HUB_ROWS` lists the locked rows top to bottom: `Daily Challenge`, `Puzzle`.
- A round **?** button (`ui-icon-help`), beside the Puzzle row, opens the How to play drawer.
- The nav bar with Hub selected.

### Pre-run sheet (PreRunSheet)

A bottom sheet over the shaded hub, opened by a playable mode card. In landscape it isn't a sheet but the right-hand board of the Play page: always open, with no shade or ×, for the mode whose card was picked, and keeping its picks when the mode changes (`PORTRAIT` and `WIDE` in `PreRunSheet.ts`). What was picked is kept while going round the hub pages in both layouts; a typed seed is not. Its seed field hides while a pop-up is open. Top to bottom:

1. The mode's name (`modeName(mode, standard)`: `Survival` or `Classic Survival`) and its rules (`modeRulesText`): two lines, plus `Classic: no power-ups and no crop level bonuses.` for a Classic run.
2. **Buffed | Classic**: which kind of run, Buffed when the hub first opens, then the kind played last. **Buffed** runs have power-up drops and crop level bonuses (see [crop_levels.md](crop_levels.md)). **Classic** runs (Classic Survival, Classic Timed) have neither, and keep their own high scores. The title, rules, slots and note follow the switch. (This replaces the earlier Classic | Buffed switch; a Buffed run that brings pre-loaded power-ups will be a Buffed run.)
3. **Crops to bring:** a run brings exactly 3 crops (`CROPS_TO_BRING`; every crop when the table has fewer, `cropsNeeded`). The sheet shows the 3 brought (icon and name) and a blue **Change** button; Change, or a tap on the crops, opens the **crop page**. The sheet opens with the last run's crops (`defaultCropPicks`: kept while they are still a full set of known crops), else the first 3 in `crops.json` order (garlic, carrot, pumpkin).
4. **Power-ups:** three slots (`MAX_START_POWER_UPS`). An empty slot is a dashed `+` slot; a filled one shows the power-up's badge. In Buffed the caption reads `Tap a slot · bring up to 3` (`powerUpSlotsNote`) and a tap opens the **power-up page** for that slot; in Classic the slots are greyed out, read `Not in Classic`, take no tap, and bring nothing. Slots holding a power-up that doesn't drop in the sheet's mode are emptied.
5. **Seed:** a real `<input>` (placeholder `SEED_PLACEHOLDER`, `Seed: random`). Blank picks a random seed. A bad seed shows the error under the field and starts nothing. Enter in the field starts the run like Start.
6. A note on the run kind (`runKindNote`): `Crop levels and power-ups help in Buffed runs`, or `Classic runs keep their own high scores`.
7. **Start** (green): starts the Game scene with `{ seed, mode, standard, crops, powerUps }` (`powerUps`: the filled slots in order; none in Classic). The Game scene passes `standard`, the saved crop levels and `startPowerUps: powerUps` to `createGame` (see [main.md](main.md)). Without a full set of crops, Start opens the crop page instead.

**Pick pages** (`views/PickPage.ts`): a framed board over a 50% shade, above the sheet, with a title, a line under it, a scrolling list of rows (picture, name, a detail line and a button on the right) and a footer. The × or Esc closes a page without keeping changes; a tap on the shade does nothing, so a stray tap can't lose picks. The sheet hides its seed field while a page is open (an HTML field draws over the canvas).

- **Crop page** (`Crops to bring`, `Pick 3: orders only ask for the crops you bring`): a row per crop in `crops.json` order with its grow time and yield, then its value (`cropStatsText`), and **Picked** (yellow) or **Pick** (cream). A tap toggles the crop (`toggleCropPick`); with 3 already picked, tapping another picks nothing and the footer says `Unpick a crop first` (`CROPS_FULL_TEXT`) in red. The footer counts the picks (`cropPickText`: `2 / 3 picked`, `Ready: 3 crops`) beside a green **Done**, enabled only with exactly 3 picked; Done keeps the picks and closes.
- **Power-up page** (`Power-ups`, `Slot 2 of 3 · held from the start of the run`): for a filled slot, first an **Empty slot** row with a red **Remove** button that empties the slot. Then a row per owned power-up (`OWNED_POWER_UPS`) that drops in this mode, by name: its badge, name, what it does (`powerUpButtonText`) and how many are owned and still free (`powerUpOwnedText`: `Owned ×2`, `Owned ×2 · 1 left`; `powerUpsLeft` takes off the copies already in the other slots). Its button is **In slot** (yellow) for the slot's own power-up, **Pick** (green), or a disabled **None left**. Pick or Remove fills or empties the slot and closes the page; there is no Done. With none owned, the list shows `NO_POWER_UPS_TEXT`.
- Ownership is the placeholder `OWNED_POWER_UPS` (Ready one ×3, Growth boost ×2, Order freeze ×1, Coin bag ×2, Finish one ×1) until saves track it; pre-loading doesn't use one up yet.

The ×, a tap on the shade or Esc closes the sheet (Esc closes an open pick page first). The Game scene builds its crop table from `crops` (every crop when it is missing), so the crop bar shows only the crops brought and orders only ask for them; Restart keeps the same crops and power-ups, and going back to the hub hands them to the sheet for next time.

## Inventory (Inventory scene)

UI plan, section 3, in the hub page frame: what the player owns between runs. Crop levels and the meta currency come from the save; skin and power-up ownership is hard-coded in `placeholders.ts` until saves track it.

- The shared top corners, then two tabs (`INVENTORY_SECTIONS`) as a segmented control: **Crops** (shown first) and **Power-ups**. The open one is blue. There is no Skins tab: skins are in each crop's row.
- Both tabs are scrolling lists (see Lists above), so more crops or more power-up cards than fit scroll inside the board.
- **Crops:** one full-width parchment row per crop. Unlocked crops (the crop table) first: on the left the crop out of the ground (its crop-bar picture, no bed) on a cream square with a small yellow sparkle (tap it for the crop pop-up), then the name (`cropName`), its level (`cropLevelText`: `Level 2`) over a green XP bar (`cropXpText`: `40 / 200 XP`, or `Max level` with the bar full), and a row of **skin slots** (`SKINS`): the default skin always first, then the crop's other skins. Each slot shows the skin's icon (`skin-*-icon`, or the crop's icon for the default). The equipped slot has a yellow border; an owned skin is a plain slot; a skin not owned is dusty pink-grey with its icon faded and a padlock. Tapping an owned, unequipped skin opens a confirm pop-up (`equipSkinText`: `Equip Ruby carrot?`, with Cancel and Equip; equipping is `Coming soon` for now); tapping a locked one shows where to get it as a toast (`Ruby carrot: Store · 120`). A crop with only its default skin shows **Get more in the store** beside it, which opens the Store page. When a crop has more skins than fit in its row (6 slots), the row shows the first 5 and a last slot reading `+N` (`skinRow`) that opens a pop-up with every skin of that crop, 4 to a row with its name under it, in a scrolling list; its slots work like the row's. Then the locked crops (`LOCKED_CROPS`, none for now: Wheat joined the crop table) as dark silhouettes with a padlock and an `Unlock for 500 points` button, which shows `Coming soon`.
- **Crop pop-up** (tap a crop's picture): the crop, its name, its level and XP bar, then a table of its stats (`cropRunStats`: Grows in, Yield, Value each, Fertilizer) for a **Buffed** run (with the crop's level bonus: growth cut by `scalePct` as in a run, and the extra crops per harvest) beside a **Classic** run (base values); what the level does (`levelBonusText`: `No level bonus yet`, `Grows 8% faster · +1 per harvest`); its tradeoff line (`CROP_TRADEOFFS`); and a yellow **Level up** button with the meta token (`levelUpText`: `Level up · 160`). Level up buys the next level at once: the balance, the row and the pop-up change in place, the crop and its new numbers pop, sparkles burst out and `Level 3!` floats up. An online player's level is confirmed by the server afterwards; if that fails it goes back and a toast says why (see [online.md](online.md)). Without enough meta currency it shows `Not enough meta currency`. At the max level the button is plain and reads `Max level`. The ×, a tap on the shade or Esc closes it.
- **Power-ups:** only the power-ups owned (`OWNED_POWER_UPS`), as cards 3 to a row in two groups under small headings, **Lasting** (power-ups with a duration) and **Instant**. Each card: badge, name and count owned (`×3`). Tapping a card opens a pop-up with its badge, name, what it does (`powerUpButtonText` with no upgrades owned, so a lasting one says how long it lasts), Lasting or Instant, and the count owned. A group with none owned is left out; with none owned at all, the tab shows the power-up bag, `NO_POWER_UPS_TEXT` (`No power-ups yet.` / `They drop from harvests during a run,` / `or find them in the Store.`) and a **Go to the Store** button.
- The nav bar with Inventory selected. It receives the hub's `{ mode }` and hands it back when going to Hub, so the selected mode stays selected.

## Store (Store scene)

UI plan, section 5, in the hub page frame. Nothing can be bought yet: the stock and the balance are hard-coded (`STORE_STOCK` and `PAID_COINS` in `placeholders.ts`) and tapping an item shows `Purchases coming soon` (`STORE_SOON_TEXT`).

- At the top of the board, the **paid coins** held: a cream strip with the gem (`ui-icon-gem`), `Paid coins` and the balance (`formatCount(PAID_COINS)`, `240`), and a green **+** that opens the Coins tab. The meta currency stays in the top-right corner, so both balances show on this page.
- Under it, the section tabs (`STORE_SECTIONS`, a segmented control): **Featured** (shown first), **Skins**, **Crops**, **Power-ups**, **Coins**. The open one is blue.
- A two-column grid of parchment item cards, in a scrolling list between the tabs and the mystery strip (a tab with more than 4 items scrolls; Power-ups has 6): the item's picture on a cream inset (skins, bundles, packs, crops, power-ups), its name, and a yellow price pill: the meta currency's seed token, the paid-coin gem, or a money price such as `$1.99` with no token. An owned item (the crops already in the game) shows `Owned` with a check instead and takes no tap.
- Under the grid, a wooden strip: **Mystery boxes**, `Never sold · Earn them by finishing runs`.
- The nav bar with Store selected.

## Profile (Profile scene)

UI plan, section 4, in the hub page frame. The stats and runs come from the server (`Online.history`, see [online.md](online.md)), loaded each time the page opens and again when the profile changes, such as when a waiting run has been checked. What was loaded before shows meanwhile. The almanac comes from the save (see [almanac.md](almanac.md)). The avatar is still hard-coded in `placeholders.ts`.

- The name pill in the top corner doesn't open Profile again.
- On the board, a header card: the avatar in a wooden ring, the name with `(account)`, which opens the **account pop-up** (`AccountView`, see [online.md](online.md)); without a server it reads `(tap to edit)` and shows `Name editing coming soon`, and `profileSummary`: `Runs played: 128` (`-` until loaded, with a spinner beside it during every load), `Almanac: 41 / 96 discovered`.
- Three section tabs (`PROFILE_SECTIONS`, a segmented control, the open one blue): **Stats** (shown first), **Run history**, **Almanac**.
- **Stats:** a card per playable mode with its icon and name and six stats with icons: Best score (or `None yet`), Runs played, Orders filled / failed, Longest run (Survival) or Best combo (Timed), Most-used crop and Favorite upgrade. Until the numbers load each is a spinner; offline they read `-`. Either way Best score is the one saved on this device. Under them, in portrait, `LEADERBOARD_NOTE`: ranks are on the hub's trophy.
- **Run history:** a mode filter (`HISTORY_FILTERS`: **All**, **Survival**, **Timed**; All first), then a scrolling list (back to the top when the filter changes) with a row per run, newest first (`filterRuns`): the mode's icon, the score, the length and orders filled (`runDetailText`: `4:12 · 31 orders`, with `Classic · ` in front for a Classic run), when (`runWhenText`), and a yellow `New best` tag on a run that set one. With no rows it says why: `Loading your runs...` (with a spinner), `Can't reach the server`, `Run history needs an online connection` (no server set up) or `noRunsText`. Run detail and Play this seed come later.
- **Almanac:** a scrolling list with a card per group (`ALMANAC`: Power-ups, Events, Upgrades), its count (`5 / 14`) and every entry, 5 to a row: icon and name, or a dark silhouette (with a `?` on the solid power-up and upgrade badges) and `???` when not seen yet. Tapping one opens its page (`almanacPage`): the icon, name, kind (`Instant power-up`, `Bad event`, `Legendary upgrade`) and what it does (`eventDescription` for events; a tiered upgrade's Common numbers). An event's page also shows the upgrades that help with it, unseen ones as silhouettes. An unseen entry's page only says `Not seen yet. Keep playing to find it`.
- The nav bar with Profile selected.

### `formatCount(n)`, `profileSummary(runs, found, total)` (`placeholders.ts`)

`1250` → `1,250`; `["Runs played: 128", "Almanac: 41 / 96 discovered"]`.

### `cropName(crop): string`, `cropStatsText(crop): string[]`

`Carrot`; `["Grows in 0:15", "Yield 2", "Value 8 each"]` (grow time as `formatClock`, crops per harvest, order value per crop).

### `modeDescription(mode): string`

The second line of `modeButtonText(mode)`: `Last as long as you can`, `Best score in 5:00`.

### `LOCKED_HUB_ROWS`, `HUB_TABS`, `COMING_SOON_TEXT`, `SEED_PLACEHOLDER`

`["Daily Challenge", "Puzzle"]`, `["Hub", "Inventory", "Store", "Profile"]`, `"Coming soon"`, `"Seed: random"`.

### `modeRulesText(mode): string`

Two lines for the pre-run sheet. Survival: filling orders before their timers run out, and a failed order costing a life. Timed: scoring in the run's length (`formatClock(MODES.timed.runTicks)`) and building a combo. Puzzle: planning first.

### `CROP_TRADEOFFS`, `LOCKED_CROPS`, `SKINS`, `OWNED_POWER_UPS` (`placeholders.ts`)

Inventory and Profile stand-ins (see above).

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

## Tutorial (`views/TutorialView.ts`)

A tour of the main tabs, drawn over the real pages. `TUTORIAL_STEPS` (`format.ts`) lists the steps, each `{ page, spot, title, body }`:

| Step | Page      | Lit up                       | About                                      |
| ---- | --------- | ---------------------------- | ------------------------------------------ |
| 1    | Hub       | Nothing (the page is dimmed) | Welcome, with **Skip** and **Show me**     |
| 2    | Hub       | The Survival and Timed cards | Picking a mode                             |
| 3    | Hub       | The trophy                   | Leaderboards                               |
| 4    | Inventory | The first crop row           | Crop XP and levels                         |
| 5    | Inventory | The tabs                     | Power-ups to bring                         |
| 6    | Store     | The tabs                     | What will be sold                          |
| 7    | Profile   | The tabs                     | Stats, run history, almanac and account    |
| 8    | Hub       | The **?** button             | Where help is: **How to play** or **Done** |

- It starts by itself the first time a player reaches the hub on a device (`tutorialSeen` in the save is off), after any username pop-up. **Show me around** in the How to play drawer starts it again.
- Everything is dark but the spot and the page's nav tile, both ringed in yellow. The page takes no taps meanwhile. The card sits under or over the spot, whichever has more room, with the step count and two buttons (`tutorialButtons`): **Back** and **Next** on the steps between.
- Next and Back open the step's page. The hub's selected mode survives the trip.
- In landscape only the spot is lit, and the card of a step about the menu sits beside it.
- Skip, Done, How to play, the × or Esc ends it and sets `tutorialSeen`. Left and Right arrows also page. A tour cut short by a log out or a reload starts over; Reset save data brings it back.

## Leaderboards (Leaderboards scene, landscape only)

A tab of the landscape menu, drawn by the same `LeaderboardView` as portrait's pop-up.

- **Left board:** the mode (**Survival** / **Timed**), the kind of run (**Classic** / **Buffed**) with a line on what counts there, and the player's own place, or what they need to be ranked.
- **Right board:** the top 50, scrolling. Pulsing rows stand in while it loads; then the rows rise in.
- Without a server set up it says `Leaderboards coming soon`. A window that turns portrait goes to the hub, which has the pop-up.

## Motion (`views/slide.ts`, `scenes/Curtain.ts`)

- **Barn doors** (`Curtain`, over every scene): two wooden doors slide shut (300 ms), the next page is made behind them, and they slide open (440 ms). Used between the landing page and the hub, the hub and a run, a run and the next one, and when logging out. Nothing can be tapped meanwhile, and a run's clock starts once they are open.
- **Starting a run** keeps them shut until the run is ready (the server may take a few seconds), with the bobbing plot, `STARTING_RUN_TEXT` and one of `RUN_TIPS`, for at least half a second.
- **Entrances** (`riseIn`): what a page shows rises into place and fades in, from top to bottom, on the landing page, on a page opened through the doors, and in a run. What sits on a card moves with its card. Pop-ups, the settings and the pre-run sheet rise as one piece. Everything moves by steps, so something moved meanwhile still ends in the right place.
- A player who asks for less motion (`prefers-reduced-motion`) gets fades: the doors fade, and nothing slides or pulses.

## How to play (`views/HowToDrawer.ts`)

Four panels, one at a time, from `HOW_TO_PANELS` (`{ title, body }[]`, in `format.ts`): **Orders**, **Storage**, **Upgrades and the shop**, **Events**.

- A drawer that slides in from the right edge (280 ms) over the page the player is on, which stays in view under a shade. It holds a title, the panel's title and body on a parchment card, and the page count (`howToPageText(i)`: `1 / 4`).
- **Back** goes to the previous panel and is disabled on the first. **Next** goes to the next; on the last panel it reads **Done** and closes the drawer.
- **Show me around** (`SHOW_AROUND_TEXT`), under them, starts the tutorial.
- The × or a tap beside the drawer closes it from any panel.
- Keys: Left and Right arrows page, Esc closes.

## Play screen layout

This is portrait; for landscape see Landscape, "During a run". UI plan, section 6 (`views/layout.ts` holds the positions), top to bottom, over the farm background (`bg-run-farm` in the cartoon art's Section 4: sky, a barn and hills, a wooden fence across, then grass with a ploughed soil patch painted on it, a trapezoid narrower at the back; drawn to cover the screen, it matches 720 × 1280):

- **Header**, one wooden row (`StatsView`): lives as hearts (Survival) or the time left (Timed), orders completed, the Score pill, the Coins pill, and the pause button.
- **News ticker** (`NewsTicker`) under the header.
- **Order tickets** (`OrdersView`) in a row.
- The **plot grid** (`PlotsView`): all 15 plots (`MAX_PLOTS`), 3 a row (`PLOT_COLUMNS`), on the background's soil patch, with the **power-up tab** on the left edge. All 15 are drawn from the start: plots the farm hasn't unlocked (see `plotCountFor` in [main.md](main.md)) are greyed tiles with a lock (`ui-icon-lock`) and ignore taps, so a run starts with its back 2 rows open and the rows in front unlock one at a time as Extra plot is bought. The patch is in perspective, so the plots are too: `FIELD` in `layout.ts` holds the patch's edges, straight lines fitted to its wavy edge at a back line (y 520: x 131–579) and a front line (y 1050: x 47–661), and `fieldEdges(y)` gives its width at any height. `fieldRows(5)` stacks the 5 rows from `plotsTop` 522 to `plotsBottom` 1002 (above the effects line), each as tall as the same share of the patch's width at its centre, so rows grow toward the front (about 85 px at the back to 107 px at the front). A row is as wide as the patch at its centre, less 5% each side, split into 3 columns; each tile is 88% of its column wide and 86% of its row tall, so back tiles are smaller and flatter. The rows move down only if the order tickets reach past the first row, as while a rush wave stacks them in two rows.
- The **effects line** and the **crop bar**.
- The **bottom bar** (wooden): the **Storage** pill (count and limit), the **Drawer** button and the **Shop** button. The drawer opens over the crop bar.

There is no right-hand tab any more: lives are bought in the shop's life slot, and Miracle grow moved into the drawer.

## Pause menu (PauseView)

- The **pause** button (right end of the HUD) or P / Esc pauses. The board is shaded and swallows clicks, as before, and the clock stops.
- On a wooden `Paused` panel, three buttons, top to bottom:
    - **Resume:** unpauses (the same as the corner button, which reads `Resume` while paused).
    - **Restart:** a new run of the same mode and crops on a new random seed, the same as the end-of-run Restart.
    - **Quit:** back to the title screen with this mode selected. The run is dropped and its score is not saved, since it never ended.
- The buttons only show, and only take clicks, while paused.

## Juice

Small animations that follow the state. They never change it: every one is worked out from the state before and after (`src/render/cues.ts`, Phaser-free so it can be unit tested) and only drawn by the views.

`cues(prev, next): Cue[]` compares two states and lists what happened:

| Cue                       | When                                                                                           | Drawn as                                                                                                                                                                                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `harvest` (plot, cropId)  | a plot that was `ready` is `empty` (the player, Auto harvest or Helpful neighbor harvested it) | the plot punches up in size, the harvested crop (`crop-<crop>-harvest`, via `cropHarvest`; its crop-bar picture if it has none) jumps out of it, hangs a moment and floats off, and a coin pops out beside it (`fx-coin-pop-frame1` … 4) |
| `score` (points, orderId) | `score` went up; `orderId` is the filled order that left, or `null` when none or several did   | `+N` floats up from that order's card and fades, or from the Score row when `null`                                                                                                                                                       |
| `lifeLost`                | Survival and `lives` went down                                                                 | the camera shakes briefly                                                                                                                                                                                                                |

Orders slide (`orderChanges(prev, next)`, in `cues.ts`, gives `added` ids and `removed` `{ id, failed }`; an order is failed when it left after its `expiresAt` tick):

- A new order's ticket slides in from the window's left edge.
- An order that left slides out to the left and fades: a green-tinted `Filled!` ticket when filled, a red-tinted `Failed` one when failed.
- Tickets that move because one before them left glide to their new place.

Timer pulse (`lowTimePulse(state)`): in Timed, during the last `LOW_TIME_SECONDS` (10) of the run, the `Time left` value turns red and swells at the start of each second, shrinking back over the second. It gives a number from 1 (just ticked) down to 0, or `null` when the time is not low (Survival, before the last 10 seconds, or the run is over). It follows the sim's ticks, so it holds still while paused.

- A cue is only worked out between two states of the same run; a restart starts with no cues.
- Nothing is shown for a `harvest` on a plot that no longer exists (the plot count changed).

## Header (StatsView)

The header is one row drawn from `statRows`: Lives as heart icons (`ui-icon-heart` / `ui-icon-heart-empty` up to `maxLivesFor`; past 6, one heart and `x5`) in Survival, or `Time left` with a stopwatch in Timed; then orders completed (`Filled`, with a check), Score (star) and Coins (coin); the pause button sits at its right end. In Timed the combo (`comboText`) sits on a small chip at the right end of the news ticker row. The other rows (Mode, Survival's count-up Time and Level, Failed, the crops held) are not drawn: the screen itself shows the mode, and the crops held show on the order tickets and in the shop's storage.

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
- Lives are bought from the shop page's life slot (Survival only).

## Upgrade pick (UpgradePickView)

### `upgradeStatLines(def, tier, upgrades): string[]`

What one more copy of `def` at `tier` would change: one line per stat its effects move, `label before → after`, where `before` is `modifiersFor(upgrades)` and `after` is `modifiersFor` with the new copy added. Because both are the run's clamped totals, the line shows what the player would really get: a stat already at its limit gives no line, and one that would pass it shows the limit. A targeted upgrade (one plot or crop) is shown from the run-wide totals, as if its target had no copies yet. Instant upgrades (Promotion) give none. A fake shop card (Fake merchant) shows the real upgrade's line, so the line never gives a fake away.

Labels and units come from `STAT_LABELS`, one per stat (a `Record` over every stat, so a new stat can't ship without one): `%` stats read `95%`, seconds `2 s`, on/off stats `Off → On`, counts a plain number. Examples: `Growth time 100% → 95%`, `Extra crops a harvest 0 → 1`, `See the next order Off → On`.

Shown over the board while `state.upgradeOffer` is not `null` (Survival only). Cards are parchment, with a ribbon (`ui-card-band`) tinted the tier's colour and labelled with the **upgrade's name** (shrunk to fit when long), and the upgrade's picture (`upgradeIcon`). The tier is not written anywhere: the ribbon's colour tells it (Dec 8, 2026).

- A shade covers the board and swallows clicks, like the pause shade. Any plot choosing (fertilizer, Miracle grow, a power-up) stops when it opens.
- Title `Choose an upgrade`, and one card per offered card, side by side.
- Each card's text (`upgradeCardText`): the name (on the ribbon), the one-line description with the tier's values filled in, what picking it changes (`upgradeStatLines`, in dark green), and how many copies the player will have after picking it out of `maxCopies`, e.g. `Fast growth
Crops grow 7% faster
Growth time 93% → 86%
2 / 5`.
- The card's frame is coloured by tier, one colour per tier, so the tier reads at a glance.
- **Untargeted card:** clicking it sends `chooseUpgrade` through `act()`, so it is logged; the view closes and time resumes.
- **Targeted card:** clicking it moves to a second step instead of picking. The title becomes `Choose a plot` or `Choose a crop`.
    - One button per target in `validTargets`, in that order: `Plot 1`, `Plot 2`, … for plot upgrades (`targetText`), crop ids for crop upgrades.
    - Clicking a target sends `chooseUpgrade { upgradeId, target }` through `act()`. A **Back** button returns to the cards without sending anything.
- **Reroll** button under the cards (`rerollText`): `Reroll` and the next reroll's price (`rerollPriceFor`). Disabled when `canReroll` is false. Clicking it sends `rerollOffer` through `act()`; the cards are rebuilt for the new offer, and the price shown rises.
- The game loop does not step while an offer is open. Pause still works on top of it.

## Crop bar (CropBar)

> Day 8b: replaces the plant picker that opened when an empty plot was clicked.

A row of wooden crop tiles on the play screen, always visible while the run is on, one per crop in id order: the crop's picture, its name (`cropName`) and grow time (`formatClock`). With four crops brought (garlic, carrot, pumpkin, wheat) the tiles narrow to fit the screen, with a smaller picture and text. The pre-run sheet's crop buttons narrow the same way.

- Clicking a crop selects it (yellow ring and a golden tile). One crop is selected at a time; the first crop is selected when the run starts. Clicking the selected crop again keeps it selected.
- Clicking an empty plot sends `plant { plot, cropId }` with the selected crop through `act()`. The crop stays selected, so several plots can be planted in a row.
- Clicking a ready plot harvests it and a plot with Crows scares them, whatever crop is selected, as before.
- Clicking a growing plot Birds seeded (`SEEDS`) sends `digUp { plot }`. Clicking any other growing plot sends `waterPlot { plot }`, which only works during a Drought; otherwise nothing happens.
- While a plot is being chosen for a power-up, fertilizer or Miracle grow, a plot click does that instead of planting.
- The selected crop is screen state kept by the Game scene, never part of `GameState`, so it is not logged.

## Drawer (DrawerView)

In landscape its buttons are always on the board beside the field instead. In portrait, a parchment sheet that opens over the crop bar, above the bottom bar, and never pauses the clock. It starts closed; the blue **Drawer** button in the bottom bar opens it and folds it away again (the button is yellow while it is open). The crop bar is hidden, and takes no clicks, while the drawer is open. It holds the actions that need the board:

- **Storage pill** in the bottom bar, always shown: a crate, `Storage`, the count from `storageText` (`12 / 25`) and a small bar filled by `storageFill`. It turns red and the count adds `FULL` when `isStorageFull`.
- **Fertilize** (`fertilizeText`: how many are held) starts choosing a plot: the plots in `fertilizerTargets` are outlined and the rest dimmed, as for a plot power-up, and the button says `Cancel`. Clicking a highlighted plot sends `useFertilizer`; clicking anything else, Esc, or starting a power-up cancels. Disabled with no fertilizer or nothing to fertilize.
- **Miracle grow**, beside Fertilize once the upgrade is owned (Fertilize is centred otherwise): `miracleGrowText` on one line, `Miracle grow · ready` or the time left on the recharge (`formatClock(miracleReadyAt − tick)`). Enabled when `miracleTargets` is not empty. Clicking starts choosing a plot: the plots in `miracleTargets` are outlined and the rest dimmed, and the button says `Cancel`. Clicking a highlighted plot sends `useMiracleGrow { plot }`; clicking the button again, anything else, Esc, starting a power-up or fertilizer cancels. Choosing ends when no plot is a target any more, and when the game pauses, ends or opens an upgrade offer.
- A fertilized crop shows a fertilizer badge along the top of its plot (`plotOverlays`).
- A plot Lucky clover marked shows a clover badge until its next harvest (`plotOverlays`).
- During a Drought, a growing crop it holds sits on cracked soil (`overlay-drought`), and one a tap is keeping watered shows a rain badge (`plotOverlays`). A crop Birds planted has a bird hopping on it while it grows.
- The drawer's buttons are off while paused, while an upgrade offer or the shop page is open, and after the run ends.

## Power-ups (PowerUpBar)

A tab on the left edge of the board with one round slot per power-up slot, in both modes. Hidden when `allowPowerUps` is off. The Game scene starts runs with `allowPowerUps: true` (the Daily Challenge will turn it off).

- One slot per `powerUpSlots`, top to bottom in `powerUps` order; when pre-loaded power-ups fill past the slot count, one slot per held power-up. A held power-up shows its badge (`powerup-*`); an empty slot is a dashed circle (`ui-slot-empty`). A slot that can't be used now is faded; the one being aimed has a yellow ring.
- Pointing at a slot, or aiming one, shows `Name: text` (`powerUpButtonText`, with `{seconds}` filled in from `durationFor`, so Long-lasting shows the longer time) on the line under the board, in place of the effects.
- On a touch screen a slot is used on release: a tap shorter than 300 ms (`HOLD_MS`) uses it, holding longer only shows its text until the finger lifts, and sliding off cancels. A mouse uses it on the press.
- A button is enabled only when `canUsePowerUp` is true for it (with any valid target, for a plot power-up), so the screen and the rules can't disagree.
- **Untargeted power-up:** clicking sends `usePowerUp { slot }` through `act()`.
- **Plot power-up (Ready one):** clicking enters target mode. The plots in `powerUpTargets` are highlighted and the rest greyed out; clicking a highlighted plot sends `usePowerUp { slot, target }` through `act()`. Clicking the button again, Esc (which pauses otherwise) or a click on a dimmed plot cancels without sending anything. Target mode also ends when no plot is a valid target any more, and when the game pauses, ends or opens an upgrade offer. While in target mode a plot click never plants or harvests.
- **Order power-up (Finish one):** the same, on the order cards: the cards in `powerUpTargets` (open order ids) are outlined and the rest dimmed; clicking one sends `usePowerUp { slot, target: orderId }`. A click on any card or plot that isn't a valid target cancels. While in target mode an order click never delivers.
- The bar is covered by the upgrade-pick shade like the rest of the board.

### Active effects

The line under the board lists each lasting effect **started by a power-up** with `endsAt > tick` and the seconds left (`activeEffectText`), e.g. `Order freeze 7s`. Seconds left are `ceil((endsAt − tick) / TICKS_PER_SECOND)`, so it never shows `0s` while the effect still has ticks to run. An effect on its `endsAt` tick has done its last tick and is not listed. While an Order freeze is active, order countdown bars are drawn in a frozen colour. Event effects are shown by the event banner instead, so they are not listed twice. The one exception is Scarecrow, whose guard outlasts its event: while `tick < scarecrowUntil` the line ends with `Scarecrow 45s` (`scarecrowText`). The line shows whenever it has something to list, even with power-ups off.

## News ticker (NewsTicker)

A newsprint strip (`ui-news-banner`) right under the header, always shown, that never takes clicks and never stops play. In Timed it stops short of the combo chip at the row's right end.

- **Nothing to report:** `All quiet on the farm` (`TICKER_IDLE_TEXT`), faded, with the rolled-up paper.
- **News** (`tick < warnAt`, events with `news` only, `allowEvents` on): plain newsprint with the rolled-up paper and `NEWS  Cold snap on the way` (`newsText`). `eventBannerText` is `null` then.
- **Warning** (`warnAt <= tick < startsAt`): `eventBannerText` gives `Frost in 4s`, with the seconds until `startsAt` rounded up, and the event's icon (`event-*`). A plot event adds its plot: `Moles → Plot 2 in 4s`.
- **Running** (lasting events, `startsAt <= tick < endsAt`): `Frost 6s`, with the seconds until `endsAt` rounded up.
- Instant events show their warning only; on the tick they start the line is gone.
- The strip is green-tinted for good events and red-tinted for bad ones.
- **Rush waves** (Timed): `rushBannerText` on orange-tinted newsprint (see Rush waves). With an event line at the same time, both share the strip, the rush first, joined by `·`.

### Plot overlays

Each plot is a raised soil tile on the patch (cartoon art, Section 4, cropped to its drawn part; `PLOT_TILES` and `plotTile` in `art.ts`). There are three, drawn for the patch's perspective: `plot-tile-left` for the left column (leaning in to the right), `plot-tile-middle`, and `plot-tile-right`. Each is stretched to its row's tile size. `PLOT_TILES.top` is the share of a tile's height that is its flat top (88%; the rest is its front lip): frost and drought cover that, and crops stand on its middle. A plot's tap area runs from the tile's foot up a row's height, so tapping its crop counts but not the row behind. Each shows its crop drawn at its stage, scaled to the tile (95% of the art at a 210 px tile): the seed mound for the first quarter of growth, then `crop-*-stage2`, `stage3` from 60%, and `stage4` with a sparkle ring (`fx-ready-glow`) once ready. A growing crop has a growth ring at its tile's bottom-right: `fx-progress-ring-1` … `8` (32 px), filling clockwise in white, one eighth per frame (`growthRingFrame`: the eighths begun, 1 at the start, 8 once past seven eighths). It replaced the growth bar. Drawn by `PlotsView` from the state:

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

While `isFogged(state)` (a `fog` effect is working): growing plots show `?` instead of their growth ring, and order tickets show `?:??` instead of the time left (`orderFooterText`) and hide their countdown bar. Crop names, amounts and values stay visible.

## Order tickets (OrdersView)

Each open order is a pinned paper ticket (`ui-order-ticket`): its title and tags (`orderTitle`), one row per crop (`orderCropRows`: the crop's icon, `x4` and `have 2`), then the coins it pays and the time left (`orderFooterText`), and a countdown bar that is green, red in its last quarter, and blue while order timers are frozen. A ticket that can be filled now has a green ring; while an order power-up is aimed, the tickets it can fill have a yellow ring and the rest are dimmed.

### `orderCropRows(order, state)`, `orderFooterText(order, state)`

`[{ cropId: "garlic", amount: "x4", have: "have 2" }, …]`, one per crop in `required`; `{ value: "8", time: "0:50" }`, with `?:??` for the time in fog.

### Mixed orders and arrivals

- **Mixed orders** (two crops, see [orders.md](orders.md)) list two crop rows, so their ticket is a row taller than a one-crop ticket; the row of tickets takes the height of its tallest, as for a Giant order. They get no tag: `MIXED` stays the Mix-up's tag. The green ring needs both crops held.
- **Fewer than the most:** regular orders arrive one at a time (see `step` in [main.md](main.md)), so the board often shows fewer tickets than the level allows, down to one. A row with fewer than 3 tickets keeps the wide ticket size and fills from the left.
- **Next arrival** (`nextArrivalText(state)`): while a regular order is on its way, the next free spot (the last row's free place, or under the tickets when that row is full) shows `Next order` over `in 0:05` in faded text. It says nothing when the board is empty or full, when the next order comes on the next step, while a Giant order blocks new orders, or once the run has ended. With Sneak peek, the wait goes under the peek ticket's order instead (`in 0:05`).
- **Arriving:** a new ticket slides in from the left whenever it comes, as before; with orders arriving over time this happens one ticket at a time.

## Small orders (OrdersView)

An order Small order halved has `SMALL` after its number on the first line of its card (`Order #4  SMALL`), and so does a Sneak peek card for one (`Next order  SMALL`).

An order Generous customer tipped has `TIP +10` (its `tip`) after any other tags (`Order #4  SMALL TIP +10`).

An order a Mix-up changed has `MIXED` after its other tags, before any tip (`Order #4  SMALL MIXED TIP +10`), so the player sees which order wants something new. It keeps the tag until it is filled or fails.

A Giant order has `GIANT x3` (how many orders it merged) before any other tags (`Order #6  GIANT x3 TIP +4`). Its ticket lists one row per crop, so it is taller than the usual one; its row of tickets takes the height of the tallest. A Giant order is the only open order while it is open, so in practice it never pushes others.

## Rush waves (NewsTicker, OrdersView)

Timed only.

- **Ticker** (`rushBannerText`), orange-tinted, ahead of any event line.
    - During a wave's warning (`upcomingRushWave`): `Rush wave in 3s`, seconds rounded up.
    - While any rush order is open: `Rush wave! 2 left`.
    - Not shown otherwise, in Survival and once the run has ended.
- **Tickets:** a rush order's ticket is tinted orange and has `RUSH` after its number (`Order #5  RUSH`, or `Order #5  RUSH SMALL`).
- **Layout** (portrait): up to 3 open orders sit in one row of wide tickets. With more, tickets narrow to 4 a row and list their crops two to a line, and the rows stack down; the plot grid starts below them. Rush orders sit outside the regular cap, and later waves bring more (2, 3, then 4), so the last wave can stack 7 tickets in two rows.

## Sneak peek (OrdersView)

With Sneak peek, a dimmed ticket after the open orders (in the last row's free spot, or under the row when it is full) shows `nextOrderPreview(state, crops)` as `Next order`, one `crop xN` line per crop, and its value (`nextOrderText`). It takes no clicks. Hidden without the upgrade.

The overlay rules come from `plotOverlays(state)` in `format.ts`, which returns one list of overlay names per plot, so they can be unit tested without Phaser.

## Shop page (ShopScene)

> Day 8b: replaces the Day 8 `ShopView` that opened by itself on a schedule (see [shop.md](shop.md)). UI plan, section 6: two tabs instead of three sections.

A Phaser scene launched over the Game scene (`scene.launch`). The Game scene keeps the `GameState`, the tick loop and the action log; it hands the shop page a way to read the state and its `act()` function, so every move made in the shop is checked by the sim and logged.

- **Shop button** (yellow, with a market stall) at the right end of the bottom bar: `Shop`, with the free restocks banked when there are any (`shopButtonText`: `Shop\n2 free`). Clicking it sends `openShop`; the shop page opens and the clock stops. It is disabled while an upgrade offer is open (the pick comes first), while paused, and after the run ends.
- The page covers the whole screen. At the top, a wooden header: `Shop` with the paused sign, the coins held on a yellow pill, and a round × that closes the page. Then two tab buttons, **Shop** and **Your upgrades**, the open one yellow. It opens on **Shop**. A green **Back to farm** button at the bottom (or the ×) sends `closeShop`; the clock resumes. Swiping between tabs may come later.
- **Shop tab**, top to bottom:
    - **Stock cards** (parchment), 6 in 2 rows of 3, in slot order (upgrades, then power-ups, then the life in Survival; see `stockSlots` in [shop.md](shop.md)). Each card (`shopItemText`): a ribbon in the tier's colour for an upgrade, purple for a power-up, red for a life, labelled with the item's name (the first line of `shopItemText`; no tier text); the item's picture; and the rest of the text under it: an upgrade as on a pick card (description, then the `upgradeStatLines` line in dark green, then the copy count after buying; Promotion has neither), a power-up's description and `Power-up`, a life with the hearts after buying, or `Lives full`.
    - Under each card's text a yellow **Buy** button with a coin and the price (`shopPriceText`: `Buy 18`), disabled when `canBuyAny` is false. A sold card shows `SOLD`; a Maxed card is greyed out and shows `Maxed` on a gold rosette and no button.
    - A targeted upgrade, or Promotion, moves to a second step: `Choose a plot`, `Choose a crop` or `Choose an upgrade to promote`, one button per valid target (3 to a row, in a scrolling list), and **Back** under the list. Plot targets use `targetText`; Promotion targets show the copy's name and its tier now and after (`promotionTargetText`).
    - **Restock** (`restockText` on one line: `Restock · free (2 left)` or `Restock · 10 coins`), disabled when `canRestock` is false, and beside it the progress to the next free restock (`freeRestockText`: `Next free restock in 3 orders`, or `Free restocks full`).
    - **Storage:** the crate, the storage text (`storageText`, plus `FULL`) and bar, and the fertilizer held; then a scrolling list (see Lists) between it and Back to farm with a row per crop: its icon, name and how many are held, **Sell 1** (`sellButtonText` for 1), **Sell all** (`sellAllText`: everything held and what it pays) and **Compost** (`compostText`: `Compost\n2 → 1`, or `Compost\nneeds upgrade` without Compost), which makes one fertilizer. Each is disabled when it can't be done.
- **Your upgrades tab:** every owned copy, a row each: its picture, a stripe in its tier's colour, `ownedUpgradeText` (name, tier, and its plot or crop; a fake copy adds `FAKE`) over its description at that tier (`upgradeDescription`), and **Sell** with its refund, or the reason it can't be sold (`sellRefundText`: `Sell +15`, `Can't sell`, `Needed by Bigger bumper`, `Barn too full`, or `Fake: 3 orders left` for a fake copy). The rows are a scrolling list (see Lists) down to Back to farm; it replaced the ▲ / ▼ buttons.
- **Fake cards** (Fake merchant): with Keen eye, a fake card's text ends with a `FAKE` line (`shopItemText`). Without it, it looks like any other card.
- Every button sends its action through `act()`, so it is logged.
- Built as the `Shop` scene (`scenes/Shop.ts`). The Game scene pauses itself (`scene.pause`) while the page is up and resumes on Close, so its keys (P, R, L) wait. Esc closes the page, or goes Back from choosing a target.

## End of run (GameOverView)

Shown over the board as soon as `status` is `'ended'`: a wooden panel with trophies either side of the title and the summary on a parchment card.

- Title (`gameOverTitle`): `Game over` in Survival (lives ran out), `Time's up` in Timed.
- Summary (`gameOverText`), one item per line:
    - The score, from `scoreBreakdown` (see [scoring.md](scoring.md)): `Order points 340`, then one line per end-of-run line whose points aren't 0 (`Best combo bonus +140`, `Failed orders -15`, `Coins left +6`), then `Final score 465`.
    - Survival: `Orders filled`, `Orders failed`, `Time survived`, `Level reached`.
    - Timed: `Orders filled`, `Orders failed`, `Best combo` (the longest streak).
    - Then the high-score line (`bestScoreText(best, newBest, debugged)`): `New best!` when the final score beat the board's saved best (the mode's, or its Classic board; and was saved), else `Best 465`.
    - Last, one line per crop that earned XP (`xpGainText`): `Carrot +54 XP`, with ` · Level 3!` when it levelled up. A debugged run earns none. A run changed by the debug menu is never saved and shows `Not saved (debugged run)`. The score is recorded once, when the run ends (see [saves.md](saves.md)).
- The HUD's `Score` row shows `GameState.score` (the order points) during the run; the end-of-run lines only appear on the summary.
- Two buttons:
    - **Restart:** a new run of the same mode on a new random seed.
    - **Menu:** back to the hub, with the mode just played selected.
- The R debug key (dev builds only, like the debug line, L and the debug menu) still restarts the same mode on the same seed.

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
- `upgradeCardText` shows name, description with that tier's values (a tiered and a non-tiered example, and one with two effects), the stat line and the copy count after picking; it never names the tier.
- `upgradeStatLines`: one line per stat for a two-effect upgrade; the run's totals before and after; no line for a stat already at its cap; `Off → On` for an on/off upgrade; none for Promotion; `STAT_LABELS` has every stat.
- `powerUpButtonText` gives the name, then the text with `{seconds}` filled from `durationFor`, with and without Long-lasting.
- `shownEffects` and `ordersFrozen` leave out an effect on its `endsAt` tick; `shownEffects` lists only power-up effects.
- `newsText` gives the headline from announcement to `warnAt` and `null` after, and for events without news; `eventBannerText` is `null` during the news. `scarecrowText` counts down to `scarecrowUntil`. `plotOverlays` marks `cloverPlots`.
- `eventBannerText` for the warning of an untargeted and a plot event, for a running lasting event, rounding seconds up, and `null` with no event.
- `plotOverlays` for each row of the overlay table, including a shielded plot left out of Frost and Crows.
- `activeEffectText` shows the name and seconds left, rounding up: `1s` with one tick left, `10s` with 100.
- `isFogged` follows the fog effect's working ticks; `orderFooterText` shows `?:??` in fog.
- `nextOrderText` lists the next order's crops and value.
- `nextArrivalText` gives `Next order in 0:05` while a regular order is on its way (rush orders don't fill the board), and `null` with the board empty or full, the order due on the next step, a Giant order open, or the run over.
- `orderTitle` and `nextOrderText` add `SMALL` to the title of a halved order; `orderTitle` adds `TIP +N` after it for a tipped order, and nothing with no tip; `MIXED` comes before the tip on a mixed order.
- `heartsText(lives, max)` shows a full heart per life and an empty one up to the cap.
- `plotOverlays` marks every plot Worms are working on.
- The Level row and the game-over level follow `runLevel` (Steady pace).
- Storage, selling, fertilizer and reroll text: see the "Screen text" tests in [economy.md](economy.md). `sellButtonText` shows Premium produce's boosted price, and a Price crash's lower one while it works.
- `miracleGrowText` reads `ready` with no recharge left (and on `miracleReadyAt` itself), and the time left otherwise.
- Shop: `shopItemText` for an upgrade, Promotion, a power-up and a life slot (and `Lives full`); `shopPriceText` follows `itemPrice` (with Discount card) and shows `SOLD` and `Maxed`; `sellRefundText` follows `sellRefund` and gives each refusal's label; `restockText` shows `free` with the count left while a free restock is banked, else the price; `freeRestockText` counts the orders left, and says full when the bank is; `shopButtonText` shows the banked count; `promotionTargetText` shows the tier now and after. (`shopTimerText` went with the running shop.)
- `farmNews` logs an event once, from its warning on, newest first; `newsEntryText` follows the banner, then gives the time; `runningLines`; `stackUpgrades` counts alike copies, keeping other targets and fakes apart.
- `shopItemText` adds `FAKE` to a fake card only with Keen eye; `ownedUpgradeText` adds `FAKE` to a fake copy; `sellRefundText` shows the orders left on a fake copy.
- `raccoonText` gives the text and seconds left, rounding up, while a raccoon works, and `null` before it starts and on its `endsAt`.
- `modeBestText`, `hubBestText`, `bestScoreText` (new best, not, debugged) and `soundButtonText`.
- `modeName` and `modeRulesText` for Classic runs, `runKindNote`, `powerUpSlotsNote`.
- Pre-run picks: `CROPS_TO_BRING` is 3 and `cropsNeeded` caps it at the crop count; `defaultCropPicks` keeps a full set of last picks in table order, else the first 3; `toggleCropPick` unpicks, picks while there is room and gives `null` when full, without changing its input; `cropPickText` counts and says ready; `powerUpsLeft` takes off the copies in the other slots (not the slot's own); `powerUpOwnedText`.
- `skinRow` shows every skin that fits, else one fewer and a `+N` for the rest.
- `growthRingFrame` counts the eighths begun: 1 at 0 and at exactly 1/8, 2 just past it, 8 from just past 7/8 and at 1 or more.
- Crop level text: `cropLevelText`, `cropXpText`, `levelBonusText`, `levelUpText`, `xpGainText`.
- `filterRuns`, `runDetailText` (Classic, one order), `runWhenText` (calendar days, a clock that runs ahead, the year) and `noRunsText`.
- `TUTORIAL_STEPS` visits Hub, Inventory, Store and Profile in order and ends on the hub; `tutorialButtons`.
- `HOW_TO_PANELS` has the four panels in order, each with a title and body; `howToPageText` counts from 1.
- `cropStatsText` lists grow time, yield, order value and the fertilizer rate; `INVENTORY_SECTIONS` is Crops, Power-ups; `LOCKED_HUB_ROWS` is Daily Challenge then Puzzle.
- `modeRulesText` gives two lines for each mode, Timed with its run length; `sellAllText` pays for everything held; `compostText` gives the rate, or that the upgrade is needed; the ticker's idle line and the reset button's two steps.

## Tests (`layoutRule.test.ts`)

- `fitsWide`: true for wide computer and tablet windows, false for tall or squarish ones and always false on a phone.
- `isPhone`: a touch screen with a short side, held either way; not a tablet, and not a small computer window.

## Tests (`cues.test.ts`)

- `cues`: a harvested plot gives `harvest` with the crop that was picked; a plot that went from `ready` to `growing` (Moles) does not; a score rise gives `score` with the one filled order's id, or `null` when two orders were filled; a lost life in Survival gives `lifeLost`; two equal states give no cues.
- `orderChanges`: a new id is `added`; an order that left before its `expiresAt` is removed and not failed; one that left after it is failed.
- `lowTimePulse`: `null` in Survival and before the last 10 seconds of a Timed run; 1 on the tick a second starts in the last 10 seconds, falling towards 0 through the second; `null` once the run has ended.

## Open items

- [x] Garlic uses its own art everywhere: growth stages on the plots, and an icon and crop-bar picture made from its harvested picture in orders, storage, the crop bar and the Inventory. The round menu portrait is no longer used.
- [ ] A use for garlic's growth-and-harvest strip.
- [ ] Phones: try it on a real iPhone and Android phone. The smallest hub text (13 to 16 px, such as the XP bars and Profile's labels) is still small there.
- [ ] Portrait has no way to the news or the feedback pop-up yet.
- [ ] Landscape: try it on a real tablet. Text entry in the account pop-up has not been tried there.
- [ ] Not built from the UI plan yet: the Daily Challenge (locked until its fixed modifiers and shared seed are decided), Buffed runs in local high scores (a Buffed run with pre-loaded power-ups still counts for the Buffed best; the online boards do split them), the crop detail sheet, equipping skins (the farm banner doesn't show equipped skins yet), the run detail and Play this seed, the first-launch how-to-play prompt, the music toggle (the game has no music yet), the store's buying flow, rotating loading tips and the sprout animation, the new-best glow on the hub, and the angled front view for plot art.
- [ ] Mode cards show the best score only: the longest run (Survival) and best combo (Timed) need saves to record them.
- [x] UI plan, section 6: one-row header, news ticker under it, up to 15 plots in rows of 3, bottom bar with Storage, Drawer and Shop, and a two-tab shop page with storage under the stock.
- [x] Pre-run sheet with Buffed / Classic, crop picks, power-up slots and the seed field; Settings has Reset save data.
- [x] Lists (Dec 2026): every list that can outgrow its space scrolls (`ScrollList`): shop storage, target picks and Your upgrades, the Inventory's crops and power-ups, store tabs, run history, the pick pages. A crop with more skins than fit opens them all in a pop-up instead of scrolling its row sideways.
- [x] Button labels no longer keep a stale outline after a style change (blue tab back to cream), and pressed buttons always spring back.
- [x] Pre-run sheet (Dec 2026): exactly 3 crops, picked on a crop page; up to 3 power-ups pre-loaded from the owned ones on a power-up page (with Remove), held from tick 0 (`GameConfig.startPowerUps`). The Store shows the paid coins held.
- [ ] Pre-loaded power-ups come from the placeholder `OWNED_POWER_UPS` and aren't used up; once saves track power-ups, starting a run should take them out of the save. Should a run be able to bring fewer than 3 crops (or pick 3 from more once crops unlock)? For now it is always 3.
- [ ] A pre-run run that brings power-ups should go on a Buffed board once leaderboards exist (design doc); the sheet's note doesn't say so yet.
- [x] Classic Survival and Classic Timed (Dec 2026): picked on the pre-run sheet, with their own high scores. Crop levels shown and bought on the Inventory page; XP shown on the end-of-run panel.
- [ ] Classic Survival and Classic Timed could get their own hub cards; for now they are a switch on the pre-run sheet.
- [x] Hub reference layout (Dec 2026): the hub page frame on every hub page (farm background and logo, name / currency / gear in the top corners, one board, yellow and cream nav tiles), blue in-board tabs, and the Inventory's Crops and Power-ups tabs with crop rows, skin slots, the crop pop-up and power-up cards.
- [ ] Hub reference layout, still to do: the new parts in the Asset List (board vines and nails, nav tile art, the blue tab segment, skin slot art, the Run History ribbon, wheat sprigs) are drawn in code or reuse pack pieces until their art exists; the hub has no Start Run button (each card's Play opens the sheet).
- [ ] Power-ups may become upgradeable; the power-up pop-up would then get a level and an upgrade button.
- [ ] The Store and Profile pages show hard-coded data (`placeholders.ts`): the avatar and the store stock. Purchases are not built.

- [x] A Giant order that merged several crops overflowed its fixed 100 px card. Cards now grow to fit their text.
- [ ] Layout choices made as defaults, to confirm: the first crop starts selected in the crop bar; the drawer starts closed and opens over the crop bar with Fertilize and Miracle grow; lives are bought only from the shop's life slot (the play screen's Buy life tab is gone); Timed's combo sits on a chip at the right of the ticker row.

- [ ] Plot upgrades: pick the plot on the board itself (valid plots highlighted, the rest greyed out) instead of a row of `Plot N` buttons, once a plot upgrade can be offered. Greenhouse is the first (see [events.md](events.md)).

- [x] Combo multiplier in Timed, with a Combo row in the HUD and best combo on the summary.
- [x] Rush waves in Timed (Day 5), with a warning banner.
- [x] High score per mode on the mode select (Day 5 saves).
- [ ] Puzzle in the picker once puzzle levels exist.
