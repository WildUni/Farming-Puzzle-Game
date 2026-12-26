// The account pop-up behind the Profile header. A guest adds an account by email and a one-time
// code (no password), keeping their progress; an address that already has an account signs in to
// it. With an account: the board name, sign out and delete account. See specs/online.md.
import type { Scene } from "phaser"
import type { CodeKind, Online } from "../../app/online"
import { OFFLINE_TEXT, nameResultText } from "../format"
import { ART, body, ink } from "../theme"
import type { Button, ButtonStyle } from "./Button"
import { Popup } from "./Popup"

const W = 600
const H = 560

export class AccountView {
    private popup: Popup
    private busy = false
    private status: Phaser.GameObjects.Text

    // `onDone` redraws the page behind after the player or their name changed.
    constructor(
        private scene: Scene,
        private online: Online,
        private onDone: () => void
    ) {
        this.show()
    }

    private show(): void {
        const profile = this.online.profile
        if (profile === null) this.showOffline()
        else if (profile.guest) this.showGuest()
        else this.showAccount(profile.name)
    }

    // A fresh pop-up with a title and a line of text; the status line sits near the bottom.
    private open(title: string, text: string): void {
        this.popup?.close()
        const { scene } = this
        const popup = (this.popup = new Popup(scene, W, H, 600))
        popup.add(scene.add.text(popup.cx, popup.top + 60, title, ink(36)).setOrigin(0.5))
        const style = body(20, { align: "center", wordWrap: { width: W - 110 } })
        popup.add(scene.add.text(popup.cx, popup.top + 140, text, style).setOrigin(0.5))
        this.status = popup.add(
            scene.add.text(popup.cx, popup.top + H - 60, "", style).setOrigin(0.5)
        )
    }

    private showOffline(): void {
        this.open("Account", OFFLINE_TEXT)
        this.button(300, "Try again", "green", async () => {
            if (await this.online.connect()) return () => this.show()
            return OFFLINE_TEXT
        })
    }

    private showGuest(): void {
        this.open(
            "Account",
            "You're playing as a guest. Add your email to keep your progress and get on the leaderboards."
        )
        const field = this.field(230, "Email", { type: "email", autocomplete: "email" })
        this.button(320, "Send code", "green", async () => {
            const email = field.value.trim()
            if (!/^\S+@\S+\.\S+$/.test(email)) return "Type your email address"
            const kind = await this.online.sendCode(email)
            if (kind === null) return "Couldn't send a code. Try again in a minute"
            return () => this.showCode(email, kind)
        })
    }

    private showCode(email: string, kind: CodeKind): void {
        this.open(
            "Check your email",
            kind === "email"
                ? `${email} already has an account. Signing in switches to it and leaves this guest's progress behind.`
                : `Type the code we sent to ${email}.`
        )
        const field = this.field(230, "Code", {
            inputMode: "numeric",
            autocomplete: "one-time-code"
        })
        this.button(320, "Confirm", "green", async () => {
            const code = field.value.trim()
            if (!/^\d{6,10}$/.test(code)) return "Type the code from the email"
            if (!(await this.online.verifyCode(email, code, kind))) {
                return "That code didn't work"
            }
            return this.online.profile?.name === null ? () => this.show() : this.finish
        })
        this.button(400, "Back", "neutral", async () => () => this.show())
    }

    private showAccount(name: string | null): void {
        this.open("Account", "Your name on the leaderboards:")
        const field = this.field(200, "Name", { maxLength: 16, value: name ?? "" })
        this.button(280, "Save name", "green", async () => {
            const result = await this.online.setName(field.value)
            return result === "ok" ? this.finish : nameResultText(result)
        })
        this.button(360, "Sign out", "neutral", async () => {
            await this.online.signOut()
            return this.finish
        })
        let sure = false
        const remove: Button = this.button(434, "Delete account", "neutral", async () => {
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

    // A button that does one thing at a time: `act` gives the status text to show, or what to
    // do next.
    private button(
        y: number,
        label: string,
        style: ButtonStyle,
        act: () => Promise<string | (() => void)>
    ): Button {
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
        return popup.addButton(
            this.scene,
            popup.cx,
            popup.top + y,
            320,
            62,
            label,
            () => void onClick(),
            { style, fontSize: 24 }
        )
    }

    // A real <input>, so typing, pasting and mobile keyboards work.
    private field(
        y: number,
        label: string,
        props: Partial<Omit<HTMLInputElement, "style">>
    ): HTMLInputElement {
        const field = document.createElement("input")
        Object.assign(field, { type: "text", placeholder: label, ...props })
        field.setAttribute("aria-label", label)
        Object.assign(field.style, {
            width: "420px",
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
        this.popup.add(this.scene.add.dom(this.popup.cx, this.popup.top + y, field))
        return field
    }
}
