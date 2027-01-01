// The account pop-up: sign up, log in, forgotten password, the username, log out and delete
// account. It opens from the landing page's login buttons and the Profile header, and by itself
// when an account still needs a username. See specs/online.md.
import type { Scene } from "phaser"
import type { AuthResult, CodeKind, Online } from "../../app/online"
import {
    OFFLINE_TEXT,
    authResultText,
    emailProblem,
    nameResultText,
    passwordProblem
} from "../format"
import { online as shared, watchOnline } from "../online"
import { ART, body, ink } from "../theme"
import { addField } from "../wide"
import { curtainBusy, goTo } from "../scenes/Curtain"
import type { Button, ButtonStyle } from "./Button"
import { Popup } from "./Popup"

const W = 600
const BUTTON_W = 420
const LEAVES_GUEST = "This guest's progress is left behind."

// What a button does: the status text to show, or what to do next.
type Act = () => Promise<string | (() => void)>

// Where the pop-up opens. "account" shows what fits the player: an offer to sign up for a
// guest, a missing username, or the account.
type AccountPage = "account" | "sign-up" | "log-in" | "google-taken"

class AccountView {
    private popup: Popup
    private busy = false
    private status: Phaser.GameObjects.Text
    private submit: (() => void) | null = null // what Enter does in a field

    // `onDone` redraws the page behind after the player or their name changed.
    constructor(
        private scene: Scene,
        private online: Online,
        private onDone: () => void,
        private page: AccountPage
    ) {
        if (page === "sign-up") this.showSignUp()
        else if (page === "log-in") this.showLogIn()
        else if (page === "google-taken") this.showGoogleTaken()
        else this.show()
    }

    get isOpen(): boolean {
        return this.popup.isOpen
    }

    private get isGuest(): boolean {
        return this.online.profile?.guest === true
    }

    private show(): void {
        const { profile } = this.online
        if (profile === null) this.showOffline()
        else if (profile.guest) this.showGuest()
        else this.showAccount(profile.name)
    }

    // A fresh pop-up `h` tall with a title and a line of text; the status line sits near the
    // bottom.
    private open(title: string, text: string, h: number, closable = true): void {
        this.popup?.close()
        this.submit = null
        const { scene } = this
        const popup = (this.popup = new Popup(scene, W, h, 600, closable))
        popup.add(scene.add.text(popup.cx, popup.top + 62, title, ink(36)).setOrigin(0.5))
        const style = body(20, { align: "center", wordWrap: { width: W - 110 } })
        popup.add(scene.add.text(popup.cx, popup.top + 130, text, style).setOrigin(0.5))
        this.status = popup.add(
            scene.add.text(popup.cx, popup.top + h - 56, "", style).setOrigin(0.5)
        )
    }

    private showOffline(): void {
        this.open("Account", OFFLINE_TEXT, 380)
        this.button(230, "Try again", "green", async () => {
            await this.online.connect()
            return this.online.status === "offline" ? OFFLINE_TEXT : this.finish
        })
    }

    private showGuest(): void {
        const { google } = this.online
        this.open(
            "Playing as a guest",
            "Sign up to keep your progress and get on the leaderboards.",
            google ? 490 : 410
        )
        const y = google ? 300 : 220
        if (google) this.googleButton(220)
        this.button(y, "Sign up with email", "green", async () => () => this.showSignUp())
        this.button(y + 80, "Log in", "yellow", async () => () => this.showLogIn())
    }

    private googleButton(y: number): void {
        this.button(y, "Continue with Google", "neutral", async () => {
            const result = await this.online.goToGoogle()
            if (result === "taken") return () => this.showGoogleTaken()
            return result === "ok" ? "Opening Google..." : authResultText(result)
        })
    }

    private showGoogleTaken(): void {
        this.open(
            "Log in with Google?",
            `That Google account already has a Plot Rush account. ${LEAVES_GUEST}`,
            470
        )
        this.button(230, "Log in to it", "green", async () => {
            const result = await this.online.goToGoogle(true)
            return result === "ok" ? "Opening Google..." : authResultText(result)
        })
        this.back(310)
    }

    private showSignUp(typed = ""): void {
        this.open("Sign up", "We'll email you a code to check the address.", 640)
        const email = this.emailField(210, typed)
        const password = this.passwordField(290, "Password (8 or more characters)", true)
        this.button(380, "Sign up", "green", async () => {
            const address = email.value.trim()
            const problem = emailProblem(address) ?? passwordProblem(password.value)
            if (problem !== null) return problem
            const result = await this.online.signUp(address, password.value)
            if (result !== "ok") return authResultText(result)
            const kind = this.isGuest ? "link" : "sign-up"
            return () => this.showCode(address, kind, password.value)
        })
        this.button(460, "I have an account", "neutral", async () => {
            return () => this.showLogIn(email.value.trim())
        })
        this.back(530)
    }

    private showLogIn(typed = ""): void {
        this.open("Log in", this.isGuest ? LEAVES_GUEST : "Welcome back!", 640)
        const email = this.emailField(210, typed)
        const password = this.passwordField(290, "Password", false)
        this.button(380, "Log in", "green", async () => {
            const address = email.value.trim()
            const problem = emailProblem(address)
            if (problem !== null) return problem
            if (password.value === "") return "Type your password"
            const result = await this.online.logIn(address, password.value)
            if (result === "ok") return this.finish
            if (result !== "unverified") return authResultText(result)
            const sent = await this.online.resendSignUp(address)
            if (sent !== "ok") return authResultText(sent)
            return () => this.showCode(address, "sign-up", password.value)
        })
        this.button(460, "Forgot password", "neutral", async () => {
            const address = email.value.trim()
            const problem = emailProblem(address)
            if (problem !== null) return problem
            const result = await this.online.sendReset(address)
            return result === "ok"
                ? () => this.showCode(address, "reset", null)
                : authResultText(result)
        })
        this.back(530)
    }

    // The emailed code. `password` is the one typed when signing up; after a reset the player
    // picks a new one.
    private showCode(email: string, kind: CodeKind, password: string | null): void {
        this.open(
            "Check your email",
            kind === "reset"
                ? `If ${email} has an account, we sent it a code.`
                : `Type the code we sent to ${email}.`,
            570,
            false
        )
        const field = this.field(220, "Code", {
            inputMode: "numeric",
            autocomplete: "one-time-code"
        })
        this.button(310, "Confirm", "green", async () => {
            const code = field.value.trim()
            if (!/^\d{6,10}$/.test(code)) return "Type the code from the email"
            if (!(await this.online.verifyCode(email, code, kind))) return "That code didn't work"
            if (password === null) return () => this.showNewPassword()
            const result = await this.online.setPassword(password)
            return result === "ok" ? this.finish : () => this.showNewPassword(result)
        })
        this.button(390, "Send a new code", "neutral", async () => {
            const result = await this.resend(email, kind, password)
            return result === "ok" ? "Sent. Use the newest code" : authResultText(result)
        })
        this.back(460)
    }

    private resend(email: string, kind: CodeKind, password: string | null): Promise<AuthResult> {
        if (kind === "reset") return this.online.sendReset(email)
        if (kind === "link") return this.online.signUp(email, password ?? "")
        return this.online.resendSignUp(email)
    }

    private showNewPassword(problem: AuthResult = "ok"): void {
        this.open("New password", "Pick the password you'll log in with.", 460, false)
        const password = this.passwordField(220, "Password (8 or more characters)", true)
        this.button(310, "Save password", "green", async () => {
            const wrong = passwordProblem(password.value)
            if (wrong !== null) return wrong
            const result = await this.online.setPassword(password.value)
            return result === "ok" ? this.finish : authResultText(result)
        })
        this.status.setText(authResultText(problem))
    }

    // The username. A new account has to pick one before it can go on.
    private showAccount(name: string | null): void {
        const fresh = name === null
        this.open(
            fresh ? "Pick a username" : "Account",
            fresh
                ? "This is how other players see you. Nobody else can have the same one."
                : "Your username:",
            fresh ? 540 : 610,
            !fresh
        )
        const field = this.field(220, "Username", {
            maxLength: 16,
            value: name ?? "",
            autocomplete: "off"
        })
        this.button(310, fresh ? "Save username" : "Change username", "green", async () => {
            const result = await this.online.setName(field.value)
            return result === "ok" ? this.finish : nameResultText(result)
        })
        this.button(390, "Log out", "neutral", async () => {
            await this.online.logOut()
            return this.finish
        })
        if (fresh) return
        let sure = false
        const remove: Button = this.button(470, "Delete account", "neutral", async () => {
            if (!sure) {
                sure = true
                remove.setText("Tap again to delete").setStyle("red")
                return "This deletes your scores and progress for good"
            }
            return (await this.online.deleteAccount()) ? this.finish : OFFLINE_TEXT
        })
    }

    private finish = (): void => {
        this.popup.close()
        this.onDone()
    }

    // Back to where the pop-up was opened: the landing page, or the first page from Profile.
    private back(y: number): void {
        const first = () => (this.page === "account" ? this.show() : this.popup.close())
        this.button(y, "Back", "neutral", async () => first)
    }

    // A button that does one thing at a time. The first green one is also what Enter does.
    private button(y: number, label: string, style: ButtonStyle, act: Act): Button {
        const popup = this.popup
        const onClick = async () => {
            if (this.busy) return
            this.busy = true
            this.status.setText("...")
            const next = await act().catch(() => OFFLINE_TEXT)
            this.busy = false
            if (!popup.isOpen) return
            if (typeof next === "string") this.status.setText(next)
            else next()
        }
        if (style === "green") this.submit ??= () => void onClick()
        return popup.addButton(
            this.scene,
            popup.cx,
            popup.top + y,
            BUTTON_W,
            62,
            label,
            () => void onClick(),
            { style, fontSize: 24 }
        )
    }

    private emailField(y: number, value: string): HTMLInputElement {
        return this.field(y, "Email", { type: "email", autocomplete: "email", value })
    }

    private passwordField(y: number, label: string, fresh: boolean): HTMLInputElement {
        return this.field(y, label, {
            type: "password",
            autocomplete: fresh ? "new-password" : "current-password"
        })
    }

    // A real <input>, so typing, pasting, password managers and mobile keyboards work.
    private field(
        y: number,
        label: string,
        props: Partial<Omit<HTMLInputElement, "style">>
    ): HTMLInputElement {
        const field = document.createElement("input")
        Object.assign(field, { type: "text", placeholder: label, ...props })
        field.setAttribute("aria-label", label)
        Object.assign(field.style, {
            width: `${BUTTON_W}px`,
            height: "56px",
            boxSizing: "border-box",
            padding: "0 14px",
            fontSize: "24px",
            fontFamily: "Arial",
            border: "3px solid #8b5a2b",
            borderRadius: "12px",
            background: "#fff8e6",
            color: ART.ink
        })
        field.addEventListener("keydown", (e) => {
            if (e.key === "Enter") this.submit?.()
        })
        this.popup.add(addField(this.scene, this.popup.cx, this.popup.top + y, field))
        return field
    }
}

let current: AccountView | null = null

// Opens the account pop-up, unless it already is.
function openAccount(
    scene: Scene,
    online: Online,
    onDone: () => void,
    page: AccountPage = "account"
): void {
    if (!current?.isOpen) current = new AccountView(scene, online, onDone, page)
}

function accountOpen(): boolean {
    return current?.isOpen === true
}

// A new account that hasn't picked its username yet.
function needsName(online: Online): boolean {
    const { profile } = online
    return profile !== null && !profile.guest && profile.name === null
}

// For the hub pages: a signed-out player goes back to the landing page to log in, and an
// account without a username has to pick one. `redraw` restarts the page.
function addAccountGate(scene: Scene, redraw: () => void): void {
    if (shared === null) return
    const online = shared
    const check = () => {
        if (online.status === "signed-out") {
            if (curtainBusy(scene)) scene.scene.start("Preloader")
            else void goTo(scene, "Preloader")
        } else if (needsName(online)) openAccount(scene, online, redraw)
    }
    check()
    // The pop-up redraws the page itself once it is done.
    watchOnline(scene, () => {
        if (accountOpen()) return
        if (needsName(online))
            redraw() // also closes any sheet with a text field
        else check()
    })
}

export { openAccount, accountOpen, needsName, addAccountGate }
