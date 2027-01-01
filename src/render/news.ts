// What the landing page's side panels say in landscape: the news, newest first, and the
// creators' message. Written for players. Add an entry here with each update.

type NewsItem = {
    date: string // as shown
    title: string
    updates: string[]
    fixes: string[]
}

const NEWS_ITEMS: NewsItem[] = [
    {
        date: "Jan 1, 2027",
        title: "Straight to the farm",
        updates: [
            "On a wide screen, a menu on the left opens one page at a time.",
            "Pick a mode, your crops and power-ups on one page, and start from there.",
            "See a crop's stats and skins beside your crops, and your runs beside your records.",
            "A run fills the whole wide screen: a bigger field, with orders and your farm beside it.",
            "Barn doors open onto your farm when you start a run.",
            "Leaderboards have their own page on a wide screen, and How to play slides in over any page.",
            "Classic runs are now called Buffed, and Standard runs are called Classic.",
            "Runs on a seed you type no longer earn XP."
        ],
        fixes: [
            "No other background flashes up before the loading page.",
            "A run that can't be checked no longer holds up the ones after it."
        ]
    },
    {
        date: "Dec 30, 2026",
        title: "Bigger screens, smaller screens",
        updates: [
            "On a wide screen, your profile, the modes and your inventory sit side by side.",
            "During a run, side panels show your upgrades, storage and farm news.",
            "The game now plays well in a phone's browser."
        ],
        fixes: ["The game could freeze after a harvest on slower devices."]
    },
    {
        date: "Dec 29, 2026",
        title: "Look how far you've come",
        updates: [
            "The almanac collects every power-up, event and upgrade you meet.",
            "Your profile keeps a history of your runs.",
            "A short tour shows new farmers around."
        ],
        fixes: ["Levelling up a crop no longer makes you wait."]
    },
    {
        date: "Dec 26, 2026",
        title: "Leaderboards are open",
        updates: [
            "Make an account, pick a username and climb the boards.",
            "Orders can ask for more than one crop, and runs keep getting harder."
        ],
        fixes: ["Giant orders always fit in your storage."]
    }
]

const CREATORS_TITLE = "From the creators"
const CREATORS_MESSAGE =
    "Thanks for playing Plot Rush!\n\n" +
    "The farm is still growing. New crops, events and modes are on the way, and what you tell us " +
    "helps decide what comes first.\n\n" +
    "Have fun out there, and mind the crows."
const CREATORS_SIGNATURE = "The Plot Rush team"

const FEEDBACK_TITLE = "Tell us what you think"
const FEEDBACK_TEXT = "Found a bug? Got an idea? We'd love to hear it."

export { NEWS_ITEMS, CREATORS_TITLE, CREATORS_MESSAGE, CREATORS_SIGNATURE }
export { FEEDBACK_TITLE, FEEDBACK_TEXT }
export type { NewsItem }
