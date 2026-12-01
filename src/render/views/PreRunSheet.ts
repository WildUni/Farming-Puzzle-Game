// The pre-run sheet (UI plan, section 2): a bottom sheet that slides up over the shaded hub when
// a playable mode is tapped, instead of starting the run straight away. Top to bottom: the
// mode's name and rules, the Classic | Standard switch, crop picks, the power-up slots, the seed
// field, a note on the run kind and Start.
// - Classic runs have power-ups and crop level bonuses. Standard runs (Standard Survival,
//   Standard Timed) have neither, and keep their own high scores. The title and rules follow
//   the switch.
// - Power-up slots: pre-loading power-ups needs the store, so in Classic a slot tap shows
//   "Coming soon"; in Standard the slots are greyed out.
// - Crop picks: every crop starts picked; tapping one toggles it. Orders only ask for the crops
//   brought, so at least one must stay picked.
// - The seed field is a real <input>: blank picks a random seed. A bad seed shows its error
//   under the field and starts nothing; Enter starts the run like Start does.
// The shade, the × and Esc close the sheet. See specs/ui.md.
import { GameObjects, Scene } from "phaser"
import type { CropTable, GameMode } from "../../sim/types"
import {
    COMING_SOON_TEXT,
    MAX_SEED,
    NO_CROPS_TEXT,
    SEED_PLACEHOLDER,
    cropName,
    modeName,
    modeRulesText,
    parseSeed,
    powerUpSlotsNote,
    runKindNote
} from "../format"
import { ART, COLORS, body, ink } from "../theme"
import { Slice, addIcon, cropIcon } from "../art"
import { Button } from "./Button"

const W = 720
const H = 1280
const DEPTH = 120
const TOP = 420 // the sheet's top edge
const POWER_UP_SLOTS = 3 // the wireframe's slot count; see the UI plan's open questions

type StartRun = (mode: GameMode, standard: boolean, seed: number, crops: string[]) => void

export class PreRunSheet {
    private scene: Scene
    private cropIds: string[]
    private onStart: StartRun
    private onToast: (text: string) => void
    private mode: GameMode = "survival"
    private standard = false
    private picked = new Set<string>()

    private shade: GameObjects.Rectangle
    private parts: { setVisible(v: boolean): unknown }[] = []
    private buttons: Button[] = []
    private title: GameObjects.Text
    private rules: GameObjects.Text
    private error: GameObjects.Text
    private classicButton: Button
    private standardButton: Button
    private slots: GameObjects.Image[] = []
    private slotsNote: GameObjects.Text
    private note: GameObjects.Text
    private cropButtons: Button[] = []
    private field: HTMLInputElement
    private fieldDom: GameObjects.DOMElement
    private isOpen = false

    constructor(scene: Scene, crops: CropTable, onStart: StartRun, onToast: (t: string) => void) {
        this.scene = scene
        this.cropIds = Object.keys(crops).sort()
        this.onStart = onStart
        this.onToast = onToast

        this.shade = scene.add
            .rectangle(0, 0, W, H, COLORS.shade, 0.45)
            .setOrigin(0)
            .setDepth(DEPTH)
            .setInteractive()
            .on("pointerdown", () => this.close())
        const sheet = new Slice(scene, "ui-sheet-top", W / 2, (TOP + H) / 2 + 10, W, H - TOP + 20)
        sheet.setDepth(DEPTH)
        const blocker = scene.add
            .zone(W / 2, (TOP + H) / 2, W, H - TOP)
            .setDepth(DEPTH)
            .setInteractive()
        const close = addIcon(scene, "ui-icon-close", W - 60, TOP + 56, 58)
            .setDepth(DEPTH + 2)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => this.close())
        this.title = this.text(48, TOP + 56, "", ink(40)).setOrigin(0, 0.5)
        this.rules = this.text(48, TOP + 126, "", body(19, { lineSpacing: 4 })).setOrigin(0, 0.5)
        this.parts.push(sheet, blocker, close)

        // Classic | Standard.
        const switchY = TOP + 212
        this.classicButton = this.button(
            W / 2 - 120,
            switchY,
            230,
            60,
            "Classic",
            () => this.setStandard(false),
            22
        )
        this.standardButton = this.button(
            W / 2 + 120,
            switchY,
            230,
            60,
            "Standard",
            () => this.setStandard(true),
            22
        )

        // Crop picks.
        const cropsY = TOP + 330
        this.text(48, cropsY - 54, "Crops to bring", ink(22)).setOrigin(0, 0.5)
        // Buttons narrow to fit when there are four crops.
        const step = Math.min(206, (W - 72) / this.cropIds.length)
        const narrow = step < 206
        this.cropButtons = this.cropIds.map((id, i) =>
            this.button(
                W / 2 + (i - (this.cropIds.length - 1) / 2) * step,
                cropsY,
                step - 14,
                70,
                cropName(crops[id]),
                () => this.toggleCrop(id),
                narrow ? 17 : 20,
                cropIcon(id),
                "neutral",
                narrow ? 38 : 48
            )
        )

        // Power-up slots: pre-loading needs the store, so a tap says so; greyed in Standard.
        const slotsY = TOP + 450
        this.text(48, slotsY, "Power-ups", ink(22)).setOrigin(0, 0.5)
        this.slotsNote = this.text(48, slotsY + 30, "", body(16)).setOrigin(0, 0.5)
        for (let i = 0; i < POWER_UP_SLOTS; i++) {
            const x = 340 + i * 96
            const slot = addIcon(scene, "ui-slot-empty", x, slotsY + 10, 72)
                .setDepth(DEPTH + 1)
                .setInteractive({ useHandCursor: true })
                .on("pointerdown", () => {
                    if (!this.standard) this.onToast(COMING_SOON_TEXT)
                })
            const plus = addIcon(scene, "ui-icon-plus", x, slotsY + 10, 30).setDepth(DEPTH + 2)
            this.slots.push(slot, plus)
            this.parts.push(slot, plus)
        }

        // Seed field.
        const seedY = TOP + 568
        this.text(48, seedY, "Seed", ink(22)).setOrigin(0, 0.5)
        this.parts.push(
            new Slice(scene, "ui-pill-parchment", W / 2 + 60, seedY, 400, 58)
                .setTint(0xf2dcae)
                .setDepth(DEPTH + 1)
        )
        this.field = this.makeSeedField()
        this.fieldDom = scene.add.dom(W / 2 + 60, seedY, this.field)
        this.error = this.text(W / 2, seedY + 52, "", body(17, { color: "#c0281e" }))
        this.error.setOrigin(0.5)

        this.note = this.text(W / 2, TOP + 680, "", body(18)).setOrigin(0.5)
        this.button(W / 2, TOP + 770, 360, 92, "Start", () => this.start(), 38, undefined, "green")

        scene.input.keyboard?.on("keydown-ESC", () => this.close())
        this.show(false)
    }

    get opened(): boolean {
        return this.isOpen
    }

    // Opens the sheet for `mode` (Classic, or Standard when `standard`), with every crop picked
    // and, when given, `seed` in the field (Play this seed, later).
    open(mode: GameMode, standard = false, seed = ""): void {
        this.mode = mode
        this.picked = new Set(this.cropIds)
        this.field.value = seed
        this.error.setText("")
        this.refreshCrops()
        this.show(true)
        this.setStandard(standard)
    }

    // Switches between a Classic and a Standard run: the title, rules, slots and note follow.
    private setStandard(standard: boolean): void {
        this.standard = standard
        this.title.setText(modeName(this.mode, standard))
        this.rules.setText(modeRulesText(this.mode, standard))
        this.classicButton.setSelected(!standard)
        this.standardButton.setSelected(standard)
        for (const slot of this.slots) slot.setAlpha(standard ? 0.45 : 1)
        this.slotsNote.setText(powerUpSlotsNote(standard))
        this.note.setText(runKindNote(standard))
    }

    close(): void {
        this.show(false)
    }

    private toggleCrop(id: string): void {
        if (this.picked.has(id)) this.picked.delete(id)
        else this.picked.add(id)
        this.error.setText("")
        this.refreshCrops()
    }

    private refreshCrops(): void {
        this.cropButtons.forEach((b, i) => b.setSelected(this.picked.has(this.cropIds[i])))
    }

    private start(): void {
        if (this.picked.size === 0) {
            this.error.setText(NO_CROPS_TEXT)
            return
        }
        const parsed = parseSeed(this.field.value)
        if (parsed === null) {
            this.error.setText(`Seed must be a whole number from 0 to ${MAX_SEED}`)
            return
        }
        const seed = parsed ?? Math.floor(Math.random() * (MAX_SEED + 1))
        const crops = this.cropIds.filter((id) => this.picked.has(id))
        this.show(false)
        this.onStart(this.mode, this.standard, seed, crops)
    }

    private show(visible: boolean): void {
        this.isOpen = visible
        this.shade.setVisible(visible)
        this.shade.input!.enabled = visible
        for (const part of this.parts) part.setVisible(visible)
        for (const b of this.buttons) b.setVisible(visible)
        this.fieldDom.setVisible(visible)
        if (!visible) this.field.blur()
    }

    // A real <input> so typing, pasting and mobile keyboards work; Enter starts the run.
    private makeSeedField(): HTMLInputElement {
        const field = document.createElement("input")
        field.type = "text"
        field.inputMode = "numeric"
        field.placeholder = SEED_PLACEHOLDER
        field.maxLength = String(MAX_SEED).length
        field.setAttribute("aria-label", "Seed")
        Object.assign(field.style, {
            width: "360px",
            height: "44px",
            boxSizing: "border-box",
            padding: "0 4px",
            fontSize: "24px",
            fontFamily: "Arial Black, Arial",
            border: "none",
            outline: "none",
            background: "transparent",
            color: ART.ink
        })
        field.addEventListener("keydown", (e) => {
            if (e.key === "Enter") this.start()
        })
        return field
    }

    private text(
        x: number,
        y: number,
        text: string,
        style: Phaser.Types.GameObjects.Text.TextStyle
    ): GameObjects.Text {
        const t = this.scene.add.text(x, y, text, style).setDepth(DEPTH + 1)
        this.parts.push(t)
        return t
    }

    private button(
        x: number,
        y: number,
        w: number,
        h: number,
        label: string,
        onClick: () => void,
        fontSize: number,
        icon?: string,
        style: "green" | "neutral" = "neutral",
        iconSize = 48
    ): Button {
        const b = new Button(this.scene, x, y, w, h, label, onClick, {
            style,
            fontSize,
            icon,
            iconSize: icon === undefined ? undefined : iconSize,
            depth: DEPTH + 1
        })
        this.buttons.push(b)
        return b
    }
}
