// The landing page (UI plan, section 1): the logo, the bobbing sprout plot, the progress bar
// with its percent, a tip and the version. Once everything has loaded (and the bar has shown for
// at least MIN_SHOW_MS) the space under the plot shows either a pulsing "Tap to play", where a
// tap anywhere goes to the hub, or, for a player who isn't logged in, the ways to log in. Phone
// browsers only allow sound after the player touches the page. If a file fails to load, the bar
// swaps for "Couldn't load the farm" and Retry, which reloads the page. Logging out comes back
// here, without the bar.
import { GameObjects, Scene } from "phaser"
import type { Online } from "../../app/online"
import { loadArt } from "../art"
import {
    CONNECTING_TEXT,
    GOOGLE_FAILED_TEXT,
    LOAD_FAILED_TEXT,
    TAP_TO_PLAY_TEXT,
    authResultText
} from "../format"
import { online, takeGoogleError, watchOnline } from "../online"
import { accountOpen, needsName, openAccount } from "../views/AccountView"
import { H, W, addSidePanels, isWide, placeColumn } from "../wide"
import { Button } from "../views/Button"
import { riseIn } from "../views/slide"
import { goTo } from "./Curtain"
import type { ButtonStyle } from "../views/Button"

const VERSION = "v0.1.0"
const TIP = "Harvest crops to fill orders."

// The bar is shown filling for at least this long, so the screen doesn't just flash past.
const MIN_SHOW_MS = 1200

// How long to wait for the server before letting the player in without it.
const CONNECT_MS = 8000

// The login buttons: rows under the plot.
const LOGIN_TOP = 1044
const LOGIN_ROW = 70
const LOGIN_W = 460
const LOGIN_H = 60
export const LOADED_KEY = "art-loaded" // in the registry once the art is in

// Layout of the bar sheet (see Boot): the cream inside of the frame, in frame pixels.
const BAR = { x: 360, y: 1057, width: 643 }
const FRAME_WIDTH = 1258
const INNER = { left: 61, right: 1206, top: 54, bottom: 162 }
const FILL_HEIGHT = 138
const FILL_CAP = 69 // the rounded ends of the fill, kept unstretched

export class Preloader extends Scene {
    private loaded = 0
    private done = false
    private shownStart = 0
    private fill!: GameObjects.NineSlice
    private fillScale = 1
    private fillMax = 0
    private percent!: GameObjects.Text
    private barParts: GameObjects.GameObject[] = []
    private failed = false
    private tip: GameObjects.GameObject[] = []
    private parts: { destroy(): void }[] = [] // what's under the plot once loaded
    private waited = false // the server took too long
    private offer = "" // what the player was last offered
    private entering = false // a guest is on the way to the hub

    constructor() {
        super("Preloader")
    }

    init() {
        const [width, height] = [W, H]
        this.loaded = 0
        this.done = false
        this.failed = false
        this.barParts = []
        this.shownStart = this.time.now
        this.parts = []
        this.waited = false
        this.offer = ""
        this.entering = false

        const bg = this.add.image(width / 2, height / 2, "loading-bg")
        bg.setScale(Math.max(width / bg.width, height / bg.height))
        // In landscape the Backdrop shows a wide one behind all three columns.
        const showBg = () => bg.setVisible(!isWide())
        placeColumn(this, "middle", showBg)
        showBg()
        addSidePanels(this, ["LandingLeft", "LandingRight"])

        const title = this.add.image(width / 2, 250, "loading-title").setScale(0.98)
        this.tweens.add({
            targets: title,
            y: 258,
            duration: 1400,
            yoyo: true,
            repeat: -1,
            ease: "Sine.easeInOut"
        })

        const plot = this.add.image(width / 2, 805, "loading-plot").setScale(0.8)
        this.tweens.add({
            targets: plot,
            scaleY: 0.82,
            duration: 900,
            yoyo: true,
            repeat: -1,
            ease: "Sine.easeInOut"
        })

        // index.html shows the same picture until the game draws it.
        this.game.events.once("postrender", () => {
            const splash = document.getElementById("splash")
            splash?.addEventListener("transitionend", () => splash.remove())
            splash?.classList.add("done")
        })

        this.addBar()
        this.tip = this.addTip(width / 2, 1162)

        this.add
            .text(width - 18, height - 16, VERSION, {
                fontFamily: "Arial Black, Arial",
                fontSize: 24,
                color: "#fff8e6",
                stroke: "#4a2a10",
                strokeThickness: 5
            })
            .setOrigin(1, 1)

        const rising = [plot, ...this.barParts, ...this.tip]
        riseIn(this, this.registry.get(LOADED_KEY) ? [plot] : rising)
        title.setScale(0.9).setAlpha(0)
        this.tweens.add({
            targets: title,
            scale: 0.98,
            alpha: 1,
            duration: 300,
            ease: "Quart.easeOut"
        })

        this.load.on("progress", (progress: number) => {
            this.loaded = progress
        })
        this.load.on("loaderror", () => {
            this.failed = true
        })
    }

    preload() {
        if (!this.registry.get(LOADED_KEY)) loadArt(this)
    }

    create() {
        this.loaded = 1
    }

    update(time: number) {
        if (this.done) return
        const back = this.registry.get(LOADED_KEY) === true // no bar the second time
        const shown = back ? 1 : Math.min(this.loaded, (time - this.shownStart) / MIN_SHOW_MS)
        this.setProgress(shown)
        if (shown >= 1) {
            this.done = true
            if (this.failed) this.showFailed()
            else this.showReady()
        }
    }

    // Loaded: the bar gives way to what the player has to do next, now and whenever their login
    // changes.
    private showReady() {
        this.registry.set(LOADED_KEY, true)
        for (const part of this.barParts) (part as GameObjects.Image).setVisible(false)
        watchOnline(this, () => this.refresh())
        this.time.delayedCall(CONNECT_MS, () => {
            this.waited = true
            if (online?.status === "connecting") this.refresh()
        })
        this.refresh()
    }

    private refresh() {
        this.drawNext()
        // Only when what is offered changes, not at every change of the profile.
        const offer = `${online?.status} ${online?.profile?.guest} ${online?.google}`
        if (offer === this.offer) return
        this.offer = offer
        riseIn(
            this,
            this.parts.flatMap((p) => (p instanceof Button ? p.objects : [p as GameObjects.Text]))
        )
    }

    private drawNext() {
        if (this.entering || accountOpen()) return // the pop-up calls back when it is done
        for (const part of this.parts) part.destroy()
        this.parts = []
        this.input.off("pointerdown", this.armTap, this)
        this.input.off("pointerup", this.enterHub, this)
        this.showTip(true)

        // No server set up, or none in reach: play on this device.
        if (online === null || online.status === "offline") this.showTap()
        else if (online.status === "connecting") {
            if (this.waited) this.showTap()
            else this.addLabel(CONNECTING_TEXT, 34)
        } else if (needsName(online)) openAccount(this, online, () => this.refresh())
        else if (online.profile !== null && !online.profile.guest) this.showTap()
        else this.showLogin(online)
    }

    // A tap anywhere opens the hub. It has to start here, so the tap that finished a login can't
    // count, and ends the page on its release, so it can't also press something on the hub.
    private showTap() {
        const label = this.addLabel(TAP_TO_PLAY_TEXT, 44)
        this.tweens.add({
            targets: label,
            scale: 1.08,
            duration: 700,
            yoyo: true,
            repeat: -1,
            ease: "Sine.easeInOut"
        })
        this.input.once("pointerdown", this.armTap, this)
    }

    private armTap() {
        this.input.once("pointerup", this.enterHub, this)
    }

    private enterHub() {
        void goTo(this, "MainMenu")
    }

    // The ways to log in, or to play as a guest.
    private showLogin(online: Online) {
        this.showTip(false)
        const guest = online.profile !== null
        const open = (page: "sign-up" | "log-in" | "google-taken") =>
            openAccount(this, online, () => this.refresh(), page)
        let y = LOGIN_TOP
        const status = this.addLabel("", 22, LOGIN_TOP + (online.google ? 3 : 2) * LOGIN_ROW - 18)

        if (online.google) {
            this.addLoginButton(BAR.x, y, LOGIN_W, "Continue with Google", "neutral", async () => {
                status.setText("Opening Google...")
                const result = await online.goToGoogle().catch(() => "offline" as const)
                if (!status.active) return
                if (result !== "ok") status.setText(authResultText(result))
                if (result === "taken") open("google-taken")
            })
            y += LOGIN_ROW
        }
        const half = (LOGIN_W - 12) / 2
        const dx = (half + 12) / 2
        this.addLoginButton(BAR.x - dx, y, half, "Sign up", "green", () => open("sign-up"))
        this.addLoginButton(BAR.x + dx, y, half, "Log in", "yellow", () => open("log-in"))
        y += LOGIN_ROW
        const label = guest ? "Continue as guest" : "Play as guest"
        this.addLoginButton(BAR.x, y, LOGIN_W, label, "neutral", async () => {
            if (this.entering) return
            this.entering = true
            status.setText(CONNECTING_TEXT)
            await online.playAsGuest()
            this.entering = false
            if (this.scene.isActive()) this.enterHub()
        })

        const problem = takeGoogleError()
        if (problem === "taken" && guest) open("google-taken")
        else if (problem !== null) status.setText(GOOGLE_FAILED_TEXT)
    }

    private addLoginButton(
        x: number,
        y: number,
        w: number,
        text: string,
        style: ButtonStyle,
        onClick: () => void
    ) {
        this.parts.push(new Button(this, x, y, w, LOGIN_H, text, onClick, { style, fontSize: 24 }))
    }

    private addLabel(text: string, fontSize: number, y = BAR.y): GameObjects.Text {
        const label = this.add
            .text(BAR.x, y, text, {
                fontFamily: "Arial Black, Arial",
                fontSize,
                color: "#fff8e6",
                stroke: "#4a2a10",
                strokeThickness: Math.round(fontSize / 5)
            })
            .setOrigin(0.5)
        this.parts.push(label)
        return label
    }

    private showTip(visible: boolean) {
        for (const part of this.tip) (part as GameObjects.Text).setVisible(visible)
    }

    // Load failed: the message and a Retry button that reloads the page.
    private showFailed() {
        for (const part of this.barParts) (part as GameObjects.Image).setVisible(false)
        this.add
            .text(BAR.x, BAR.y - 40, LOAD_FAILED_TEXT, {
                fontFamily: "Arial Black, Arial",
                fontSize: 34,
                color: "#fff8e6",
                stroke: "#4a2a10",
                strokeThickness: 7
            })
            .setOrigin(0.5)
        const retry = this.add
            .text(BAR.x, BAR.y + 30, "Retry", {
                fontFamily: "Arial Black, Arial",
                fontSize: 34,
                color: "#3b2410",
                backgroundColor: "#ffd23f",
                padding: { x: 28, y: 10 }
            })
            .setOrigin(0.5)
            .setInteractive({ useHandCursor: true })
        retry.on("pointerup", () => window.location.reload())
    }

    private addBar() {
        const frameScale = BAR.width / FRAME_WIDTH
        const frame = this.add.image(BAR.x, BAR.y, "loading-bar", "frame").setScale(frameScale)

        const top = BAR.y - frame.displayHeight / 2
        const left = BAR.x - frame.displayWidth / 2
        const innerTop = top + INNER.top * frameScale
        const innerBottom = top + INNER.bottom * frameScale
        const innerLeft = left + INNER.left * frameScale
        this.fillMax = (INNER.right - INNER.left) * frameScale

        // Slightly taller than the cream area so the fill covers the frame's inner outline.
        this.fillScale = (innerBottom - innerTop + 2) / FILL_HEIGHT
        this.fill = this.add
            .nineslice(
                innerLeft - 1,
                (innerTop + innerBottom) / 2,
                "loading-bar",
                "fill",
                FILL_CAP * 2,
                FILL_HEIGHT,
                FILL_CAP,
                FILL_CAP,
                0,
                0
            )
            .setOrigin(0, 0.5)
            .setScale(this.fillScale)
            .setVisible(false)

        this.percent = this.add
            .text(BAR.x, (innerTop + innerBottom) / 2, "0%", {
                fontFamily: "Arial Black, Arial",
                fontSize: 32,
                color: "#fff8e6",
                stroke: "#4a2a10",
                strokeThickness: 7
            })
            .setOrigin(0.5)
        this.barParts = [frame, this.fill, this.percent]
    }

    private setProgress(progress: number) {
        const minWidth = FILL_CAP * 2 * this.fillScale
        const width = Math.max(minWidth, (this.fillMax + 2) * progress)
        this.fill.setVisible(progress > 0)
        this.fill.setSize(width / this.fillScale, FILL_HEIGHT)
        this.percent.setText(`${Math.round(progress * 100)}%`)
    }

    private addTip(x: number, y: number): GameObjects.GameObject[] {
        const w = 532
        const h = 70
        const g = this.add.graphics()
        g.fillStyle(0x6b3f1a, 0.35)
        g.fillRoundedRect(x - w / 2, y - h / 2 + 4, w, h, h / 2)
        g.fillStyle(0xfff4dc, 1)
        g.fillRoundedRect(x - w / 2, y - h / 2, w, h, h / 2)
        g.lineStyle(4, 0xb7834a, 1)
        g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, h / 2)

        const text = this.add
            .text(x, y, TIP, {
                fontFamily: "Arial",
                fontStyle: "bold",
                fontSize: 30,
                color: "#3b2410"
            })
            .setOrigin(0.5)
        return [g, text]
    }
}
