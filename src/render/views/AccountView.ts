// The account pop-up: sign up, log in, forgotten password, the username, log out and delete
// account. It opens by itself on the hub pages (addAccountGate) when the player has to choose
// how to play or still needs a username, and from the Profile header. See specs/online.md.
import type { Scene } from "phaser"
import type { AuthResult, CodeKind, Online } from "../../app/online"
import {
    OFFLINE_TEXT,
    authResultText,
    emailProblem,
    nameResultText,
    passwordProblem
} from "../format"
import { hasGoogleError, online as shared, takeGoogleError, watchOnline } from "../online"
import { ART, body, ink } from "../theme"
import type { Button, ButtonStyle } from "./Button"
import { Popup } from "./Popup"

const W = 600
const BUTTON_W = 420
const LEAVES_GUEST = "This guest's progress is left behind."

// What a button does: the status text to show, or what to do next.
type Act = () => Promise<string | (() => void)>

class AccountView {
    private popup: Popup
    private busy = false
    private status: Phaser.GameObjects.Text
    private submit: (() => void) | null = null // what Enter does in a field

    // `onDone` redraws the page behind after the player or their name changed.
    constructor(
        private scene: Scene,
        private online: Online,
        private onDone: () => void
    ) {
        const google = takeGoogleError()
        if (google === "taken" && this.isGuest) this.showGoogleTaken()
        else {
            this.show()
            if (google !== null) this.status.setText("Google login didn't work. Try again")
        }
    }

    get isOpen(): boolean {
        return this.popup.isOpen
    }

    private get isGuest(): boolean {
        return this.online.profile?.guest === true
    }

    private show(): void {
        const { profile, status } = this.online
        if (profile === null && status !== "signed-out") this.showOffline()
        else if (profile === null || profile.guest) this.showStart()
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

    // Sign up, log in or, when signed out, play as a guest. A guest can also close it.
    private showStart(): void {
        const { google } = this.online
        const guest = this.isGuest
        this.open(
            guest ? "Playing as a guest" : "Welcome!",
            guest
                ? "Sign up to keep your progress and get on the leaderboards."
                : "Sign up or log in to keep your progress and get on the leaderboards.",
            330 + (google ? 80 : 0) + (guest ? 80 : 160),
            guest
        )
        let y = 220
        const next = () => (y += 80) - 80
        if (google) this.googleButton(next())
        this.button(next(), "Sign up with email", "green", async () => () => this.showSignUp())
        this.button(next(), "Log in", "yellow", async () => () => this.showLogIn())
        if (guest) return
        this.button(next(), "Play as guest", "neutral", async () => {
            await this.online.playAsGuest()
            return this.finish
        })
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
        this.open("Sign up", "We'll email you a code to check the address.", 640, this.isGuest)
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
        this.open("Log in", this.isGuest ? LEAVES_GUEST : "Welcome back!", 640, this.isGuest)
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

    private back(y: number): void {
        this.button(y, "Back", "neutral", async () => () => this.show())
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
        this.popup.add(this.scene.add.dom(this.popup.cx, this.popup.top + y, field))
        return field
    }
}

let current: AccountView | null = null

// Opens the account pop-up, unless it already is.
function openAccount(scene: Scene, online: Online, onDone: () => void): void {
    if (!current?.isOpen) current = new AccountView(scene, online, onDone)
}

// Opens the pop-up on a hub page whenever the player has to act: signed out, an account without
// a username, or back from a Google login that failed. `redraw` restarts the page.
function addAccountGate(scene: Scene, redraw: () => void): void {
    if (shared === null) return
    const online = shared
    const needed = () => {
        const { status, profile } = online
        if (status === "signed-out") return true
        if (profile === null) return false
        return hasGoogleError() || (!profile.guest && profile.name === null)
    }
    if (needed()) openAccount(scene, online, redraw)
    // A change while the page is up redraws it, which also closes any sheet with a text field.
    watchOnline(scene, () => {
        if (needed() && !current?.isOpen) redraw()
    })
}

export { openAccount, addAccountGate }
