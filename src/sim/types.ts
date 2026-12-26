type RNGState = number
// One generator per system, so one system's draws never shift another's.
type RNGStreams = {
    orders: RNGState
    upgrades: RNGState
    harvest: RNGState
    drops: RNGState
    events: RNGState
    lives: RNGState // Second chance rolls
    shrink: RNGState // Small order rolls
    rush: RNGState // Timed rush wave orders
    shop: RNGState // shop stock
}
type RNGSeed = number
type GameMode = "survival" | "timed" | "puzzle"
type GameStatus = "running" | "ended"

type Crop = {
    id: string
    growTicks: number
    yield: number
    value: number
    fertilizerCost: number // crops of this kind used up to make one fertilizer
}

type CropTable = Record<string, Crop> // cropId -> Crop

type Inventory = Record<string, number> // cropId -> amount held, missing means 0

type Plot =
    | { state: "empty" }
    // readyAt fixed at planting (fertilizer and effects move it); fertilized is set once
    // fertilizer is used on this planting, and absent before
    | {
          state: "growing"
          cropId: string
          plantedAt: number
          readyAt: number
          fertilized?: true
          seeded?: true // Birds planted it; digUp can empty it while it grows
      }
    | { state: "ready"; cropId: string }

type Order = {
    id: number
    required: Record<string, number> // cropId -> amount
    value: number
    expiresAt: number // last tick the order can be filled; fails on the tick after
    timeLimit: number // ticks the order was given when created
    small: boolean // Small order halved its amounts
    rush: boolean // a Timed rush wave added it
    tip: number // extra coins filling it pays (Generous customer)
    mixed: boolean // a Mix-up changed which crops it wants
    giant: { orders: number; coinsPct: number } | null // Giant order: orders merged, % of their pay
}

// How step creates orders at the current difficulty.
type OrderRules = {
    maxOpenOrders: number // most regular orders open at once (rush and event orders don't count)
    orderTicks: number
    minAmount: number
    maxAmount: number
    intervalTicks: number // ticks between one regular order arriving and the next
    mixChancePct: number // % chance a new order asks for two crops instead of one
}

type GameState = {
    mode: GameMode
    status: GameStatus
    tick: number
    rng: RNGStreams
    plots: Plot[]
    inventory: Inventory
    orders: Order[]
    nextOrderId: number
    nextOrderAt: number // first tick the next regular order may arrive (an empty board never waits)
    score: number
    ordersCompleted: number
    ordersFailed: number
    lives: number // Survival only; the run ends at 0
    coins: number // in-run coins, reset every run
    livesBought: number // sets the next life's price
    upgrades: OwnedUpgrade[] // copies picked this run, in pick order
    upgradeOffer: OfferCard[] | null // cards on offer while the player chooses; time stops while set
    offersMade: number // upgrade offers made this run
    allowPowerUps: boolean // copied from GameConfig so the rules can read it (false in Standard)
    standard: boolean // a Standard run: no power-ups and no crop level bonuses
    cropLevels: Record<string, number> // cropId -> level brought into the run; {} in Standard
    cropOrders: Record<string, number> // cropId -> filled orders it was delivered in (for XP)
    powerUps: string[] // held power-up ids, one per slot, in drop order
    activeEffects: ActiveEffect[] // lasting effects working right now
    allowEvents: boolean // copied from GameConfig so the rules can read it
    event: RunEvent | null // the announced or running event
    nextEventAt: number // first tick a new event may be announced on
    cloverPlots: number[] // plots Lucky clover marked for a double harvest, ascending
    scarecrowUntil: number // first tick Scarecrow no longer keeps scaredOff events away
    secondWind: boolean // Survival: a life was lost, so the next new order gets Second wind time
    combo: number // Timed: orders filled in a row; sets the score multiplier (comboPct)
    comboEndsAt: number // Timed: last tick the streak survives without another fill (0 with no streak)
    bestCombo: number // Timed: longest streak this run
    giantPenaltyUntil: number // first tick after a failed Giant order's penalty (0 when none)
    comboMisses: number // Timed: failed orders Combo keeper has forgiven in the current streak
    pairOpenUntil: number // Timed: last tick a fill pairs with the one before (Double delivery); 0 = none
    fertilizer: number // fertilizer held; doesn't count toward storage
    rerollsThisOffer: number // paid rerolls of the open offer; sets the next reroll's price
    miracleReadyAt: number // first tick Miracle grow can be used again (0: ready)
    shop: ShopState // the shop: open or closed, its stock and the free restock bank
    nextInterestAt: number // the tick the next Interest payment is made on
}

// What the run's upgrades add up to. Worked out from GameState.upgrades, never stored.
type Modifiers = {
    extraPlots: number // plots added on top of START_PLOTS
    growthPct: number // % of a crop's growTicks; 100 = normal
    yieldBonus: number // extra crops per harvest
    bumperChance: number // % chance that a harvest gives 1 more crop
    orderTimePct: number // % of the order time limit
    coinsPerOrder: number // extra coins per filled order (Survival)
    lifePricePct: number // % of the normal life price
    dropChance: number // % chance that a harvest drops a power-up
    powerUpSlots: number // power-ups the player can hold at once
    powerUpDurationPct: number // % of a lasting power-up's length
    warnBonusSeconds: number // extra seconds of warning before an event
    goodEventPct: number // % chance an announced event is a good one
    eventGapPct: number // % of the gap between events
    rainCutPct: number // % of Rain shower's growth cut
    sunnyDurationPct: number // % of Sunny spell's length
    deliverBonusPct: number // % of Generous customer's bonus coins
    frostDurationPct: number // % of Frost's length
    crowDurationPct: number // % of Crows' length
    moleBlockChance: number // % chance Moles do nothing
    shielded: number // 1 on a Greenhouse plot: bad events skip it
    bumperExtra: number // crops a Bumper harvest roll adds when it hits
    smallOrderChance: number // % chance a new order asks for half as many crops
    sneakPeek: number // 1: the next order is shown before it arrives
    pestBan: number // 1: Drought, Birds and Crows never come (Pest control)
    earlyBirdCoins: number // coins for filling an order with at least half its time left (Survival)
    levelPacePct: number // % of filled orders a Survival level takes; 120 = levels come 20% slower
    extraLives: number // lives added on top of the starting lives (Survival)
    lastStandGrowthPct: number // % of growth time for crops planted on the last life (Survival)
    secondChance: number // % chance a failed order costs no life (Survival)
    secondWindPct: number // % of the time limit of the first new order after a lost life
    wormBonusPct: number // % of Worms' extra crops
    neighborReplant: number // 1: Helpful neighbor replants what they harvest
    cloverExtraPlots: number // more plots Lucky clover marks (Four-leaf)
    waterBonusSeconds: number // seconds added to each Drought watering tap (Irrigation)
    birdPlotsPct: number // % of the plots Birds seed
    rotPct: number // % of Rot's share of storage
    fogDurationPct: number // % of Fog's length
    emergencyTimePct: number // % of an Emergency order's time share
    crashPricePct: number // % of a Price crash's share of the sell price (Price floor)
    mixKeepPct: number // % of a mixed order's amount that stays the original crop (Clear orders)
    raccoonDurationPct: number // % of how long a Raccoon stays before it takes crops (Guard dog)
    fakeReveal: number // 1: the shop labels the Fake merchant's cards (Keen eye)
    storageBonus: number // crops storage holds on top of the mode's cap (Bigger barn)
    fertilizerUnlocked: number // 1: fertilizer can be made and used when economy.json locks it
    comboMissesForgiven: number // Timed: failed orders per streak that don't break the combo
    comboStepBonusPct: number // Timed: % added to the combo's step per order in a row
    comboStartPct: number // Timed: % added to the combo multiplier, from x1 up
    rushValuePct: number // Timed: % added to rush waves' value boost
    finalePct: number // Timed: % more points for orders filled in the last finaleTicks
    doubleDeliveryPct: number // Timed: % more points for a fill that pairs with the one before
    sellPricePct: number // % of the usual sell price (Premium produce)
    miracleGrow: number // 1: the Miracle grow button is unlocked
    miracleRechargeSeconds: number // seconds Miracle grow takes to recharge after a use
    quickSoilSeconds: number // seconds taken off a crop's growth on a Quick soil plot
    autoHarvest: number // 1: the plot harvests itself when ready (Auto-harvester)
    interestPct: number // % of held coins added every interest.everyTicks of play (Interest)
    shopPricePct: number // % of the usual shop price (Discount card)
    freeRestockBonus: number // extra free restocks per cycle of filled orders (Free restock)
    restockOrdersCut: number // fewer filled orders per free restock (Fast restock)
    restockBankBonus: number // extra free restocks the bank can hold (Rain check)
    tierLuck: number // shifts free-pick tier weights toward higher tiers (Lucky stars)
}

type ModifierStat = keyof Modifiers

// Game systems an upgrade can need to be on in the run before it is offered.
type GameSystem = "powerUps" | "events"

type Tier = "common" | "uncommon" | "rare" | "epic" | "legendary"
type Pool = "survival" | "timed" | "shop"

type StatDef = { base: number; min: number; max: number } // the total is clamped to [min, max]
type TierDef = { weight: number }

// amounts: five values (common first) for a tiered upgrade, one for a non-tiered one.
type UpgradeEffect = { stat: ModifierStat; amounts: number[] }

type UpgradeDef = {
    id: string
    name: string
    text: string // {0}, {1}, ... are replaced by each effect's size at the card's tier
    kind: "lasting" | "instant" // instant upgrades change something once and are never stored
    instant: "promote" | null // what an instant upgrade does; null exactly for lasting ones
    pools: Pool[]
    tier: Tier | null // null = tiered (exists at every tier)
    maxCopies: number // 0 for instant upgrades
    sellable: boolean
    effects: UpgradeEffect[]
    target: "plot" | "crop" | null
    targetRule: "oncePerTarget" | "stackable" | null // null exactly when target is null
    requires: string[]
    category: string | null
    needs: GameSystem[]
}

type UpgradeConfig = {
    stats: Record<ModifierStat, StatDef>
    tiers: Record<Tier, TierDef>
    upgrades: Record<string, UpgradeDef> // id -> definition
}

type UpgradeTarget = number | string | null // plot index, crop id, or null when untargeted
// fakeOrdersLeft is set only on a fake copy (Fake merchant): it works as the negative of the
// upgrade and is removed after that many more filled orders.
type OwnedUpgrade = { id: string; tier: Tier; target: UpgradeTarget; fakeOrdersLeft?: number }
type OfferCard = { id: string; tier: Tier }

type Action =
    | { type: "plant"; plot: number; cropId: string }
    | { type: "harvest"; plot: number }
    | { type: "deliver"; orderId: number }
    | { type: "buyLife" }
    | { type: "chooseUpgrade"; upgradeId: string; target?: number | string }
    | { type: "usePowerUp"; slot: number; target?: number } // plot index, or order id
    | { type: "scareCrows"; plot: number }
    | { type: "shooRaccoon" }
    | { type: "waterPlot"; plot: number }
    | { type: "digUp"; plot: number }
    | { type: "sellCrop"; cropId: string; amount: number }
    | { type: "makeFertilizer"; cropId: string }
    | { type: "useFertilizer"; plot: number }
    | { type: "rerollOffer" }
    | { type: "useMiracleGrow"; plot: number }
    | { type: "buyItem"; slot: number; target?: number | string } // plot, crop id, or owned index
    | { type: "sellUpgrade"; index: number }
    | { type: "openShop" }
    | { type: "restockShop" }
    | { type: "closeShop" }

// The shop. See specs/shop.md.
type ShopModeConfig = { ordersPerFreeRestock: number }

type ShopConfig = {
    modes: Record<"survival" | "timed", ShopModeConfig>
    stock: { size: number; powerUps: number; life: boolean } // size: slots per stock; upgrades fill what power-ups and the life slot leave
    tierPrice: Record<Tier, number>
    priceRise: { perCopyPct: number; perProgressPct: number; progressOrders: number }
    restock: { price: number; bankCap: number } // paid price, and most free restocks banked
    sellRefundPct: number
    interest: { everyTicks: number; maxCoins: number } // Interest pays every everyTicks of play
}

type ShopItem =
    | { kind: "upgrade"; id: string; tier: Tier; sold: boolean; fakeOrders?: number } // fakeOrders: a Fake merchant card
    | { kind: "powerUp"; id: string; sold: boolean }
    | { kind: "life"; sold: boolean }

type ShopState = {
    open: boolean // the shop page is open, and the clock is stopped
    stock: ShopItem[] | null // upgrade cards, then power-ups, then the life slot; null until first opened
    freeRestocks: number // banked free restocks
    restockProgress: number // filled orders counted toward the next free restock
}

// Effects move crops' and orders' clocks. See specs/effects.md.
type LastingEffect =
    | { kind: "growthRate"; pct: number } // growing crops' clocks run at pct% of normal
    | { kind: "orderRate"; pct: number } // open orders' timers run at pct% of normal
    | { kind: "comboRate"; pct: number } // the Timed combo window runs at pct% of normal
    | { kind: "blockHarvest"; plots: number } // harvest is refused on `only` (Crows land on up to `plots`)
    | { kind: "deliverBonus"; coins: number } // each delivery pays this many more coins (Survival)
    | { kind: "harvestBonus"; crops: number } // each harvest adds this many more crops
    | { kind: "fog" } // growth and order timers are hidden on screen; no rule changes
    | { kind: "autoHarvest" } // ready crops harvest themselves in step
    | { kind: "drought"; waterSeconds: number } // crops stop growing unless watered
    | { kind: "water" } // its plots ignore drought (source "water:<plot>", only: [plot])
    | { kind: "sellRate"; pct: number } // crops sell for pct% of their price (Price crash)
    | { kind: "raccoon"; pct: number } // takes pct% of storage when it ends, unless shooed

type InstantEffect =
    | { kind: "cutGrowth"; ticks: number } // every growing crop gets this many ticks closer
    | { kind: "finishGrowth" } // one growing crop becomes ready now (targets a plot)
    | { kind: "grantCoins"; amount: number }
    | { kind: "stealCrop" } // one plot's crop is lost (targets a plot)
    | { kind: "finishAll" } // every growing crop becomes ready now
    | { kind: "clearField" } // every plot becomes empty
    | { kind: "fillOrder" } // one open order is filled without crops (targets an order)
    | { kind: "fillAllOrders" } // every open order is filled without crops, for no score
    | { kind: "goodEvent" } // a random good event is announced now
    | { kind: "harvestAll" } // every ready crop is harvested for the player
    | { kind: "seedPlots"; plots: number } // random seeds land on up to this many empty plots
    | { kind: "addOrder"; timePct: number } // an extra order with timePct% of the usual time
    | { kind: "rotStorage"; pct: number } // this % of each stored crop is lost, rounded down
    | { kind: "tipOrder"; coins: number } // one random open order pays this many more coins
    | { kind: "grantRestock" } // one free shop restock, up to the bank cap
    | { kind: "giantOrder"; coinsPct: number; timePct: number } // open orders merge into one
    | { kind: "luckyClover"; plots: number } // up to this many crop plots harvest double next
    | { kind: "scarecrow"; seconds: number } // scaredOff events stay away this long
    | { kind: "mixOrder" } // one open order switches to a different crop (Mix-up)
    | { kind: "fakeStock"; orders: number } // one shop card becomes a fake lasting this many orders

type Effect = LastingEffect | InstantEffect

type ActiveEffect = {
    source: string // power-up id or event id
    effect: LastingEffect
    startedAt: number // tick it started on
    endsAt: number // startedAt + length
    exclude: number[] // plots it leaves out, ascending
    only: number[] | null // the plots it works on, ascending; null for every plot
}

// Power-ups. See specs/powerups.md.
type PowerUpDef = {
    id: string
    name: string
    text: string // {seconds} is replaced by the length after powerUpDurationPct
    modes: GameMode[]
    weight: number
    shopPrice: number // base price in the shop
    durationTicks: number | null // lasting effects only
    effect: Effect
    target: "plot" | "order" | null
    needs: GameSystem[] // systems the run must have on for it to drop or be used
}

type PowerUpConfig = { powerUps: Record<string, PowerUpDef> } // id -> definition

// Events. See specs/events.md.
type EventKind = "good" | "bad"

type EventDef = {
    id: string
    name: string
    kind: EventKind
    modes: GameMode[]
    weight: number
    warnTicks: number
    durationTicks: number | null // lasting effects only
    effect: Effect
    target: "plot" | null
    durationStat: ModifierStat | null // a ...Pct stat scaling the length
    amountStat: ModifierStat | null // a ...Pct stat scaling the effect's amount
    blockStat: ModifierStat | null // a ...Chance stat: % chance the event does nothing
    banStat: ModifierStat | null // a ...Ban stat: above 0, the event is never announced
    news: { leadTicks: number; headline: string } | null // announced this much earlier
    scaredOff: boolean // a running Scarecrow keeps it away (bad events only)
}

type EventConfig = {
    firstEventTicks: number
    timedGapTicks: number
    // Bad events grow likelier as orders are filled: the good-event chance drops by pctStep
    // every everyOrders filled orders, by at most maxPct.
    badRamp: { everyOrders: number; pctStep: number; maxPct: number }
    events: Record<string, EventDef> // id -> definition
}

// The announced or running event. Every number is fixed at announcement.
type RunEvent = {
    id: string
    announcedAt: number
    warnAt: number // the tick the news ends and the warning starts
    startsAt: number // the tick it fires on
    endsAt: number // startsAt + length; equals startsAt for instant events
    plot: number | null // the target, for plot events
    amount: number | null // effect amount after amountStat
}

type LogEntry = { tick: number; action: Action }

type GameConfig = {
    mode: GameMode
    allowPowerUps: boolean
    allowEvents: boolean
    standard?: boolean // Standard run: power-ups off and crop levels ignored; default false
    cropLevels?: Record<string, number> // cropId -> level (1 … maxLevel); missing means 1
    // Power-up ids pre-loaded on the pre-run sheet, held from tick 0 (see startPowerUps in
    // main.ts); dropped in a Standard run or with power-ups off. Default none.
    startPowerUps?: string[]
}

export type {
    GameMode,
    GameState,
    GameStatus,
    GameConfig,
    Order,
    OrderRules,
    Plot,
    RNGState,
    RNGSeed,
    Crop,
    CropTable,
    Inventory,
    Action,
    LogEntry,
    Modifiers,
    ModifierStat,
    RNGStreams,
    Tier,
    Pool,
    StatDef,
    TierDef,
    UpgradeEffect,
    UpgradeDef,
    UpgradeConfig,
    UpgradeTarget,
    OwnedUpgrade,
    OfferCard,
    GameSystem,
    LastingEffect,
    InstantEffect,
    Effect,
    ActiveEffect,
    PowerUpDef,
    PowerUpConfig,
    EventKind,
    EventDef,
    EventConfig,
    RunEvent,
    ShopModeConfig,
    ShopConfig,
    ShopItem,
    ShopState
}
