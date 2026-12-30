// The pre-run sheet (UI plan, section 2): a bottom sheet that slides up over the shaded hub when
// a playable mode is tapped, instead of starting the run straight away. Top to bottom: the
// mode's name and rules, the Classic | Standard switch, the crops brought, the power-up slots,
// the seed field, a note on the run kind and Start.
// - Classic runs have power-ups and crop level bonuses. Standard runs (Standard Survival,
//   Standard Timed) have neither, and keep their own high scores. The title and rules follow
//   the switch.
// - Crops: a run brings exactly 3 (CROPS_TO_BRING; every crop when there are fewer). The sheet
//   shows the 3 brought; Change (or a tap on them) opens the crop page, a list of every crop
//   where 3 are picked.
// - Power-ups: 3 slots. In Classic a slot tap opens the power-up page for that slot: the
//   power-ups owned (OWNED_POWER_UPS) that drop in this mode, and Remove when the slot is
//   filled. In Standard the slots are greyed out. Start brings the filled slots in order.
// - The seed field is a real <input>: blank picks a random seed. A bad seed shows its error
//   under the field and starts nothing; Enter starts the run like Start does.
// The shade, the × and Esc close the sheet (Esc closes an open pick page first). See
// specs/ui.md.
import { GameObjects, Scene } from "phaser"
import type { CropTable, GameMode, PowerUpDef } from "../../sim/types"
import { MAX_START_POWER_UPS } from "../../sim/main"
import { POWER_UPS } from "../../sim/powerups"
import {
    CROPS_FULL_TEXT,
    MAX_SEED,
    NO_POWER_UPS_TEXT,
    SEED_PLACEHOLDER,
    cropName,
    cropPickText,
    cropStatsText,
    cropsNeeded,
    defaultCropPicks,
    modeName,
    modeRulesText,
    parseSeed,
    powerUpButtonText,
    powerUpOwnedText,
    powerUpSlotsNote,
    powerUpsLeft,
    runKindNote,
    toggleCropPick
} from "../format"
import { OWNED_POWER_UPS } from "../placeholders"
import { ART, COLORS, body, ink } from "../theme"
import { Slice, addIcon, cropIcon, fitIcon, powerUpIcon } from "../art"
import { addField } from "../wide"
import { Button } from "./Button"
import { PickPage } from "./PickPage"
import type { PickRow } from "./PickPage"

const W = 720
const H = 1280
const DEPTH = 120
const TOP = 420 // the sheet's top edge
const CROP_ICON = 56
const SLOT = 72

type StartRun = (
    mode: GameMode,
    standard: boolean,
    seed: number | null, // null when none was typed
    crops: string[],
    powerUps: string[]
) => void

export class PreRunSheet {
    private scene: Scene
    private crops: CropTable
    private cropIds: string[]
    private onStart: StartRun
    private mode: GameMode = "survival"
    private standard = false
    private picked: string[] // the crops brought, in crop table order
    private slotIds: (string | null)[] = Array.from({ length: MAX_START_POWER_UPS }, () => null)

    private shade: GameObjects.Rectangle
    private parts: { setVisible(v: boolean): unknown }[] = []
    private buttons: Button[] = []
    private title: GameObjects.Text
    private rules: GameObjects.Text
    private error: GameObjects.Text
    private classicButton: Button
    private standardButton: Button
    private cropIcons: GameObjects.Image[] = []
    private cropNames: GameObjects.Text[] = []
    private slots: { frame: GameObjects.Image; icon: GameObjects.Image }[] = []
    private slotsNote: GameObjects.Text
    private note: GameObjects.Text
    private field: HTMLInputElement
    private fieldDom: GameObjects.DOMElement
    private page: PickPage
    private isOpen = false

    constructor(
        scene: Scene,
        crops: CropTable,
        onStart: StartRun,
        last: { crops?: string[] | null; powerUps?: string[] } = {}
    ) {
        this.scene = scene
        this.crops = crops
        this.cropIds = Object.keys(crops)
        this.onStart = onStart
        this.picked = defaultCropPicks(this.cropIds, last.crops ?? null)
        ;(last.powerUps ?? []).slice(0, MAX_START_POWER_UPS).forEach((id, i) => {
            this.slotIds[i] = id
        })
        this.page = new PickPage(scene, DEPTH + 10, () => this.fieldDom.setVisible(this.isOpen))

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
        this.classicButton = this.button(W / 2 - 120, switchY, 230, 60, "Classic", () =>
            this.setStandard(false)
        )
        this.standardButton = this.button(W / 2 + 120, switchY, 230, 60, "Standard", () =>
            this.setStandard(true)
        )

        // The crops brought, and Change: the crop page.
        const cropsY = TOP + 340
        this.text(48, cropsY - 50, "Crops to bring", ink(22)).setOrigin(0, 0.5)
        const cropsZone = scene.add
            .zone(48, cropsY, 470, 70)
            .setOrigin(0, 0.5)
            .setDepth(DEPTH + 1)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => this.openCropPage())
        this.parts.push(cropsZone)
        for (let i = 0; i < cropsNeeded(this.cropIds.length); i++) {
            const x = 48 + i * 156
            const icon = addIcon(scene, "ui-slot-empty", x + CROP_ICON / 2, cropsY, CROP_ICON)
            icon.setDepth(DEPTH + 1)
            const name = this.text(x + CROP_ICON + 6, cropsY, "", ink(19)).setOrigin(0, 0.5)
            this.cropIcons.push(icon)
            this.cropNames.push(name)
            this.parts.push(icon)
        }
        this.button(W - 120, cropsY, 150, 58, "Change", () => this.openCropPage(), "blue")

        // Power-up slots: each opens the power-up page; greyed out in Standard.
        const slotsY = TOP + 455
        this.text(48, slotsY - 12, "Power-ups", ink(22)).setOrigin(0, 0.5)
        this.slotsNote = this.text(48, slotsY + 20, "", body(16)).setOrigin(0, 0.5)
        for (let i = 0; i < MAX_START_POWER_UPS; i++) {
            const x = 380 + i * 96
            const frame = addIcon(scene, "ui-slot-empty", x, slotsY, SLOT)
                .setDepth(DEPTH + 1)
                .setInteractive({ useHandCursor: true })
                .on("pointerdown", () => {
                    if (!this.standard) this.openPowerUpPage(i)
                })
            const icon = addIcon(scene, "ui-icon-plus", x, slotsY, 30).setDepth(DEPTH + 2)
            this.slots.push({ frame, icon })
            this.parts.push(frame, icon)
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
        this.fieldDom = addField(scene, W / 2 + 60, seedY, this.field)
        this.error = this.text(W / 2, seedY + 52, "", body(17, { color: "#c0281e" }))
        this.error.setOrigin(0.5)

        this.note = this.text(W / 2, TOP + 680, "", body(18)).setOrigin(0.5)
        this.button(W / 2, TOP + 770, 360, 92, "Start", () => this.start(), "green", 38)

        scene.input.keyboard?.on("keydown-ESC", () => {
            if (!this.page.opened) this.close()
        })
        this.show(false)
    }

    get opened(): boolean {
        return this.isOpen
    }

    // Opens the sheet for `mode` (Classic, or Standard when `standard`), with the last picks
    // and, when given, `seed` in the field (Play this seed, later).
    open(mode: GameMode, standard = false, seed = ""): void {
        this.mode = mode
        this.field.value = seed
        this.error.setText("")
        this.refreshCrops()
        this.show(true)
        this.setStandard(standard)
    }

    close(): void {
        this.page.close()
        this.show(false)
    }

    // Switches between a Classic and a Standard run: the title, rules, slots and note follow.
    private setStandard(standard: boolean): void {
        this.standard = standard
        this.title.setText(modeName(this.mode, standard))
        this.rules.setText(modeRulesText(this.mode, standard))
        this.classicButton.setSelected(!standard)
        this.standardButton.setSelected(standard)
        this.slotsNote.setText(powerUpSlotsNote(standard))
        this.note.setText(runKindNote(standard))
        this.refreshSlots()
    }

    private refreshCrops(): void {
        this.cropIcons.forEach((icon, i) => {
            const id = this.picked[i]
            fitIcon(icon, id === undefined ? "ui-slot-empty" : cropIcon(id), CROP_ICON)
            this.cropNames[i].setText(id === undefined ? "" : cropName(this.crops[id]))
        })
    }

    // A filled slot shows the power-up's badge; an empty one the + on a dashed slot. Slots
    // whose power-up doesn't drop in this mode are emptied.
    private refreshSlots(): void {
        const usable = new Set(this.powerUpChoices().map((d) => d.id))
        this.slotIds = this.slotIds.map((id) => (id !== null && usable.has(id) ? id : null))
        this.slots.forEach(({ frame, icon }, i) => {
            const id = this.slotIds[i]
            if (id === null) {
                fitIcon(frame, "ui-slot-empty", SLOT)
                fitIcon(icon, "ui-icon-plus", 30).setVisible(this.isOpen)
            } else {
                fitIcon(frame, powerUpIcon(id), SLOT)
                icon.setVisible(false)
            }
            frame.setAlpha(this.standard ? 0.45 : 1)
            icon.setAlpha(this.standard ? 0.45 : 1)
            frame.input!.cursor = this.standard ? "default" : "pointer"
        })
    }

    // ------------------------------------------------------------------------------------------
    // Pick pages

    // Every crop, CROPS_TO_BRING to pick. Done keeps the picks once the set is full; the ×
    // drops the changes.
    private openCropPage(): void {
        let picks = [...this.picked]
        const needed = cropsNeeded(this.cropIds.length)
        const draw = (full = false) => {
            const rows: PickRow[] = this.cropIds.map((id) => {
                const on = picks.includes(id)
                const crop = this.crops[id]
                return {
                    icon: cropIcon(id),
                    title: cropName(crop),
                    detail: cropPickDetail(crop),
                    button: on ? "Picked" : "Pick",
                    style: on ? "yellow" : "neutral",
                    enabled: true,
                    onTap: () => {
                        const next = toggleCropPick(this.cropIds, picks, id)
                        if (next === null) return draw(true)
                        picks = next
                        draw()
                    }
                }
            })
            this.page.setRows(rows)
            const ready = picks.length === needed
            this.page.setFooter(
                full ? CROPS_FULL_TEXT : cropPickText(picks.length, needed),
                ready,
                full ? "#c0281e" : undefined
            )
        }
        this.openPage(
            "Crops to bring",
            `Pick ${needed}: orders only ask for the crops you bring`,
            () => {
                this.picked = picks
                this.refreshCrops()
                this.page.close()
            }
        )
        draw()
    }

    // The power-ups that can go in `slot`: Remove first when it holds one, then each owned
    // power-up that drops in this mode. Picking one (or Remove) fills the slot and closes.
    private openPowerUpPage(slot: number): void {
        const current = this.slotIds[slot]
        const set = (id: string | null) => {
            this.slotIds[slot] = id
            this.refreshSlots()
            this.page.close()
        }
        const rows: PickRow[] = []
        if (current !== null) {
            rows.push({
                icon: "ui-slot-empty",
                title: "Empty slot",
                detail: `Take ${POWER_UPS.powerUps[current].name} out of this slot`,
                button: "Remove",
                style: "red",
                enabled: true,
                onTap: () => set(null)
            })
        }
        for (const def of this.powerUpChoices()) {
            const owned = OWNED_POWER_UPS[def.id] ?? 0
            const left = powerUpsLeft(OWNED_POWER_UPS, this.slotIds, def.id, slot)
            const here = def.id === current
            const [, text] = powerUpButtonText(def, []).split("\n")
            rows.push({
                icon: powerUpIcon(def.id),
                title: def.name,
                detail: `${text}\n${powerUpOwnedText(owned, left)}`,
                button: here ? "In slot" : left > 0 ? "Pick" : "None left",
                style: here ? "yellow" : "green",
                enabled: here || left > 0,
                onTap: () => set(def.id)
            })
        }
        this.openPage(
            "Power-ups",
            `Slot ${slot + 1} of ${MAX_START_POWER_UPS} · held from the start of the run`
        )
        this.page.setRows(rows, NO_POWER_UPS_TEXT)
        this.page.setFooter("")
    }

    // Opens a pick page, hiding the seed field under it.
    private openPage(title: string, subtitle: string, onDone?: () => void): void {
        this.page.open(title, subtitle, onDone)
        this.fieldDom.setVisible(false)
        this.field.blur()
    }

    // Owned power-ups that drop in this mode, by name.
    private powerUpChoices(): PowerUpDef[] {
        return Object.values(POWER_UPS.powerUps)
            .filter((d) => d.modes.includes(this.mode) && (OWNED_POWER_UPS[d.id] ?? 0) > 0)
            .sort((a, b) => a.name.localeCompare(b.name))
    }

    // ------------------------------------------------------------------------------------------

    private start(): void {
        if (this.picked.length !== cropsNeeded(this.cropIds.length)) {
            this.openCropPage()
            return
        }
        const parsed = parseSeed(this.field.value)
        if (parsed === null) {
            this.error.setText(`Seed must be a whole number from 0 to ${MAX_SEED}`)
            return
        }
        const powerUps = this.standard ? [] : this.slotIds.filter((id): id is string => id !== null)
        this.show(false)
        this.onStart(this.mode, this.standard, parsed ?? null, [...this.picked], powerUps)
    }

    private show(visible: boolean): void {
        this.isOpen = visible
        this.shade.setVisible(visible)
        this.shade.input!.enabled = visible
        for (const part of this.parts) part.setVisible(visible)
        for (const b of this.buttons) b.setVisible(visible)
        this.fieldDom.setVisible(visible)
        if (!visible) this.field.blur()
        else this.refreshSlots()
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
        style: "green" | "neutral" | "blue" = "neutral",
        fontSize = 22
    ): Button {
        const b = new Button(this.scene, x, y, w, h, label, onClick, {
            style,
            fontSize,
            depth: DEPTH + 1
        })
        this.buttons.push(b)
        return b
    }
}

// A crop's row on the crop page: grow time and yield, then its value.
function cropPickDetail(crop: CropTable[string]): string {
    const [grows, crops, value] = cropStatsText(crop)
    return `${grows} · ${crops}
${value}`
}
