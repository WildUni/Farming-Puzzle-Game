// Hard-coded stand-ins for what the game doesn't track yet: the player's name and avatar,
// the almanac and the store's stock. The Hub top
// bar, the Store page and the Profile page draw from here until accounts and a server exist.
// Kept Phaser-free (lint-enforced like format.ts) so it can be unit tested. See specs/ui.md.

type PlayerInfo = {
    name: string
    avatar: string // texture key, ui-avatar-1 … 6
    almanacFound: number
    almanacTotal: number
}

const PLAYER: PlayerInfo = {
    name: "Sprout",
    avatar: "ui-avatar-1",
    almanacFound: 41,
    almanacTotal: 90
}

// The almanac (UI plan: Power-ups, Events and Upgrades): each group lists the entries seen so
// far, out of how many exist.
type AlmanacGroup = { title: string; seen: string[]; unseen: string[] } // texture keys

const ALMANAC: AlmanacGroup[] = [
    {
        title: "Power-ups",
        seen: [
            "powerup-ready-one",
            "powerup-growth-boost",
            "powerup-order-freeze",
            "powerup-coin-bag",
            "powerup-finish-one"
        ],
        unseen: ["powerup-gold-rush", "powerup-giant-order"]
    },
    {
        title: "Events",
        seen: [
            "event-rain-shower",
            "event-frost",
            "event-crows",
            "event-moles",
            "event-sunny-spell"
        ],
        unseen: ["event-fog", "event-raccoon"]
    },
    {
        title: "Upgrades",
        seen: [
            "upgrade-fast-growth",
            "upgrade-combo-keeper",
            "upgrade-bigger-barn",
            "upgrade-sneak-peek",
            "upgrade-guard-dog"
        ],
        unseen: ["upgrade-greenhouse", "upgrade-miracle-grow"]
    }
]

type StoreSection = "Featured" | "Skins" | "Crops" | "Power-ups" | "Coins"

const STORE_SECTIONS: StoreSection[] = ["Featured", "Skins", "Crops", "Power-ups", "Coins"]

// Paid coins held (the gem on the Store page). Bought with real money once purchases exist;
// until then a stand-in balance.
const PAID_COINS = 240

// What an item is paid with, after the design doc's Monetization section: skins, bundles and
// power-ups in paid coins, crop unlocks in meta currency, currency packs in real money.
type StoreCurrency = "meta" | "paid" | "money"

type StoreItem = {
    name: string
    art: string // texture key of the preview
    price: string // as shown on the price pill
    currency: StoreCurrency
    owned?: boolean
}

const GOLDEN_WHEAT: StoreItem = {
    name: "Golden wheat skin",
    art: "skin-wheat-golden-stage4",
    price: "80",
    currency: "paid"
}
const RUBY_CARROT: StoreItem = {
    name: "Ruby carrot skin",
    art: "skin-carrot-ruby-stage4",
    price: "120",
    currency: "paid"
}
const HARVEST_BUNDLE: StoreItem = {
    name: "Harvest bundle",
    art: "store-bundle",
    price: "200",
    currency: "paid"
}
const RETURN_PACK: StoreItem = {
    name: "Return pack",
    art: "store-pack-return",
    price: "$1.99",
    currency: "money"
}

const STORE_STOCK: Record<StoreSection, StoreItem[]> = {
    Featured: [GOLDEN_WHEAT, RUBY_CARROT, HARVEST_BUNDLE, RETURN_PACK],
    Skins: [
        GOLDEN_WHEAT,
        RUBY_CARROT,
        {
            name: "Moon pumpkin skin",
            art: "skin-pumpkin-moon-stage4",
            price: "150",
            currency: "paid"
        },
        HARVEST_BUNDLE
    ],
    Crops: [
        { name: "Garlic", art: "crop-garlic-stage4", price: "", currency: "meta", owned: true },
        { name: "Carrot", art: "crop-carrot-stage4", price: "", currency: "meta", owned: true },
        { name: "Pumpkin", art: "crop-pumpkin-stage4", price: "", currency: "meta", owned: true },
        { name: "Wheat", art: "crop-wheat-stage4", price: "", currency: "meta", owned: true }
    ],
    "Power-ups": [
        { name: "Order freeze x3", art: "powerup-order-freeze", price: "30", currency: "paid" },
        { name: "Growth boost x3", art: "powerup-growth-boost", price: "30", currency: "paid" },
        { name: "Ready all", art: "powerup-ready-all", price: "45", currency: "paid" },
        { name: "Coin bag x5", art: "powerup-coin-bag", price: "25", currency: "paid" },
        { name: "Ready one x3", art: "powerup-ready-one", price: "20", currency: "paid" },
        { name: "Finish all", art: "powerup-finish-all", price: "60", currency: "paid" }
    ],
    Coins: [
        { name: "Small coin pack", art: "store-pack-gems-s", price: "$0.99", currency: "money" },
        { name: "Medium coin pack", art: "store-pack-gems-m", price: "$4.99", currency: "money" },
        { name: "Large coin pack", art: "store-pack-gems-l", price: "$9.99", currency: "money" },
        RETURN_PACK
    ]
}

// Inventory, Crops tab: one line on each crop's tradeoff, for unlocked and locked crops alike.
const CROP_TRADEOFFS: Record<string, string> = {
    garlic: "Quick to grow, but worth little",
    carrot: "A steady all-rounder",
    pumpkin: "Slow, but fills big orders",
    wheat: "Grows in bunches for bulk orders"
}

// Crops the player hasn't unlocked yet, shown as silhouettes. None for now: every crop with art
// (garlic, carrot, pumpkin, wheat) is in crops.json. `points` is the unlock price (unlock
// points, TBD).
type LockedCrop = { id: string; name: string; art: string; points: number }

const LOCKED_CROPS: LockedCrop[] = []

// Inventory, Skins tab: the skins for each crop, one row per crop. Every crop has its default
// skin, owned and equipped; the art pack's three skins aren't owned yet, so they show where
// to get them (a store price in paid coins, or mystery boxes). `art` is the texture prefix:
// `${art}-stage2` … `stage4` are its growth stages; null for a default skin, which uses the
// crop's own art.
type SkinInfo = {
    name: string
    art: string | null
    owned: boolean
    equipped: boolean
    source: string // where to get it, shown while not owned
}

const SKINS: Record<string, SkinInfo[]> = {
    carrot: [
        { name: "Default", art: null, owned: true, equipped: true, source: "" },
        {
            name: "Ruby",
            art: "skin-carrot-ruby",
            owned: false,
            equipped: false,
            source: "Store · 120"
        }
    ],
    garlic: [{ name: "Default", art: null, owned: true, equipped: true, source: "" }],
    pumpkin: [
        { name: "Default", art: null, owned: true, equipped: true, source: "" },
        {
            name: "Moon",
            art: "skin-pumpkin-moon",
            owned: false,
            equipped: false,
            source: "From mystery boxes"
        }
    ],
    wheat: [
        { name: "Default", art: null, owned: true, equipped: true, source: "" },
        {
            name: "Golden",
            art: "skin-wheat-golden",
            owned: false,
            equipped: false,
            source: "Store · 80"
        }
    ]
}

// Power-ups owned between runs, by id: what the Inventory shows and what the pre-run sheet can
// pre-load. A stand-in until the store sells them and saves track them (pre-loading one
// doesn't use it up yet).
const OWNED_POWER_UPS: Record<string, number> = {
    readyOne: 3,
    growthBoost: 2,
    orderFreeze: 1,
    coinBag: 2,
    finishOne: 1
}

// Shown when a store item is tapped, since nothing can be bought yet.
const STORE_SOON_TEXT = "Purchases coming soon"

const PROFILE_SECTIONS = ["Stats", "Run history", "Almanac"] as const

// Shown under the Profile page's tabs.
const LEADERBOARD_NOTE = "Tap the trophy on the hub to see the leaderboards"

// Whole numbers with thousands separators: 1250 -> "1,250".
function formatCount(n: number): string {
    return Math.round(n).toLocaleString("en-US")
}

// The Profile header's two lines under the name. `runs` is null while it isn't known.
function profileSummary(player: PlayerInfo, runs: number | null): string[] {
    return [
        runs === null ? "Runs played: -" : `Runs played: ${formatCount(runs)}`,
        `Almanac: ${player.almanacFound} / ${player.almanacTotal} discovered`
    ]
}

export {
    CROP_TRADEOFFS,
    LOCKED_CROPS,
    SKINS,
    OWNED_POWER_UPS,
    PLAYER,
    PAID_COINS,
    ALMANAC,
    STORE_SECTIONS,
    STORE_STOCK,
    STORE_SOON_TEXT,
    PROFILE_SECTIONS,
    LEADERBOARD_NOTE,
    formatCount,
    profileSummary
}
export type {
    LockedCrop,
    SkinInfo,
    PlayerInfo,
    AlmanacGroup,
    StoreSection,
    StoreCurrency,
    StoreItem
}
