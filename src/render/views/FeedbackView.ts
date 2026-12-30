// The feedback pop-up: a box to write in and Send. The text stays put when it couldn't be sent.
// See specs/ui.md, "Landing page".
import type { Scene } from "phaser"
import { MAX_FEEDBACK } from "../../app/online"
import { FEEDBACK_GUEST_TEXT, feedbackResultText } from "../format"
import { online } from "../online"
import { ART, body, ink } from "../theme"
import { W, addField } from "../wide"
import { Popup } from "./Popup"

function makeBox(): HTMLTextAreaElement {
    const box = document.createElement("textarea")
    box.maxLength = MAX_FEEDBACK
    box.placeholder = "What's on your mind?"
    box.setAttribute("aria-label", "Your feedback")
    Object.assign(box.style, {
        width: "570px",
        height: "270px",
        boxSizing: "border-box",
        padding: "12px 14px",
        resize: "none",
        fontSize: "24px",
        fontFamily: "Arial",
        border: "3px solid #8b5a2b",
        borderRadius: "12px",
        background: "#fff8e6",
        color: ART.ink
    })
    return box
}

function openFeedback(scene: Scene): void {
    const h = 640
    const popup = new Popup(scene, W, h)
    const { cx, top } = popup
    const style = body(21, { align: "center", wordWrap: { width: W - 110 } })
    popup.add(scene.add.text(cx, top + 66, "Feedback", ink(36)).setOrigin(0.5))
    const box = makeBox()
    popup.add(addField(scene, cx, top + 250, box))
    const note = online?.status === "signed-out" ? FEEDBACK_GUEST_TEXT : ""
    const status = popup.add(scene.add.text(cx, top + 432, note, style).setOrigin(0.5))

    const send = popup.addButton(scene, cx, top + 530, 320, 80, "Send", () => void submit(), {
        style: "green",
        fontSize: 30
    })
    const submit = async () => {
        const text = box.value.trim()
        if (text === "") {
            status.setText(feedbackResultText("empty"))
            return
        }
        send.setEnabled(false)
        status.setText("Sending...")
        const result = (await online?.sendFeedback(text)) ?? "offline"
        if (!popup.isOpen) return
        if (result === "ok") {
            popup.clear()
            popup.add(
                scene.add
                    .text(cx, top + h / 2 - 40, feedbackResultText("ok"), {
                        ...ink(30),
                        align: "center",
                        wordWrap: { width: W - 130 }
                    })
                    .setOrigin(0.5)
            )
            popup.addButton(scene, cx, top + 530, 320, 80, "Close", () => popup.close(), {
                style: "neutral",
                fontSize: 30
            })
            return
        }
        send.setEnabled(true)
        status.setText(feedbackResultText(result))
    }
}

export { openFeedback }
