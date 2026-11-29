// Hard-coded stand-ins for what the game doesn't track yet: the player's name and avatar, the
// meta currency, lifetime stats, run history, the almanac and the store's stock. The Hub top
// bar, the Store page and the Profile page draw from here until accounts and a server exist.
// Kept Phaser-free (lint-enforced like format.ts) so it can be unit tested. See specs/ui.md.
import type { GameMode } from "../sim/types"

type PlayerInfo = {
    name: string
    avatar: string // texture key, ui-avatar-1 … 6
    seeds: number // meta currency (the golden seed token)
    runsPlayed: number
    almanacFound: number
    almanacTotal: number
}

const PLAYER: PlayerInfo = {
    name: "Sprout",
    avatar: "ui-avatar-1",
    seeds: 1250,
    runsPlayed: 128,
    almanacFound: 41,
    almanacTotal: 90
}

// Lifetime stats per mode, shown on the Profile page beside the saved best score.
type ModeStats = {
    runsPlayed: number
    ordersFilled: number
    ordersFailed: number
    // Survival: the longest run; Timed: the best combo.
    longest: { label: string; value: string }
    favoriteCrop: string // crop id
    favoriteUpgrade: string // upgrade id
}

const MODE_STATS: Partial<Record<GameMode, ModeStats>> = {
    survival: {
        runsPlayed: 84,
        ordersFilled: 1312,
        ordersFailed: 97,
        longest: { label: "Longest run", value: "6:32" },
        favoriteCrop: "carrot",
        favoriteUpgrade: "fastGrowth"
    },
    timed: {
        runsPlayed: 44,
        ordersFilled: 803,
        ordersFailed: 41,
        longest: { label: "Best combo", value: "x14" },
        favoriteCrop: "garlic",
        favoriteUpgrade: "comboKeeper"
    }
}

type RunRecord = { mode: GameMode; score: number; detail: string; when: string }

const RUN_HISTORY: RunRecord[] = [
    { mode: "survival", score: 4250, detail: "Level 6 · 4:12", when: "Today" },
    { mode: "timed", score: 9800, detail: "Best combo x14", when: "Today" },
    { mode: "survival", score: 3120, detail: "Level 5 · 3:40", when: "Yesterday" },
    { mode: "timed", score: 7410, detail: "Best combo x9", when: "Yesterday" },
    { mode: "survival", score: 12400, detail: "Level 11 · 6:32", when: "2 days ago" },
    { mode: "timed", score: 6050, detail: "Best combo x7", when: "3 days ago" },
    { mode: "survival", score: 2210, detail: "Level 4 · 2:58", when: "4 days ago" },
    { mode: "survival", score: 5530, detail: "Level 7 · 4:47", when: "Last week" }
]

// The almanac: each group lists the entries seen so far, out of how many exist.
type AlmanacGroup = { title: string; seen: string[]; unseen: string[] } // texture keys

const ALMANAC: AlmanacGroup[] = [
    {
        title: "Crops",
        seen: ["crop-carrot-icon", "portrait-garlic", "crop-pumpkin-icon"],
        unseen: ["crop-wheat-icon"]
    },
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

type StoreItem = {
    name: string
    art: string // texture key of the preview
    price: string // as shown on the price pill
    currency: "seeds" | "money" // seeds show the seed token; money shows no icon
    owned?: boolean
}

const STORE_STOCK: Record<StoreSection, StoreItem[]> = {
    Featured: [
        {
            name: "Golden wheat skin",
            art: "skin-wheat-golden-stage4",
            price: "800",
            currency: "seeds"
        },
        {
            name: "Ruby carrot skin",
            art: "skin-carrot-ruby-stage4",
            price: "1,200",
            currency: "seeds"
        },
        { name: "Harvest bundle", art: "store-bundle", price: "2,000", currency: "seeds" },
        { name: "Welcome back pack", art: "store-pack-return", price: "$1.99", currency: "money" }
    ],
    Skins: [
        {
            name: "Golden wheat skin",
            art: "skin-wheat-golden-stage4",
            price: "800",
            currency: "seeds"
        },
        {
            name: "Ruby carrot skin",
            art: "skin-carrot-ruby-stage4",
            price: "1,200",
            currency: "seeds"
        },
        {
            name: "Moon pumpkin skin",
            art: "skin-pumpkin-moon-stage4",
            price: "1,500",
            currency: "seeds"
        },
        { name: "Harvest bundle", art: "store-bundle", price: "2,000", currency: "seeds" }
    ],
    Crops: [
        { name: "Wheat", art: "crop-wheat-stage4", price: "500", currency: "seeds" },
        { name: "Garlic", art: "portrait-garlic", price: "", currency: "seeds", owned: true },
        { name: "Carrot", art: "crop-carrot-stage4", price: "", currency: "seeds", owned: true },
        { name: "Pumpkin", art: "crop-pumpkin-stage4", price: "", currency: "seeds", owned: true }
    ],
    "Power-ups": [
        { name: "Order freeze x3", art: "powerup-order-freeze", price: "300", currency: "seeds" },
        { name: "Growth boost x3", art: "powerup-growth-boost", price: "300", currency: "seeds" },
        { name: "Ready all", art: "powerup-ready-all", price: "450", currency: "seeds" },
        { name: "Coin bag x5", art: "powerup-coin-bag", price: "250", currency: "seeds" }
    ],
    Coins: [
        { name: "Pouch of gems", art: "store-pack-gems-s", price: "$0.99", currency: "money" },
        { name: "Sack of gems", art: "store-pack-gems-m", price: "$4.99", currency: "money" },
        { name: "Chest of gems", art: "store-pack-gems-l", price: "$9.99", currency: "money" },
        { name: "Welcome back pack", art: "store-pack-return", price: "$1.99", currency: "money" }
    ]
}

// Shown when a store item is tapped, since nothing can be bought yet.
const STORE_SOON_TEXT = "Purchases coming soon"

const PROFILE_SECTIONS = ["Stats", "Run history", "Almanac"] as const

// Shown under the Profile page's tabs.
const LEADERBOARD_NOTE = "Leaderboard rank comes once the server exists"

// Whole numbers with thousands separators: 1250 -> "1,250".
function formatCount(n: number): string {
    return Math.round(n).toLocaleString("en-US")
}

// The Profile header's two lines under the name.
function profileSummary(player: PlayerInfo): string[] {
    return [
        `${formatCount(player.runsPlayed)} runs played`,
        `Almanac: ${player.almanacFound} / ${player.almanacTotal} discovered`
    ]
}

export {
    PLAYER,
    MODE_STATS,
    RUN_HISTORY,
    ALMANAC,
    STORE_SECTIONS,
    STORE_STOCK,
    STORE_SOON_TEXT,
    PROFILE_SECTIONS,
    LEADERBOARD_NOTE,
    formatCount,
    profileSummary
}
export type { PlayerInfo, ModeStats, RunRecord, AlmanacGroup, StoreSection, StoreItem }
