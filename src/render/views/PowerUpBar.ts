// The power-up tab on the left edge of the board: one round slot per power-up slot, top to
// bottom, each showing the held power-up's badge (or an empty dashed slot). Hidden when
// power-ups are off. Reports clicks by slot index. Pointing at a slot, or aiming one, shows its
// name and what it does (powerUpButtonText) on the line under the board; otherwise that line
// lists the running effects. A finger can't point without pressing, so on a touch screen a slot is
// used on a quick tap's release, and holding it only shows the text.
import { GameObjects, Input, Scene } from "phaser"
import type { GameState } from "../../sim/types"
import { modifiersFor } from "../../sim/upgrades"
import { POWER_UPS, canUsePowerUp, powerUpTargets } from "../../sim/powerups"
import { activeEffectText, powerUpButtonText, scarecrowText, shownEffects } from "../format"
import { ART, light } from "../theme"
import { Slice, addIcon, fitIcon, powerUpIcon } from "../art"
import { PLAY } from "./layout"

const SLOT = 66
const SLOT_GAP = 12
const HEADER = 50
const TAB_X = PLAY.sideTabW / 2 - 6
const SLOT_X = TAB_X + 6 // the visible middle of the tab

// A touch held this long only reads the slot's text; a shorter one uses the power-up.
const HOLD_MS = 300

type Slot = {
    icon: GameObjects.Image
    ring: GameObjects.Graphics
    zone: GameObjects.Zone
    enabled: boolean
    text: string // powerUpButtonText, or "" for an empty slot
}

export class PowerUpBar {
    private scene: Scene
    private onClick: (slot: number) => void
    private tab: Slice
    private header: GameObjects.Image
    private slots: Slot[] = []
    private hovered: number | null = null
    private touched: number | null = null // the slot a finger went down on and hasn't left
    private choosing: number | null = null
    private effects: GameObjects.Text
    private effectsLine = ""

    constructor(scene: Scene, onClick: (slot: number) => void) {
        this.scene = scene
        this.onClick = onClick
        this.tab = new Slice(scene, "ui-side-tab-left", TAB_X, PLAY.sideTop, PLAY.sideTabW, 200)
        this.header = addIcon(scene, "ui-icon-powerups", SLOT_X, PLAY.sideTop + 30, 42)
        this.effects = scene.add
            .text(PLAY.width / 2, PLAY.effectsY, "", light(20, "#3b2410", { align: "center" }))
            .setOrigin(0.5)
            .setDepth(30)
    }

    // `choosing` is the slot whose target is being picked, or null.
    update(state: GameState, choosing: number | null): void {
        const visible = state.allowPowerUps
        // Pre-loaded power-ups can fill past the slot count; each held one gets a slot.
        const count = Math.max(modifiersFor(state.upgrades).powerUpSlots, state.powerUps.length)
        if (this.slots.length !== count) this.build(count)
        this.choosing = choosing
        this.tab.setVisible(visible)
        this.header.setVisible(visible)

        this.slots.forEach((slot, i) => {
            for (const part of [slot.icon, slot.ring]) part.setVisible(visible)
            slot.zone.input!.enabled = visible
            if (!visible) return
            const id = state.powerUps[i]
            if (id === undefined) {
                slot.enabled = false
                slot.text = ""
                fitIcon(slot.icon, "ui-slot-empty", SLOT)
            } else {
                const def = POWER_UPS.powerUps[id]
                slot.text = powerUpButtonText(def, state.upgrades)
                const targets = def.target !== null ? powerUpTargets(state, i) : []
                slot.enabled =
                    def.target !== null
                        ? targets.some((t) => canUsePowerUp(state, i, t))
                        : canUsePowerUp(state, i, null)
                fitIcon(slot.icon, powerUpIcon(id), SLOT)
            }
            slot.icon.setAlpha(id === undefined || slot.enabled ? 1 : 0.45)
            slot.ring.setVisible(i === choosing)
            slot.zone.input!.cursor = slot.enabled ? "pointer" : "default"
        })

        const lines = shownEffects(state).map((a) => activeEffectText(a, state.tick))
        const scarecrow = scarecrowText(state)
        if (scarecrow !== null) lines.push(scarecrow)
        // Shown even with power-ups off, since Scarecrow is an event.
        this.effectsLine = lines.join("   ")
        this.refreshCaption()
    }

    // The aimed or pointed-at slot's text, else the running effects.
    private refreshCaption(): void {
        const shown = this.choosing ?? this.hovered
        const text = shown === null ? "" : (this.slots[shown]?.text ?? "")
        const caption = text === "" ? this.effectsLine : text.replace("\n", ": ")
        this.effects.setText(caption).setVisible(caption !== "")
        this.effects.setColor(text === "" ? ART.cream : "#fff2a8")
    }

    // Lays out `count` slots down the tab. Rebuilt when the count changes.
    private build(count: number): void {
        this.slots.forEach((s) => {
            s.icon.destroy()
            s.ring.destroy()
            s.zone.destroy()
        })
        const height = HEADER + count * (SLOT + SLOT_GAP) + 20
        this.tab.resize(PLAY.sideTabW, height).setY(PLAY.sideTop + height / 2)
        this.header.setY(PLAY.sideTop + 30)
        this.slots = Array.from({ length: count }, (_, i) => {
            const x = SLOT_X
            const y = PLAY.sideTop + HEADER + 8 + i * (SLOT + SLOT_GAP) + SLOT / 2
            const slot: Slot = {
                enabled: false,
                text: "",
                icon: addIcon(this.scene, "ui-slot-empty", x, y, SLOT),
                ring: this.scene.add
                    .graphics()
                    .lineStyle(5, ART.yellow, 1)
                    .strokeCircle(x, y, SLOT / 2 + 4),
                zone: this.scene.add.zone(x, y, SLOT + 8, SLOT + 8).setInteractive()
            }
            slot.zone
                .on("pointerover", () => {
                    this.hovered = i
                    this.refreshCaption()
                })
                .on("pointerout", () => {
                    if (this.hovered === i) this.hovered = null
                    if (this.touched === i) this.touched = null
                    this.refreshCaption()
                })
                .on("pointerdown", (pointer: Input.Pointer) => {
                    if (pointer.wasTouch) this.touched = i
                    else if (slot.enabled) this.onClick(i)
                })
                .on("pointerup", (pointer: Input.Pointer) => {
                    const tapped = this.touched === i && pointer.getDuration() < HOLD_MS
                    this.touched = null
                    if (pointer.wasTouch) {
                        // A lifted finger points at nothing.
                        this.hovered = null
                        this.refreshCaption()
                    }
                    if (tapped && slot.enabled) this.onClick(i)
                })
            return slot
        })
    }
}
