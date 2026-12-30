import { describe, it, expect } from "vitest"
import { ALMANAC } from "../app/almanac"
import { CROP_LEVELS, levelBonus, levelUpCost, xpToNext } from "../sim/crop_levels"
import {
    hubBestText,
    runKindNote,
    powerUpSlotsNote,
    CROPS_TO_BRING,
    CROPS_FULL_TEXT,
    cropsNeeded,
    defaultCropPicks,
    toggleCropPick,
    cropPickText,
    powerUpsLeft,
    powerUpOwnedText,
    skinRow,
    GROWTH_RING_FRAMES,
    growthRingFrame,
    STANDARD_RULES_TEXT,
    cropLevelText,
    cropXpText,
    levelBonusText,
    levelUpText,
    xpGainText,
    runOutcomeText,
    TICKER_IDLE_TEXT,
    RESET_SAVE_TEXT,
    RESET_CONFIRM_TEXT,
    modeRulesText,
    sellAllText,
    compostText,
    HOW_TO_PANELS,
    howToPageText,
    HISTORY_FILTERS,
    filterRuns,
    runDetailText,
    runWhenText,
    noRunsText,
    TUTORIAL_STEPS,
    tutorialButtons,
    formatClock,
    powerUpButtonText,
    almanacPage,
    eventDescription,
    activeEffectText,
    shownEffects,
    runningLines,
    farmNews,
    newsEntryText,
    stackUpgrades,
    WIDE_INVENTORY_SECTIONS,
    feedbackResultText,
    ordersFrozen,
    eventBannerText,
    rushBannerText,
    eventIsGood,
    plotOverlays,
    newsText,
    scarecrowText,
    raccoonText,
    timerText,
    nextOrderText,
    nextArrivalText,
    isFogged,
    statRows,
    orderTitle,
    orderCropRows,
    orderFooterText,
    cropName,
    cropStatsText,
    INVENTORY_SECTIONS,
    cropRunStats,
    equipSkinText,
    orderTimeFraction,
    isOrderUrgent,
    parseSeed,
    debugText,
    heartsText,
    upgradeCardText,
    upgradeStatLines,
    STAT_LABELS,
    upgradeDescription,
    targetTitle,
    targetText,
    tierName,
    gameOverText,
    comboText,
    gameOverTitle,
    modeName,
    modeButtonText,
    modeDescription,
    LOCKED_HUB_ROWS,
    HUB_TABS,
    modeBestText,
    bestScoreText,
    soundButtonText,
    PLAYABLE_MODES,
    MAX_SEED,
    storageText,
    storageFill,
    isStorageFull,
    sellButtonText,
    miracleGrowText,
    fertilizeText,
    rerollText,
    shopItemText,
    shopPriceText,
    sellRefundText,
    ownedUpgradeText,
    restockText,
    promotionTargetText,
    freeRestockText,
    shopButtonText,
    emailProblem,
    passwordProblem
} from "./format"
import { sellValue, storageUsed, rerollPrice } from "../sim/economy"
import { ECONOMY } from "../sim/economy_config"
import { createGame } from "../sim/main"
import { buildCropTable } from "../sim/plot"
import { levelFor, DIFFICULTY } from "../sim/difficulty"
import { ORDER_TICKS, TICKS_PER_SECOND } from "../sim/game_constants"
import { MODES, comboPct } from "../sim/modes"
import { SCORING, comboPctFor } from "../sim/scoring"
import { UPGRADES, effectAmount, modifiersFor } from "../sim/upgrades"
import { POWER_UPS } from "../sim/powerups"
import { SHOP, sellRefund } from "../sim/shop"
import { EVENTS } from "../sim/events"
import type { ActiveEffect, GameState, Order, OwnedUpgrade, RunEvent, Tier } from "../sim/types"

const crops = buildCropTable([
    { id: "garlic", growTicks: 80, yield: 2, value: 2, fertilizerCost: 4 },
    { id: "carrot", growTicks: 150, yield: 2, value: 8, fertilizerCost: 2 }
])

function game(mode: GameState["mode"]): GameState {
    return createGame(1, { mode, allowPowerUps: false, allowEvents: false })
}

describe("formatClock", () => {
    it("shows minutes and padded seconds", () => {
        expect(formatClock(0)).toBe("0:00")
        expect(formatClock(50)).toBe("0:05")
        expect(formatClock(3000)).toBe("5:00")
    })

    it("rounds partial seconds up and never goes negative", () => {
        expect(formatClock(1)).toBe("0:01")
        expect(formatClock(-10)).toBe("0:00")
    })
})

describe("timerText", () => {
    it("counts down in timed mode", () => {
        expect(timerText(game("timed"))).toBe(formatClock(MODES.timed.runTicks))
        expect(timerText({ ...game("timed"), tick: MODES.timed.runTicks })).toBe("0:00")
    })

    it("counts up in survival mode", () => {
        expect(timerText({ ...game("survival"), tick: 610 })).toBe("1:01")
    })
})

describe("order ticket text", () => {
    it("orderCropRows and orderFooterText split it up for the order ticket", () => {
        const order: Order = {
            id: 3,
            required: { garlic: 4, carrot: 1 },
            value: 8,
            expiresAt: 600,
            timeLimit: 600,
            small: false,
            rush: false,
            tip: 0,
            mixed: false,
            giant: null
        }
        const state = { ...game("timed"), tick: 100, inventory: { garlic: 2 } }
        expect(orderTitle(order)).toBe("Order #3")
        expect(orderCropRows(order, state)).toEqual([
            { cropId: "garlic", amount: "x4", have: "have 2" },
            { cropId: "carrot", amount: "x1", have: "have 0" }
        ])
        expect(orderFooterText(order, state)).toEqual({ value: "8", time: "0:50" })
    })
})

describe("PLAYABLE_MODES, modeName and modeButtonText", () => {
    it("offers Survival then Timed", () => {
        expect(PLAYABLE_MODES).toEqual(["survival", "timed"])
    })

    it("names every mode", () => {
        expect(modeName("survival")).toBe("Survival")
        expect(modeName("timed")).toBe("Timed")
        expect(modeName("puzzle")).toBe("Puzzle")
    })

    it("names the Standard versions; Puzzle has none", () => {
        expect(modeName("survival", true)).toBe("Standard Survival")
        expect(modeName("timed", true)).toBe("Standard Timed")
        expect(modeName("puzzle", true)).toBe("Puzzle")
    })

    it("describes each playable mode on a second line", () => {
        expect(modeButtonText("survival")).toBe("Survival\nLast as long as you can")
        expect(modeButtonText("timed")).toBe(
            `Timed\nBest score in ${formatClock(MODES.timed.runTicks)}`
        )
        expect(modeButtonText("timed")).toBe("Timed\nBest score in 5:00")
    })

    it("modeDescription is the second line of the mode-picker text", () => {
        expect(modeDescription("survival")).toBe("Last as long as you can")
        expect(modeDescription("timed")).toBe("Best score in 5:00")
    })

    it("lists the hub's locked rows and tabs in order", () => {
        expect(LOCKED_HUB_ROWS).toEqual(["Daily Challenge", "Puzzle"])
        expect(HUB_TABS).toEqual(["Hub", "Inventory", "Store", "Profile"])
    })
})

describe("save text", () => {
    it("modeBestText shows the saved best, or that there is none", () => {
        expect(modeBestText(undefined)).toBe("No best yet")
        expect(modeBestText(0)).toBe("Best 0")
        expect(modeBestText(465)).toBe("Best 465")
    })

    it("hubBestText adds the Standard best once there is one", () => {
        expect(hubBestText(undefined, undefined)).toBe("No best yet")
        expect(hubBestText(465, undefined)).toBe("Best 465")
        expect(hubBestText(465, 120)).toBe("Best 465 · Standard 120")
        expect(hubBestText(undefined, 120)).toBe("Best 0 · Standard 120")
    })

    it("bestScoreText says New best, the best to beat, or that a debugged run isn't saved", () => {
        expect(bestScoreText(465, true, false)).toBe("New best!")
        expect(bestScoreText(465, false, false)).toBe("Best 465")
        expect(bestScoreText(465, true, true)).toBe("Not saved (debugged run)")
    })

    it("soundButtonText shows the setting", () => {
        expect(soundButtonText(true)).toBe("Sound: on")
        expect(soundButtonText(false)).toBe("Sound: off")
    })
})

describe("statRows", () => {
    it("shows Timed's countdown, score, combo, order counts and every crop sorted", () => {
        const state = { ...game("timed"), score: 12, ordersCompleted: 2, ordersFailed: 1 }
        expect(statRows({ ...state, inventory: { garlic: 5 } }, crops)).toEqual([
            ["Mode", "Timed"],
            ["Time left", "5:00"],
            ["Score", "12"],
            ["Combo", "x1"],
            ["Coins", "0"],
            ["Filled", "2"],
            ["Failed", "1"],
            ["carrot", "0"],
            ["garlic", "5"]
        ])
    })

    it("shows the combo multiplier and the time left to keep it", () => {
        const s = { ...game("timed"), tick: 100, combo: 3, comboEndsAt: 150 }
        expect(comboText(s)).toBe(`x${comboPct(3) / 100} 0:05`)
        expect(comboText({ ...game("timed"), combo: 0 })).toBe("x1")
        // Head start lifts the multiplier even with no streak.
        const lifted = {
            ...game("timed"),
            upgrades: [{ id: "headStart", tier: "epic" as const, target: null }]
        }
        expect(comboText(lifted)).toBe(`x${comboPctFor(lifted) / 100}`)
        expect(comboPctFor(lifted)).toBeGreaterThan(100)
        const labels = statRows({ ...game("survival"), combo: 3 }, crops).map(([l]) => l)
        expect(labels).not.toContain("Combo")
    })

    it("adds level, lives and coins in Survival", () => {
        const state = {
            ...game("survival"),
            tick: 600,
            score: 30,
            ordersCompleted: DIFFICULTY.ordersPerLevel,
            lives: 2,
            coins: 9
        }
        expect(statRows(state, crops)).toEqual([
            ["Mode", "Survival"],
            ["Time", "1:00"],
            ["Score", "30"],
            ["Level", "2"],
            ["Lives", "♥♥♡"],
            ["Coins", "9"],
            ["Filled", String(DIFFICULTY.ordersPerLevel)],
            ["Failed", "0"],
            ["carrot", "0"],
            ["garlic", "0"]
        ])
    })

    it("leaves Survival-only rows out of Timed, even with lives set", () => {
        const state = { ...game("timed"), lives: 2, coins: 9, ordersCompleted: 40 }
        const rows = statRows(state, crops)
        const labels = rows.map(([label]) => label)
        for (const row of ["Level", "Lives"]) expect(labels).not.toContain(row)
        expect(rows).toContainEqual(["Coins", "9"])
    })
})

describe("heartsText", () => {
    it("shows one heart per life up to 5, then a count", () => {
        expect(heartsText(0)).toBe("none")
        expect(heartsText(1)).toBe("♥")
        expect(heartsText(3)).toBe("♥♥♥")
        expect(heartsText(5)).toBe("♥♥♥♥♥")
        expect(heartsText(7)).toBe("♥ x7")
    })

    it("shows empty hearts up to the cap", () => {
        expect(heartsText(1, 3)).toBe("♥♡♡")
        expect(heartsText(0, 3)).toBe("♡♡♡")
        expect(heartsText(3, 3)).toBe("♥♥♥")
        expect(heartsText(2, 6)).toBe("♥ x2")
    })
})

// The stat line's arrow: no-break spaces either side, so the values never wrap apart.
const ARROW = " → "

describe("upgradeCardText", () => {
    const own = (id: string) => ({ id, tier: "common" as const, target: null })

    it("shows name, the tier's values, what picking it changes and the copy count", () => {
        const def = UPGRADES.upgrades.fastGrowth
        const pct = -effectAmount(def, 0, "rare")
        expect(upgradeCardText(def, "rare", [])).toBe(
            `Fast growth
Crops grow ${pct}% faster
Growth time 100%${ARROW}${100 - pct}%
1 / ${def.maxCopies}`
        )
        const owned = [own("fastGrowth"), own("bigTips")]
        const now = modifiersFor(owned).growthPct
        expect(upgradeCardText(def, "rare", owned)).toBe(
            `Fast growth
Crops grow ${pct}% faster
Growth time ${now}%${ARROW}${now - pct}%
2 / ${def.maxCopies}`
        )
    })

    it("no longer names the tier: the ribbon's colour shows it", () => {
        const text = upgradeCardText(UPGRADES.upgrades.fastGrowth, "rare", [])
        expect(text).not.toContain("Rare")
    })

    it("fills every effect of a two-effect upgrade", () => {
        const def = UPGRADES.upgrades.favoriteCrop
        const grow = -effectAmount(def, 0, "legendary")
        const bonus = effectAmount(def, 1, "legendary")
        expect(upgradeDescription(def, "legendary")).toBe(
            `One crop grows ${grow}% faster and yields +${bonus}`
        )
    })

    it("shows a non-tiered upgrade at its own tier", () => {
        const def = UPGRADES.upgrades.extraPlot
        const added = effectAmount(def, 0, "rare")
        expect(upgradeCardText(def, "rare", [])).toBe(
            `Extra plot
A row of 3 more plots to plant on
Extra plots 0${ARROW}${added}
1 / ${def.maxCopies}`
        )
    })
})

describe("upgradeStatLines", () => {
    const own = (id: string, tier: Tier = "common") => ({ id, tier, target: null })

    it("gives one before → after line per stat the upgrade moves", () => {
        const def = UPGRADES.upgrades.favoriteCrop
        const grow = effectAmount(def, 0, "epic")
        const bonus = effectAmount(def, 1, "epic")
        expect(upgradeStatLines(def, "epic", [])).toEqual([
            `Growth time 100%${ARROW}${100 + grow}%`,
            `Extra crops a harvest 0${ARROW}${bonus}`
        ])
    })

    it("shows the run's totals, so a stat already at its cap gives no line", () => {
        const def = UPGRADES.upgrades.fastGrowth
        const min = UPGRADES.stats.growthPct.min
        const many = Array.from({ length: 20 }, () => own("fastGrowth", "legendary"))
        expect(modifiersFor(many).growthPct).toBe(min)
        expect(upgradeStatLines(def, "legendary", many)).toEqual([])
    })

    it("shows on/off upgrades as Off → On, and Promotion has no line", () => {
        expect(upgradeStatLines(UPGRADES.upgrades.sneakPeek, "rare", [])).toEqual([
            `See the next order Off${ARROW}On`
        ])
        expect(upgradeStatLines(UPGRADES.upgrades.promotion, "epic", [])).toEqual([])
    })

    it("has a label for every stat", () => {
        for (const stat of Object.keys(UPGRADES.stats)) {
            expect(STAT_LABELS[stat as keyof typeof STAT_LABELS]).toBeDefined()
        }
    })
})

describe("upgrade target text", () => {
    it("names the step and each target", () => {
        expect(targetTitle(UPGRADES.upgrades.favoriteCrop)).toBe("Choose a crop")
        expect(targetText("carrot")).toBe("carrot")
        expect(targetText(0)).toBe("Plot 1")
    })

    it("capitalises tier names", () => {
        expect(tierName("legendary")).toBe("Legendary")
    })
})

describe("gameOverTitle", () => {
    it("says Game over in Survival and Time's up in Timed", () => {
        expect(gameOverTitle(game("survival"))).toBe("Game over")
        expect(gameOverTitle(game("timed"))).toBe("Time's up")
    })
})

describe("gameOverText", () => {
    it("shows the score breakdown, order counts and best combo in Timed", () => {
        const state = {
            ...game("timed"),
            tick: MODES.timed.runTicks,
            score: 340,
            ordersCompleted: 12,
            ordersFailed: 3,
            bestCombo: 7
        }
        const combo = 7 * SCORING.timed.bestComboPoints
        const failed = 3 * SCORING.timed.failedOrderPoints
        expect(gameOverText(state)).toBe(
            [
                "Order points 340",
                `Best combo bonus +${combo}`,
                `Failed orders -${failed}`,
                `Final score ${340 + combo - failed}`,
                "Orders filled 12",
                "Orders failed 3",
                "Best combo 7"
            ].join("\n")
        )
    })

    it("shows the score breakdown, time survived and level reached in Survival", () => {
        const state = {
            ...game("survival"),
            tick: 3050,
            score: 120,
            ordersCompleted: 7,
            ordersFailed: 3,
            coins: 13
        }
        const coins = Math.floor(13 / SCORING.survival.coinsPerPoint)
        expect(gameOverText(state)).toBe(
            [
                "Order points 120",
                `Coins left +${coins}`,
                `Final score ${120 + coins}`,
                "Orders filled 7",
                "Orders failed 3",
                "Time survived 5:05",
                `Level reached ${levelFor(7) + 1}`
            ].join("\n")
        )
    })

    it("leaves out end-of-run lines that add nothing", () => {
        const state = { ...game("timed"), score: 50, ordersCompleted: 2 }
        expect(gameOverText(state).split("\n").slice(0, 2)).toEqual([
            "Order points 50",
            "Final score 50"
        ])
    })
})

describe("Inventory text", () => {
    it("cropName capitalises the crop id", () => {
        expect(cropName(crops.carrot)).toBe("Carrot")
        expect(cropName(crops.garlic)).toBe("Garlic")
    })

    it("cropStatsText lists grow time, yield, order value and fertilizer rate", () => {
        expect(cropStatsText(crops.carrot)).toEqual([
            "Grows in 0:15",
            "Yield 2",
            "Value 8 each",
            `Fertilizer: ${crops.carrot.fertilizerCost} → 1`
        ])
    })

    it("has two tabs: Crops and Power-ups", () => {
        expect(INVENTORY_SECTIONS).toEqual(["Crops", "Power-ups"])
    })

    it("cropRunStats shows base values for Standard and the level bonus for Classic", () => {
        const carrot = crops.carrot
        const base = cropRunStats(carrot, 1)
        for (const stat of base) expect(stat.classic).toBe(stat.standard)
        const level = CROP_LEVELS.maxLevel
        const { growthPct, extraCrops } = levelBonus(level)
        const top = cropRunStats(carrot, level)
        expect(top.map((s) => s.label)).toEqual(["Grows in", "Yield", "Value each", "Fertilizer"])
        expect(top[0].standard).toBe(formatClock(carrot.growTicks))
        expect(top[0].classic).toBe(
            formatClock(Math.max(1, Math.round((carrot.growTicks * growthPct) / 100)))
        )
        expect(top[1]).toEqual({
            label: "Yield",
            classic: String(carrot.yield + extraCrops),
            standard: String(carrot.yield)
        })
        expect(top[2].classic).toBe(top[2].standard)
    })

    it("equipSkinText asks before equipping", () => {
        expect(equipSkinText("Ruby", crops.carrot)).toBe("Equip Ruby carrot?")
    })
})

describe("orderTimeFraction and isOrderUrgent", () => {
    const order: Order = {
        id: 0,
        required: { garlic: 2 },
        value: 4,
        expiresAt: ORDER_TICKS,
        timeLimit: ORDER_TICKS,
        small: false,
        rush: false,
        tip: 0,
        mixed: false,
        giant: null
    }

    it("runs from 1 when the order opens to 0 on its last tick", () => {
        expect(orderTimeFraction(order, 0)).toBe(1)
        expect(orderTimeFraction(order, ORDER_TICKS / 2)).toBe(0.5)
        expect(orderTimeFraction(order, ORDER_TICKS)).toBe(0)
    })

    it("measures against the order's own time limit", () => {
        const long: Order = { ...order, expiresAt: 100 + 900, timeLimit: 900, small: false }
        expect(orderTimeFraction(long, 100)).toBe(1)
        expect(orderTimeFraction(long, 550)).toBe(0.5)
        const short: Order = { ...order, expiresAt: 200, timeLimit: 200, small: false }
        expect(orderTimeFraction(short, 0)).toBe(1)
        expect(isOrderUrgent(short, 150)).toBe(true)
    })

    it("is urgent only in the last quarter", () => {
        expect(isOrderUrgent(order, ORDER_TICKS * 0.75 - 1)).toBe(false)
        expect(isOrderUrgent(order, ORDER_TICKS * 0.75)).toBe(true)
        expect(isOrderUrgent(order, ORDER_TICKS)).toBe(true)
    })
})

describe("parseSeed", () => {
    it("treats blank as random", () => {
        expect(parseSeed("")).toBeUndefined()
        expect(parseSeed("   ")).toBeUndefined()
    })

    it("accepts whole numbers from 0 to MAX_SEED", () => {
        expect(parseSeed("0")).toBe(0)
        expect(parseSeed(" 42 ")).toBe(42)
        expect(parseSeed(String(MAX_SEED))).toBe(MAX_SEED)
    })

    it("rejects anything else", () => {
        for (const bad of ["-1", "1.5", "abc", "1e3", String(MAX_SEED + 1)]) {
            expect(parseSeed(bad)).toBeNull()
        }
    })
})

describe("debugText", () => {
    it("shows tick, seed and mode, and marks a paused game", () => {
        expect(debugText(game("timed"), 7, false)).toContain("tick 0  seed 7  timed\n")
        expect(debugText(game("survival"), 7, false)).toContain("tick 0  seed 7  survival\n")
        expect(debugText(game("timed"), 7, true)).toContain("PAUSED")
    })

    it("marks a run changed by the debug menu", () => {
        expect(debugText(game("timed"), 7, false)).not.toContain("DEBUGGED")
        expect(debugText(game("timed"), 7, false, true)).toContain(
            "tick 0  seed 7  timed  DEBUGGED\n"
        )
    })
})

describe("power-up text", () => {
    const freeze = POWER_UPS.powerUps.orderFreeze
    const effect = (endsAt: number): ActiveEffect => ({
        source: "orderFreeze",
        effect: { kind: "orderRate", pct: 0 },
        startedAt: 0,
        endsAt,
        exclude: [],
        only: null
    })

    it("powerUpButtonText gives the name and fills {seconds} from durationFor", () => {
        expect(powerUpButtonText(freeze, [])).toBe("Order freeze\nOrder timers stop for 10 s")
        const longer = [{ id: "longLasting", tier: "legendary" as const, target: null }]
        expect(powerUpButtonText(freeze, longer)).toBe("Order freeze\nOrder timers stop for 15 s")
        expect(powerUpButtonText(POWER_UPS.powerUps.coinBag, [])).toBe("Coin bag\n+10 coins")
    })

    it("activeEffectText rounds seconds up", () => {
        expect(activeEffectText(effect(101), 100)).toBe("Order freeze 1s")
        expect(activeEffectText(effect(200), 100)).toBe("Order freeze 10s")
        expect(activeEffectText(effect(171), 100)).toBe("Order freeze 8s")
    })

    it("shownEffects and ordersFrozen skip an effect on its endsAt tick", () => {
        const s = { ...game("survival"), tick: 50, activeEffects: [effect(50), effect(60)] }
        expect(shownEffects(s)).toEqual([effect(60)])
        expect(ordersFrozen(s)).toBe(true)
        expect(ordersFrozen({ ...s, activeEffects: [effect(50)] })).toBe(false)
    })

    it("shownEffects lists only power-up effects", () => {
        const frost: ActiveEffect = {
            source: "frost",
            effect: { kind: "growthRate", pct: 0 },
            startedAt: 0,
            endsAt: 60,
            exclude: [],
            only: null
        }
        const s = { ...game("survival"), tick: 10, activeEffects: [frost, effect(60)] }
        expect(shownEffects(s)).toEqual([effect(60)])
    })
})

describe("feedbackResultText", () => {
    it("says something different for each result", () => {
        const texts = (["ok", "empty", "limited", "offline"] as const).map(feedbackResultText)
        expect(new Set(texts).size).toBe(4)
        expect(texts[3]).toContain("still here")
    })
})

describe("landscape text", () => {
    it("the Store is the last tab of the Inventory's column", () => {
        expect(WIDE_INVENTORY_SECTIONS).toEqual(["Crops", "Power-ups", "Store"])
    })
})

describe("event text", () => {
    const run = (overrides: Partial<RunEvent>): RunEvent => ({
        id: "frost",
        announcedAt: 0,
        warnAt: 0,
        startsAt: 50,
        endsAt: 130,
        plot: null,
        amount: null,
        ...overrides
    })
    const at = (tick: number, event: RunEvent | null) => ({ ...game("survival"), tick, event })

    it("eventBannerText shows the warning, then the time left, rounding up", () => {
        expect(eventBannerText(at(10, run({})))).toBe("Frost in 4s")
        expect(eventBannerText(at(49, run({})))).toBe("Frost in 1s")
        expect(eventBannerText(at(50, run({})))).toBe("Frost 8s")
        expect(eventBannerText(at(129, run({})))).toBe("Frost 1s")
        expect(eventBannerText(at(130, run({})))).toBeNull()
        expect(eventBannerText(at(10, null))).toBeNull()
    })

    it("eventBannerText names a plot event's plot, and instant events only show a warning", () => {
        const moles = run({ id: "moles", startsAt: 50, endsAt: 50, plot: 1 })
        expect(eventBannerText(at(20, moles))).toBe("Moles → Plot 2 in 3s")
        expect(eventBannerText(at(50, moles))).toBeNull()
    })

    it("newsText shows the headline until the warning, and the banner waits for it", () => {
        const news = run({ announcedAt: 0, warnAt: 100, startsAt: 150, endsAt: 230 })
        const headline = EVENTS.events.frost.news!.headline
        expect(newsText(at(0, news))).toBe(`NEWS  ${headline}`)
        expect(newsText(at(99, news))).toBe(`NEWS  ${headline}`)
        expect(eventBannerText(at(99, news))).toBeNull()
        expect(newsText(at(100, news))).toBeNull()
        expect(eventBannerText(at(100, news))).toBe("Frost in 5s")
        expect(newsText(at(0, run({ id: "moles", warnAt: 0 })))).toBeNull()
        expect(newsText(at(0, null))).toBeNull()
    })

    it("scarecrowText counts down the guard and is null once it ends", () => {
        const s = { ...game("survival"), tick: 100, scarecrowUntil: 551 }
        expect(scarecrowText(s)).toBe("Scarecrow 46s")
        expect(scarecrowText({ ...s, tick: 551 })).toBeNull()
        expect(scarecrowText(game("survival"))).toBeNull()
    })

    it("farmNews logs each event once, newest first, when its warning starts", () => {
        const frost = run({ announcedAt: 0, warnAt: 100, startsAt: 150, endsAt: 230 })
        expect(farmNews([], at(99, frost))).toEqual([])
        const first = farmNews([], at(100, frost))
        expect(first).toEqual([{ id: "frost", announcedAt: 0, startsAt: 150 }])
        expect(farmNews(first, at(160, frost))).toBe(first)
        expect(farmNews(first, at(240, null))).toBe(first)
        const again = run({ announcedAt: 400, warnAt: 400, startsAt: 450, endsAt: 530 })
        expect(farmNews(first, at(400, again)).map((e) => e.announcedAt)).toEqual([400, 0])
    })

    it("newsEntryText follows the banner while the event is on, then says when it came", () => {
        const frost = run({ warnAt: 100, startsAt: 150, endsAt: 230 })
        const [entry] = farmNews([], at(100, frost))
        expect(newsEntryText(entry, at(100, frost))).toEqual({ line: "Frost in 5s", live: true })
        const over = { line: "Frost · at 0:15", live: false }
        expect(newsEntryText(entry, at(240, null))).toEqual(over)
        const next = run({ announcedAt: 300, warnAt: 300, startsAt: 350, endsAt: 430 })
        expect(newsEntryText(entry, at(310, next))).toEqual(over)
    })

    it("runningLines lists power-up effects, then Scarecrow", () => {
        const s = { ...game("survival"), tick: 100, scarecrowUntil: 551 }
        const freeze: ActiveEffect = {
            source: "orderFreeze",
            effect: { kind: "orderRate", pct: 0 },
            startedAt: 90,
            endsAt: 160,
            exclude: [],
            only: null
        }
        expect(runningLines({ ...s, activeEffects: [freeze] })).toEqual([
            "Order freeze 6s",
            "Scarecrow 46s"
        ])
        expect(runningLines(game("survival"))).toEqual([])
    })

    it("raccoonText shows the seconds left while a raccoon works, rounding up", () => {
        const raccoon = {
            source: "raccoon",
            effect: { kind: "raccoon" as const, pct: 40 },
            startedAt: 100,
            endsAt: 160,
            exclude: [],
            only: null
        }
        const s = { ...game("survival"), tick: 101, activeEffects: [raccoon] }
        expect(raccoonText(s)).toBe("Raccoon in the barn!\nTap to shoo  6s")
        expect(raccoonText({ ...s, tick: 159 })).toBe("Raccoon in the barn!\nTap to shoo  1s")
        expect(raccoonText({ ...s, tick: 99 })).toBeNull()
        expect(raccoonText({ ...s, tick: 160 })).toBeNull()
        expect(raccoonText(game("survival"))).toBeNull()
    })

    it("plotOverlays marks dry, watered and seeded crops", () => {
        const grow = { state: "growing" as const, cropId: "garlic", plantedAt: 0, readyAt: 500 }
        const s: GameState = {
            ...game("survival"),
            tick: 20,
            plots: [grow, grow, { ...grow, seeded: true }, { state: "empty" }],
            activeEffects: [
                {
                    source: "drought",
                    effect: { kind: "drought", waterSeconds: 3 },
                    startedAt: 10,
                    endsAt: 110,
                    exclude: [],
                    only: null
                },
                {
                    source: "water:1",
                    effect: { kind: "water" },
                    startedAt: 15,
                    endsAt: 45,
                    exclude: [],
                    only: [1]
                }
            ]
        }
        expect(plotOverlays(s)).toEqual([["dry"], ["wet"], ["dry", "seeds"], []])
    })

    it("plotOverlays marks Lucky clover plots", () => {
        const s = {
            ...game("survival"),
            plots: game("survival").plots.slice(0, 4),
            cloverPlots: [1, 3]
        }
        expect(plotOverlays(s)).toEqual([[], ["clover"], [], ["clover"]])
    })

    it("eventIsGood follows the event's kind", () => {
        expect(eventIsGood(at(0, run({ id: "sunnySpell" })))).toBe(true)
        expect(eventIsGood(at(0, run({})))).toBe(false)
        expect(eventIsGood(at(0, null))).toBe(false)
        expect(EVENTS.events.sunnySpell.kind).toBe("good")
    })

    it("plotOverlays marks the target, crows, frost, sun and Greenhouse plots", () => {
        const base = game("survival")
        const working = (effect: ActiveEffect["effect"], exclude: number[] = []): ActiveEffect => ({
            source: effect.kind,
            effect,
            startedAt: 10,
            endsAt: 20,
            exclude,
            only: null
        })
        const s = {
            ...base,
            plots: base.plots.slice(0, 4),
            tick: 12,
            event: run({ id: "moles", startsAt: 30, endsAt: 30, plot: 0 }),
            upgrades: [{ id: "greenhouse", tier: "epic" as const, target: 3 }],
            activeEffects: [
                working({ kind: "blockHarvest", plots: 2 }, [3]),
                working({ kind: "growthRate", pct: 0 }, [3]),
                working({ kind: "growthRate", pct: 150 })
            ]
        }
        expect(plotOverlays(s)).toEqual([
            ["target", "blocked", "frozen", "fast"],
            ["blocked", "frozen", "fast"],
            ["blocked", "frozen", "fast"],
            ["fast", "shield"]
        ])
        expect(plotOverlays({ ...s, tick: 20, event: null })).toEqual([[], [], [], ["shield"]])
    })

    it("plotOverlays marks crows only on the plots they landed on", () => {
        const crows: ActiveEffect = {
            source: "crows",
            effect: { kind: "blockHarvest", plots: 2 },
            startedAt: 10,
            endsAt: 20,
            exclude: [],
            only: [1, 2]
        }
        const s = {
            ...game("survival"),
            plots: game("survival").plots.slice(0, 4),
            tick: 12,
            activeEffects: [crows]
        }
        expect(plotOverlays(s)).toEqual([[], ["blocked"], ["blocked"], []])
    })
})

describe("second batch text: fog, worms, sneak peek, steady pace", () => {
    const fog: ActiveEffect = {
        source: "fog",
        effect: { kind: "fog" },
        startedAt: 10,
        endsAt: 20,
        exclude: [],
        only: null
    }
    const fogged = (tick: number): GameState => ({
        ...game("survival"),
        tick,
        activeEffects: [fog]
    })

    it("isFogged is true only while fog works", () => {
        expect(isFogged(fogged(10))).toBe(true)
        expect(isFogged(fogged(20))).toBe(false)
        expect(isFogged(game("survival"))).toBe(false)
    })

    it("the order ticket hides the time left in fog", () => {
        const order: Order = {
            id: 2,
            required: { garlic: 3 },
            value: 6,
            expiresAt: 600,
            timeLimit: 600,
            small: false,
            rush: false,
            tip: 0,
            mixed: false,
            giant: null
        }
        expect(orderFooterText(order, fogged(12)).time).toBe("?:??")
    })

    it("marks an order Small order halved", () => {
        const order: Order = {
            id: 4,
            required: { garlic: 2 },
            value: 8,
            expiresAt: 600,
            timeLimit: 600,
            small: true,
            rush: false,
            tip: 0,
            mixed: false,
            giant: null
        }
        expect(orderTitle(order)).toBe("Order #4  SMALL")
        expect(nextOrderText(order).split("\n")[0]).toBe("Next order  SMALL")
    })

    it("marks an order Generous customer tipped, after SMALL", () => {
        const order: Order = {
            id: 4,
            required: { garlic: 2 },
            value: 8,
            expiresAt: 600,
            timeLimit: 600,
            small: true,
            rush: false,
            tip: 10,
            mixed: false,
            giant: null
        }
        expect(orderTitle(order)).toBe("Order #4  SMALL TIP +10")
        const mixed = { ...order, mixed: true }
        expect(orderTitle(mixed)).toBe("Order #4  SMALL MIXED TIP +10")
        expect(orderTitle({ ...order, small: false, tip: 0 })).not.toContain("TIP")
    })

    it("nextArrivalText says when the next regular order comes, only while one is on its way", () => {
        const o = (id: number, extra: Partial<Order> = {}): Order => ({
            id,
            required: { carrot: 2 },
            value: 16,
            expiresAt: 10_000,
            timeLimit: 600,
            small: false,
            rush: false,
            tip: 0,
            mixed: false,
            giant: null,
            ...extra
        })
        const t = game("timed")
        const one = { ...t, tick: 100, orders: [o(0)], nextOrderAt: 150 }
        expect(nextArrivalText(one)).toBe("Next order in 0:05")
        // Rush orders don't fill the board.
        const rushed = { ...one, orders: [o(0), o(1, { rush: true }), o(2, { rush: true })] }
        expect(nextArrivalText(rushed)).toBe("Next order in 0:05")
        // Nothing to wait for: an empty board, a full board, the order due next step, a Giant
        // order, or the run over.
        expect(nextArrivalText({ ...one, orders: [] })).toBeNull()
        expect(nextArrivalText({ ...one, orders: [o(0), o(1), o(2)] })).toBeNull()
        expect(nextArrivalText({ ...one, nextOrderAt: 101 })).toBeNull()
        const giant = o(0, { giant: { orders: 2, coinsPct: 150 } })
        expect(nextArrivalText({ ...one, orders: [giant] })).toBeNull()
        expect(nextArrivalText({ ...one, status: "ended" })).toBeNull()
    })

    it("nextOrderText lists the next order's crops and value", () => {
        const order: Order = {
            id: 9,
            required: { carrot: 2 },
            value: 16,
            expiresAt: 0,
            timeLimit: 1,
            small: false,
            rush: false,
            tip: 0,
            mixed: false,
            giant: null
        }
        expect(nextOrderText(order)).toBe("Next order\ncarrot x2\nvalue 16")
    })

    it("plotOverlays marks plots Worms are working on", () => {
        const worms: ActiveEffect = {
            source: "worms",
            effect: { kind: "harvestBonus", crops: 1 },
            startedAt: 10,
            endsAt: 20,
            exclude: [],
            only: null
        }
        const s = {
            ...game("survival"),
            plots: game("survival").plots.slice(0, 4),
            tick: 12,
            activeEffects: [worms]
        }
        expect(plotOverlays(s)).toEqual([["worms"], ["worms"], ["worms"], ["worms"]])
    })

    it("the Level row and game-over text follow Steady pace", () => {
        const s: GameState = {
            ...game("survival"),
            ordersCompleted: DIFFICULTY.ordersPerLevel,
            upgrades: [{ id: "steadyPace", tier: "legendary", target: null }]
        }
        expect(statRows(s, crops)).toContainEqual(["Level", "1"])
        expect(gameOverText(s)).toContain("Level reached 1")
    })
})

describe("rush wave text", () => {
    const RUSH = MODES.timed.rush
    const WAVE = RUSH.atTicks[0]
    const rushOrder = (id: number): Order => ({
        id,
        required: { garlic: 2 },
        value: 6,
        expiresAt: 1000,
        timeLimit: 300,
        small: false,
        rush: true,
        tip: 0,
        mixed: false,
        giant: null
    })

    it("marks a rush order, before SMALL", () => {
        const order = rushOrder(5)
        expect(orderTitle(order)).toBe("Order #5  RUSH")
        const both = { ...order, small: true }
        expect(orderTitle(both)).toBe("Order #5  RUSH SMALL")
    })

    it("marks a Giant order with how many orders it merged, first", () => {
        const giant = { ...rushOrder(6), rush: false, tip: 4, giant: { orders: 3, coinsPct: 150 } }
        expect(orderTitle(giant)).toBe("Order #6  GIANT x3 TIP +4")
    })

    it("counts down the warning in whole seconds, rounding up", () => {
        const at = (tick: number) => rushBannerText({ ...game("timed"), tick })
        expect(at(WAVE - RUSH.warnTicks - 1)).toBeNull()
        const seconds = Math.ceil(RUSH.warnTicks / TICKS_PER_SECOND)
        expect(at(WAVE - RUSH.warnTicks)).toBe(`Rush wave in ${seconds}s`)
        expect(at(WAVE - 1)).toBe("Rush wave in 1s")
    })

    it("shows the rush orders left while any are open, then nothing", () => {
        const s = { ...game("timed"), tick: WAVE + 10, orders: [rushOrder(3), rushOrder(4)] }
        expect(rushBannerText(s)).toBe("Rush wave! 2 left")
        expect(rushBannerText({ ...s, orders: [] })).toBeNull()
    })

    it("never shows in Survival or once the run has ended", () => {
        const tick = WAVE - 1
        expect(rushBannerText({ ...game("survival"), tick })).toBeNull()
        expect(rushBannerText({ ...game("timed"), tick, status: "ended" })).toBeNull()
    })
})

describe("miracleGrowText", () => {
    it("reads ready, or the time left on the recharge", () => {
        const s = { ...game("survival"), tick: 100 }
        expect(miracleGrowText(s)).toBe("Miracle grow\nready")
        expect(miracleGrowText({ ...s, miracleReadyAt: 100 })).toBe("Miracle grow\nready")
        const later = 100 + 42 * TICKS_PER_SECOND
        expect(miracleGrowText({ ...s, miracleReadyAt: later })).toBe(
            `Miracle grow\n${formatClock(42 * TICKS_PER_SECOND)}`
        )
    })
})

describe("barn panel and reroll text", () => {
    const cap = MODES.survival.storageCap

    it("storageText, storageFill and isStorageFull follow the crops held", () => {
        const empty = game("survival")
        expect(storageText(empty)).toBe(`Storage 0 / ${cap}`)
        expect(storageFill(empty)).toBe(0)
        expect(isStorageFull(empty)).toBe(false)
        const half = { ...empty, inventory: { garlic: 5, carrot: 5 } }
        expect(storageFill(half)).toBeCloseTo(storageUsed(half) / cap)
        const full = { ...empty, inventory: { garlic: cap } }
        expect(storageText(full)).toBe(`Storage ${cap} / ${cap}`)
        expect(storageFill(full)).toBe(1)
        expect(isStorageFull(full)).toBe(true)
        expect(storageText({ ...game("timed"), inventory: { garlic: 3 } })).toBe(
            `Storage 3 / ${MODES.timed.storageCap}`
        )
    })

    it("button labels show counts, coins and costs", () => {
        const s = { ...game("survival"), inventory: { garlic: 4 }, fertilizer: 2 }
        expect(sellButtonText(s, crops.carrot, 3)).toBe(
            `Sell 3\n+${sellValue(crops.carrot, 3)} coins`
        )
        const premium = {
            ...s,
            upgrades: [{ id: "premiumProduce", tier: "legendary" as const, target: null }]
        }
        const boosted = sellValue(
            crops.carrot,
            8,
            ECONOMY,
            modifiersFor(premium.upgrades).sellPricePct
        )
        expect(boosted).toBeGreaterThan(sellValue(crops.carrot, 8))
        expect(sellButtonText(premium, crops.carrot, 8)).toBe(`Sell 8\n+${boosted} coins`)
        // A Price crash working now lowers the price shown, and it comes back when it ends.
        const crashed = {
            ...s,
            tick: 10,
            activeEffects: [
                {
                    source: "priceCrash",
                    effect: { kind: "sellRate" as const, pct: 50 },
                    startedAt: 5,
                    endsAt: 20,
                    exclude: [],
                    only: null
                }
            ]
        }
        const halved = sellValue(crops.carrot, 8, ECONOMY, 100, 50)
        expect(halved).toBeLessThan(sellValue(crops.carrot, 8))
        expect(sellButtonText(crashed, crops.carrot, 8)).toBe(`Sell 8\n+${halved} coins`)
        expect(sellButtonText({ ...crashed, tick: 20 }, crops.carrot, 8)).toBe(
            `Sell 8\n+${sellValue(crops.carrot, 8)} coins`
        )
        expect(fertilizeText(s)).toBe("Fertilize\n2 held")
        expect(rerollText({ ...s, rerollsThisOffer: 2 })).toBe(`Reroll\n${rerollPrice(2)} coins`)
    })

    it("plotOverlays marks a fertilized crop", () => {
        const s = {
            ...game("survival"),
            plots: [
                { state: "growing" as const, cropId: "garlic", plantedAt: 0, readyAt: 50 },
                {
                    state: "growing" as const,
                    cropId: "garlic",
                    plantedAt: 0,
                    readyAt: 50,
                    fertilized: true as const
                }
            ]
        }
        expect(plotOverlays(s)).toEqual([[], ["fertilized"]])
    })
})

describe("shop text", () => {
    const own = (
        id: string,
        tier: Tier = "common",
        target: number | null = null
    ): OwnedUpgrade => ({
        id,
        tier,
        target
    })
    const shopState = (overrides: Partial<GameState> = {}): GameState => ({
        ...createGame(1, { mode: "survival", allowPowerUps: true, allowEvents: false }),
        coins: 200,
        shop: {
            open: true,
            stock: [
                { kind: "upgrade", id: "bigTips", tier: "rare", sold: false },
                { kind: "upgrade", id: "promotion", tier: "epic", sold: false },
                { kind: "powerUp", id: "orderFreeze", sold: false },
                { kind: "life", sold: true }
            ],
            freeRestocks: 0,
            restockProgress: 0
        },
        ...overrides
    })

    it("shopItemText for an upgrade, Promotion, a power-up and a life", () => {
        const s = shopState({ lives: 2 })
        expect(shopItemText(s, 0)).toBe(upgradeCardText(UPGRADES.upgrades.bigTips, "rare", []))
        expect(shopItemText(s, 1)).toBe("Promotion\nRaise one owned upgrade by one tier")
        expect(shopItemText(s, 2)).toBe("Order freeze\nOrder timers stop for 10 s\nPower-up")
        expect(shopItemText(s, 3)).toBe("Life\n♥♥♥")
        expect(shopItemText(shopState(), 3)).toBe("Life\nLives full")
    })

    it("shopPriceText follows itemPrice, with Discount card, and says SOLD and Maxed", () => {
        const s = shopState()
        expect(shopPriceText(s, 0, crops)).toBe(`Buy ${SHOP.tierPrice.rare}`)
        const discounted = shopState({ upgrades: [own("discountCard", "legendary")] })
        expect(shopPriceText(discounted, 0, crops)).toBe(`Buy ${(SHOP.tierPrice.rare * 80) / 100}`)
        expect(shopPriceText(s, 3, crops)).toBe("SOLD")
        const max = UPGRADES.upgrades.bigTips.maxCopies
        const maxed = shopState({ upgrades: Array.from({ length: max }, () => own("bigTips")) })
        expect(shopPriceText(maxed, 0, crops)).toBe("Maxed")
    })

    it("sellRefundText gives the refund or why a copy can't be sold", () => {
        const s = shopState({
            upgrades: [
                own("bigTips", "epic"),
                own("extraHeart", "rare"),
                own("bumperHarvest"),
                own("biggerBumper")
            ]
        })
        expect(sellRefundText(s, 0)).toBe(`Sell +${sellRefund(own("bigTips", "epic"))}`)
        expect(sellRefundText(s, 1)).toBe("Can't sell")
        expect(sellRefundText(s, 2)).toBe("Needed by Bigger bumper")
        const barn = shopState({ upgrades: [own("biggerBarn")], inventory: { garlic: 28 } })
        expect(sellRefundText(barn, 0)).toBe("Barn too full")
        expect(ownedUpgradeText(own("richSoil", "rare", 1))).toBe("Rich soil (Rare) · Plot 2")
    })

    it("marks Fake merchant cards only with Keen eye, and fake copies once bought", () => {
        const base = shopState()
        const stock = base.shop.stock!.map((it, i) =>
            i === 0 && it.kind === "upgrade" ? { ...it, fakeOrders: 5 } : it
        )
        const faked = { ...base, shop: { ...base.shop, stock } }
        const plain = upgradeCardText(UPGRADES.upgrades.bigTips, "rare", [])
        expect(shopItemText(faked, 0)).toBe(plain)
        const keen = { ...faked, upgrades: [own("keenEye", "uncommon")] }
        expect(shopItemText(keen, 0)).toBe(
            `${upgradeCardText(UPGRADES.upgrades.bigTips, "rare", keen.upgrades)}\nFAKE`
        )

        const fake = { ...own("bigTips", "rare"), fakeOrdersLeft: 3 }
        expect(ownedUpgradeText(fake)).toBe("Big tips (Rare) FAKE")
        // A fake copy isn't counted with the real ones.
        const tips = own("bigTips", "rare")
        const copies = [tips, own("richSoil", "rare", 1), tips, own("richSoil", "rare", 2), fake]
        expect(stackUpgrades(copies).map((s) => s.count)).toEqual([2, 1, 1, 1])
        expect(stackUpgrades([])).toEqual([])
        const owning = shopState({ upgrades: [fake] })
        expect(sellRefundText(owning, 0)).toBe("Fake: 3 orders left")
        const last = shopState({ upgrades: [{ ...fake, fakeOrdersLeft: 1 }] })
        expect(sellRefundText(last, 0)).toBe("Fake: 1 order left")
    })

    it("restockText, freeRestockText, shopButtonText, promotionTargetText", () => {
        const bank = (freeRestocks: number, restockProgress = 0) =>
            shopState({ shop: { ...shopState().shop, freeRestocks, restockProgress } })
        expect(restockText(shopState())).toBe(`Restock\n${SHOP.restock.price} coins`)
        expect(restockText(bank(2))).toBe("Restock\nfree (2 left)")
        expect(freeRestockText(shopState())).toBe("Next free restock in 7 orders")
        expect(freeRestockText(bank(0, 6))).toBe("Next free restock in 1 order")
        expect(freeRestockText(bank(2))).toBe("Free restocks full")
        expect(shopButtonText(shopState())).toBe("Shop")
        expect(shopButtonText(bank(2))).toBe("Shop\n2 free")
        expect(promotionTargetText(own("fastGrowth", "rare"))).toBe("Fast growth\nRare → Epic")
    })
})

describe("run history", () => {
    const run = (mode: "survival" | "timed", more = {}) => ({
        mode,
        standard: false,
        score: 5,
        ticks: 252 * TICKS_PER_SECOND,
        filled: 31,
        playedAt: "2026-12-29T10:00:00Z",
        newBest: false,
        ...more
    })

    it("filters by mode, keeping the order", () => {
        const runs = [run("timed", { score: 1 }), run("survival"), run("timed", { score: 2 })]
        expect(HISTORY_FILTERS).toEqual(["All", "Survival", "Timed"])
        expect(filterRuns(runs, "All")).toEqual(runs)
        expect(filterRuns(runs, "Timed")).toEqual([runs[0], runs[2]])
        expect(filterRuns(runs, "Survival")).toEqual([runs[1]])
    })

    it("shows the length, the orders filled and a Standard run", () => {
        expect(runDetailText(run("survival"))).toBe("4:12 · 31 orders")
        expect(runDetailText(run("timed", { standard: true, filled: 1 }))).toBe(
            "Standard · 4:12 · 1 order"
        )
    })

    it("says when by calendar day", () => {
        const now = new Date(2026, 11, 29, 0, 30) // half past midnight
        const when = (...at: [number, number, number, number]) =>
            runWhenText(new Date(...at).toISOString(), now)
        expect(when(2026, 11, 29, 0)).toBe("Today")
        expect(when(2026, 11, 29, 9)).toBe("Today") // the server's clock runs ahead
        expect(when(2026, 11, 28, 23)).toBe("Yesterday")
        expect(when(2026, 11, 23, 12)).toBe("6 days ago")
        expect(when(2026, 11, 22, 12)).toBe("Dec 22")
        expect(when(2025, 11, 30, 12)).toBe("Dec 30, 2025")
    })

    it("names the filter when it has no runs", () => {
        expect(noRunsText("All")).toMatch(/^No runs yet/)
        expect(noRunsText("Timed")).toMatch(/^No Timed runs yet/)
    })
})

describe("tutorial", () => {
    it("goes through every main tab in nav bar order and ends on the hub", () => {
        const pages = TUTORIAL_STEPS.map((s) => s.page).filter((p, i, all) => p !== all[i - 1])
        expect(pages).toEqual(["hub", "inventory", "store", "profile", "hub"])
        for (const step of TUTORIAL_STEPS) expect(step.title && step.body).toBeTruthy()
    })

    it("offers Skip first, Back and Next between, and How to play at the end", () => {
        expect(tutorialButtons(0)).toEqual(["Skip", "Show me"])
        expect(tutorialButtons(1)).toEqual(["Back", "Next"])
        expect(tutorialButtons(TUTORIAL_STEPS.length - 1)).toEqual(["How to play", "Done"])
    })
})

describe("how to play", () => {
    it("has the four panels in order, each with a title and body", () => {
        expect(HOW_TO_PANELS.map((p) => p.title)).toEqual([
            "Orders",
            "Storage",
            "Upgrades and the shop",
            "Events"
        ])
        for (const panel of HOW_TO_PANELS) expect(panel.body.length).toBeGreaterThan(0)
    })

    it("counts pages from 1", () => {
        expect(howToPageText(0)).toBe("1 / 4")
        expect(howToPageText(3)).toBe("4 / 4")
    })
})

describe("in-run and hub text from the UI plan", () => {
    it("modeRulesText gives two lines per mode, Timed with its run length", () => {
        for (const mode of ["survival", "timed", "puzzle"] as const) {
            expect(modeRulesText(mode).split("\n")).toHaveLength(2)
        }
        expect(modeRulesText("timed")).toContain(formatClock(MODES.timed.runTicks))
    })

    it("a Standard run's rules add a third line, and the sheet's notes follow the switch", () => {
        expect(modeRulesText("survival", true)).toBe(
            `${modeRulesText("survival")}\n${STANDARD_RULES_TEXT}`
        )
        expect(runKindNote(true)).not.toBe(runKindNote(false))
        expect(powerUpSlotsNote(true)).toBe("Not in Standard")
        expect(powerUpSlotsNote(false)).toBe("Tap a slot · bring up to 3")
    })

    it("pre-run crop picks: a run brings 3 crops, or all of them when there are fewer", () => {
        const ids = ["garlic", "carrot", "pumpkin", "wheat"]
        expect(CROPS_TO_BRING).toBe(3)
        expect(cropsNeeded(4)).toBe(3)
        expect(cropsNeeded(2)).toBe(2)
        expect(defaultCropPicks(ids)).toEqual(["garlic", "carrot", "pumpkin"])
        // The last picks come back in table order while they are still a full set.
        expect(defaultCropPicks(ids, ["wheat", "garlic", "pumpkin"])).toEqual([
            "garlic",
            "pumpkin",
            "wheat"
        ])
        expect(defaultCropPicks(ids, ["wheat", "rice", "garlic"])).toEqual([
            "garlic",
            "carrot",
            "pumpkin"
        ])
        expect(defaultCropPicks(["garlic", "carrot"], null)).toEqual(["garlic", "carrot"])

        const picks = ["garlic", "carrot"]
        expect(toggleCropPick(ids, picks, "carrot")).toEqual(["garlic"])
        expect(toggleCropPick(ids, picks, "wheat")).toEqual(["garlic", "carrot", "wheat"])
        expect(toggleCropPick(ids, ["carrot", "wheat"], "garlic")).toEqual([
            "garlic",
            "carrot",
            "wheat"
        ])
        expect(toggleCropPick(ids, ["garlic", "carrot", "wheat"], "pumpkin")).toBeNull()
        expect(picks).toEqual(["garlic", "carrot"])
        expect(CROPS_FULL_TEXT).toBe("Unpick a crop first")

        expect(cropPickText(2, 3)).toBe("2 / 3 picked")
        expect(cropPickText(3, 3)).toBe("Ready: 3 crops")
    })

    it("pre-run power-ups: a slot can take what is owned less what the other slots hold", () => {
        const owned = { readyOne: 2, coinBag: 1 }
        const slots = ["readyOne", null, "readyOne"]
        expect(powerUpsLeft(owned, slots, "readyOne", 1)).toBe(0)
        // The slot's own power-up doesn't count against it.
        expect(powerUpsLeft(owned, slots, "readyOne", 0)).toBe(1)
        expect(powerUpsLeft(owned, slots, "coinBag", 1)).toBe(1)
        expect(powerUpsLeft(owned, slots, "orderFreeze", 1)).toBe(0)
        expect(powerUpOwnedText(2, 2)).toBe("Owned ×2")
        expect(powerUpOwnedText(2, 0)).toBe("Owned ×2 · 0 left")
    })

    it("growthRingFrame counts the eighths begun, from 1 to 8", () => {
        expect(GROWTH_RING_FRAMES).toBe(8)
        expect(growthRingFrame(0)).toBe(1)
        expect(growthRingFrame(0.125)).toBe(1)
        expect(growthRingFrame(0.13)).toBe(2)
        expect(growthRingFrame(0.5)).toBe(4)
        expect(growthRingFrame(0.99)).toBe(8)
        expect(growthRingFrame(1)).toBe(8)
        expect(growthRingFrame(1.5)).toBe(8)
    })

    it("skinRow shows every skin that fits, else a +N slot for the rest", () => {
        expect(skinRow(2, 6)).toEqual({ shown: 2, more: 0 })
        expect(skinRow(6, 6)).toEqual({ shown: 6, more: 0 })
        expect(skinRow(9, 6)).toEqual({ shown: 5, more: 4 })
        expect(skinRow(3, 1)).toEqual({ shown: 0, more: 3 })
    })

    it("sellAllText pays for everything held; compostText gives the rate or the upgrade", () => {
        const s = game("survival")
        expect(sellAllText(s, crops.carrot, 5)).toBe(
            `Sell all\n+${sellValue(crops.carrot, 5)} coins`
        )
        expect(compostText(crops.carrot)).toBe(`Compost\n${crops.carrot.fertilizerCost} → 1`)
        expect(compostText(crops.carrot, false)).toBe("Compost\nneeds upgrade")
    })

    it("has the ticker's idle line and the reset button's two steps", () => {
        expect(TICKER_IDLE_TEXT).toBe("All quiet on the farm")
        expect(RESET_SAVE_TEXT).not.toBe(RESET_CONFIRM_TEXT)
    })
})

describe("crop level text", () => {
    it("shows the level and XP toward the next one, or Max level", () => {
        expect(cropLevelText({ level: 3, xp: 40 })).toBe("Level 3")
        expect(cropXpText({ level: 3, xp: 40 })).toBe(`40 / ${xpToNext(3)} XP`)
        expect(cropXpText({ level: CROP_LEVELS.maxLevel, xp: 0 })).toBe("Max level")
    })

    it("says what a level does: faster growth, and extra crops every few levels", () => {
        expect(levelBonusText(1)).toBe("No level bonus yet")
        const two = levelBonus(2)
        expect(levelBonusText(2)).toBe(`Grows ${100 - two.growthPct}% faster`)
        const max = levelBonus(CROP_LEVELS.maxLevel)
        expect(levelBonusText(CROP_LEVELS.maxLevel)).toBe(
            `Grows ${100 - max.growthPct}% faster · +${max.extraCrops} per harvest`
        )
    })

    it("levelUpText gives the meta currency price, or Max level", () => {
        expect(levelUpText({ level: 1, xp: 30 })).toBe(
            `Level up · ${levelUpCost({ level: 1, xp: 30 })}`
        )
        expect(levelUpText({ level: CROP_LEVELS.maxLevel, xp: 0 })).toBe("Max level")
    })

    it("xpGainText names the crop and its XP, and the new level when it went up", () => {
        const gain = { cropId: "carrot", xp: 54, before: { level: 2, xp: 0 } }
        expect(xpGainText({ ...gain, after: { level: 2, xp: 54 } }, crops)).toBe("Carrot +54 XP")
        expect(xpGainText({ ...gain, after: { level: 3, xp: 4 } }, crops)).toBe(
            "Carrot +54 XP · Level 3!"
        )
    })
})

describe("almanac pages", () => {
    it("says what every event does", () => {
        for (const def of Object.values(EVENTS.events)) {
            expect(eventDescription(def), def.id).toMatch(/^[A-Z]/)
            expect(eventDescription(def), def.id).not.toMatch(/NaN|undefined/)
        }
        expect(eventDescription(EVENTS.events.frost)).toBe("Crops stop growing for 8 s")
        expect(eventDescription(EVENTS.events.worms)).toBe("Every harvest gives 1 more for 20 s")
    })

    it("has a name, kind and filled-in text for every entry", () => {
        for (const entry of ALMANAC.flatMap((g) => g.entries)) {
            const page = almanacPage(entry)
            expect(page.name).toBe(entry.name)
            expect(page.kind, entry.key).toBeTruthy()
            expect(page.text, entry.key).toBeTruthy()
            expect(page.text, entry.key).not.toMatch(/[{}]|undefined/)
        }
    })
})

describe("runOutcomeText", () => {
    const run = { status: "accepted", score: 5, board: "boosted", reason: null } as const
    const player = { name: "Jo", guest: false, meta: 0, crops: {}, seen: [] }

    it("says where the run ranks, or what is missing", () => {
        expect(runOutcomeText(run, player)).toBe("On the Boosted leaderboard")
        expect(runOutcomeText(run, { ...player, guest: true })).toContain("Add an account")
        expect(runOutcomeText(run, { ...player, name: null })).toContain("Pick a name")
        expect(runOutcomeText({ ...run, board: null }, player)).toContain("Typed seeds")
        expect(runOutcomeText(null, player)).toContain("when online")
        const rejected = { ...run, status: "rejected", score: null } as const
        expect(runOutcomeText({ ...rejected, reason: "outdated" }, player)).toContain("updated")
        expect(runOutcomeText({ ...rejected, reason: "refused" }, player)).toContain("Not ranked")
    })
})

describe("sign-up checks", () => {
    it("catches a mistyped email address", () => {
        expect(emailProblem("a@b.co")).toBeNull()
        for (const bad of ["", "a", "a@b", "a b@c.de"]) expect(emailProblem(bad)).not.toBeNull()
    })

    it("wants 8 characters, and no more than the server can use", () => {
        expect(passwordProblem("1234567")).toContain("8")
        expect(passwordProblem("12345678")).toBeNull()
        expect(passwordProblem("x".repeat(72))).toBeNull()
        expect(passwordProblem("é".repeat(37))).not.toBeNull()
    })
})
