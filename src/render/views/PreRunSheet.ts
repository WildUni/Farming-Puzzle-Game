// The pre-run sheet (UI plan, section 2): a bottom sheet that slides up over the shaded hub when
// a playable mode is tapped, instead of starting the run straight away. Top to bottom: the
// mode's name and rules, the Buffed | Classic switch, the crops brought, the power-up slots,
// the seed field, a note on the run kind and Start.
// - Buffed runs have power-ups and crop level bonuses. Classic runs (Classic Survival,
//   Classic Timed) have neither, and keep their own high scores. The title and rules follow
//   the switch.
// - Crops: a run brings exactly 3 (CROPS_TO_BRING; every crop when there are fewer). The sheet
//   shows the 3 brought; Change (or a tap on them) opens the crop page, a list of every crop
//   where 3 are picked.
// - Power-ups: 3 slots. In Buffed a slot tap opens the power-up page for that slot: the
//   power-ups owned (OWNED_POWER_UPS) that drop in this mode, and Remove when the slot is
//   filled. In Classic the slots are greyed out. Start brings the filled slots in order.
// - The seed field is a real <input>: blank picks a random seed. A bad seed shows its error
//   under the field and starts nothing; Enter starts the run like Start does.
// The shade, the × and Esc close the sheet (Esc closes an open pick page first). In landscape it
// isn't a sheet but a board beside the mode cards (WIDE), always open. See specs/ui.md.
import { GameObjects, Scene } from "phaser"
import type { CropTable, GameMode, PowerUpDef } from "../../sim/types"
import { MAX_START_POWER_UPS } from "../../sim/main"
import { POWER_UPS } from "../../sim/powerups"
import {
    CROPS_FULL_TEXT,
    CUSTOM_SEED_NOTE,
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
import { ART, body, ink } from "../theme"
import { Slice, addIcon, cropIcon, fitIcon, powerUpIcon } from "../art"
import { addField, isWide } from "../wide"
import { Button } from "./Button"
import { addShade, shadesUp } from "./shade"
import { riseIn } from "./slide"
import { PickPage } from "./PickPage"
import type { PickRow } from "./PickPage"

const W = 720
const H = 1280
const DEPTH = 120
const PAGE_DEPTH = 130 // the pick pages

// Where everything goes on the page's 720 x 1280. Landscape reaches past its sides.
type At = { x: number; y: number }
type SheetLayout = {
    box: { left: number; top: number; w: number; h: number }
    close: At | null // null: it can't be closed
    title: At
    rules: At
    switchAt: At // between Buffed and Classic
    cropsLabel: At
    crops: At & { step: number; size: number; font: number; under: boolean } // first icon's centre; names under or beside
    change: At
    slotsLabel: At
    slots: At & { step: number; size: number } // the first slot
    seedLabel: At
    seed: At
    note: At
    start: At
}

const TOP = 420 // the sheet's top edge
const PORTRAIT: SheetLayout = {
    box: { left: 0, top: TOP, w: W, h: H - TOP },
    close: { x: W - 60, y: TOP + 56 },
    title: { x: 48, y: TOP + 56 },
    rules: { x: 48, y: TOP + 126 },
    switchAt: { x: W / 2, y: TOP + 212 },
    cropsLabel: { x: 48, y: TOP + 290 },
    crops: { x: 76, y: TOP + 340, step: 156, size: 56, font: 19, under: false },
    change: { x: W - 120, y: TOP + 340 },
    slotsLabel: { x: 48, y: TOP + 443 },
    slots: { x: 380, y: TOP + 455, step: 96, size: 72 },
    seedLabel: { x: 48, y: TOP + 568 },
    seed: { x: W / 2 + 60, y: TOP + 568 },
    note: { x: W / 2, y: TOP + 680 },
    start: { x: W / 2, y: TOP + 770 }
}

const WIDE: SheetLayout = {
    box: { left: 285, top: 146, w: 910, h: 1068 },
    close: null,
    title: { x: 350, y: 220 },
    rules: { x: 350, y: 296 },
    switchAt: { x: 740, y: 396 },
    cropsLabel: { x: 350, y: 496 },
    change: { x: 1055, y: 496 },
    crops: { x: 480, y: 598, step: 260, size: 112, font: 24, under: true },
    slotsLabel: { x: 350, y: 760 },
    slots: { x: 790, y: 776, step: 130, size: 96 },
    seedLabel: { x: 350, y: 896 },
    seed: { x: 920, y: 896 },
    note: { x: 740, y: 1000 },
    start: { x: 740, y: 1096 }
}

// What the hub hands the sheet: every crop, what Start does, and the last run's picks.
type PreRunSetup = {
    crops: CropTable
    onStart: StartRun
    last: Partial<Picks>
}

// What is picked on the sheet, kept from page to page and run to run.
type Picks = { standard: boolean; crops: string[] | null; powerUps: string[] }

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

    private shade: GameObjects.Rectangle | null = null // null on a board that is always open
    private depth: number
    private parts: { setVisible(v: boolean): unknown }[] = []
    private buttons: Button[] = []
    private title: GameObjects.Text
    private rules: GameObjects.Text
    private error: GameObjects.Text
    private buffedButton: Button
    private classicButton: Button
    private cropIcons: GameObjects.Image[] = []
    private cropNames: GameObjects.Text[] = []
    private slots: { frame: GameObjects.Image; icon: GameObjects.Image }[] = []
    private slotsNote: GameObjects.Text
    private note: GameObjects.Text
    private field: HTMLInputElement
    private fieldDom: GameObjects.DOMElement
    private page: PickPage
    private isOpen = false
    private at: SheetLayout

    constructor(scene: Scene, { crops, onStart, last }: PreRunSetup) {
        this.scene = scene
        const docked = isWide()
        this.at = docked ? WIDE : PORTRAIT
        const depth = (this.depth = docked ? 0 : DEPTH) // pop-ups cover a docked one
        const { at } = this
        const { left, top, w, h } = at.box
        this.crops = crops
        this.cropIds = Object.keys(crops)
        this.onStart = onStart
        this.standard = last.standard ?? false
        this.picked = defaultCropPicks(this.cropIds, last.crops ?? null)
        ;(last.powerUps ?? []).slice(0, MAX_START_POWER_UPS).forEach((id, i) => {
            this.slotIds[i] = id
        })
        this.page = new PickPage(scene, PAGE_DEPTH, () => this.fieldDom.setVisible(this.isOpen))

        if (!docked) this.shade = addShade(scene, DEPTH).on("pointerdown", () => this.close())
        // The portrait sheet runs off the bottom of the screen.
        const [cx, cy] = [left + w / 2, top + h / 2]
        const sheet = docked
            ? new Slice(scene, "ui-frame", cx, cy, w, h, 0.32)
            : new Slice(scene, "ui-sheet-top", cx, cy + 10, w, h + 20)
        sheet.setDepth(depth)
        const blocker = scene.add.zone(cx, cy, w, h).setDepth(depth).setInteractive()
        this.title = this.text(at.title.x, at.title.y, "", ink(40)).setOrigin(0, 0.5)
        this.rules = this.text(at.rules.x, at.rules.y, "", body(19, { lineSpacing: 4 })).setOrigin(
            0,
            0.5
        )
        this.parts.push(sheet, blocker)
        if (at.close !== null) {
            const close = addIcon(scene, "ui-icon-close", at.close.x, at.close.y, 58)
                .setDepth(depth + 2)
                .setInteractive({ useHandCursor: true })
                .on("pointerdown", () => this.close())
            this.parts.push(close)
        }

        // Buffed | Classic.
        const { x: switchX, y: switchY } = at.switchAt
        this.buffedButton = this.button(switchX - 120, switchY, 230, 60, "Buffed", () =>
            this.setStandard(false)
        )
        this.classicButton = this.button(switchX + 120, switchY, 230, 60, "Classic", () =>
            this.setStandard(true)
        )

        // The crops brought, and Change: the crop page.
        const { x: cropsX, y: cropsY, step, size, font, under } = at.crops
        this.text(at.cropsLabel.x, at.cropsLabel.y, "Crops to bring", ink(22)).setOrigin(0, 0.5)
        const cropsZone = scene.add
            .zone(
                cropsX - step / 2 + (under ? 0 : 50),
                cropsY - size / 2,
                3 * step,
                size + (under ? 40 : 14)
            )
            .setOrigin(0)
            .setDepth(depth + 1)
            .setInteractive({ useHandCursor: true })
            .on("pointerdown", () => this.openCropPage())
        this.parts.push(cropsZone)
        for (let i = 0; i < cropsNeeded(this.cropIds.length); i++) {
            const x = cropsX + i * step
            const icon = addIcon(scene, "ui-slot-empty", x, cropsY, size)
            icon.setDepth(depth + 1)
            const name = under
                ? this.text(x, cropsY + size / 2 + 20, "", ink(font)).setOrigin(0.5)
                : this.text(x + size / 2 + 6, cropsY, "", ink(font)).setOrigin(0, 0.5)
            this.cropIcons.push(icon)
            this.cropNames.push(name)
            this.parts.push(icon)
        }
        this.button(at.change.x, at.change.y, 150, 58, "Change", () => this.openCropPage(), "blue")

        // Power-up slots: each opens the power-up page; greyed out in Classic.
        const { x: labelX, y: labelY } = at.slotsLabel
        this.text(labelX, labelY, "Power-ups", ink(22)).setOrigin(0, 0.5)
        this.slotsNote = this.text(labelX, labelY + 32, "", body(16)).setOrigin(0, 0.5)
        for (let i = 0; i < MAX_START_POWER_UPS; i++) {
            const x = at.slots.x + i * at.slots.step
            const frame = addIcon(scene, "ui-slot-empty", x, at.slots.y, at.slots.size)
                .setDepth(depth + 1)
                .setInteractive({ useHandCursor: true })
                .on("pointerdown", () => {
                    if (!this.standard) this.openPowerUpPage(i)
                })
            const icon = addIcon(scene, "ui-icon-plus", x, at.slots.y, 30).setDepth(depth + 2)
            this.slots.push({ frame, icon })
            this.parts.push(frame, icon)
        }

        // Seed field.
        const { x: seedX, y: seedY } = at.seed
        this.text(at.seedLabel.x, at.seedLabel.y, "Seed", ink(22)).setOrigin(0, 0.5)
        this.parts.push(
            new Slice(scene, "ui-pill-parchment", seedX, seedY, 400, 58)
                .setTint(0xf2dcae)
                .setDepth(depth + 1)
        )
        this.field = this.makeSeedField()
        this.field.addEventListener("input", () => this.showNote())
        this.fieldDom = addField(scene, seedX, seedY, this.field)
        this.error = this.text(seedX - 60, seedY + 52, "", body(17, { color: "#c0281e" }))
        this.error.setOrigin(0.5)

        this.note = this.text(at.note.x, at.note.y, "", body(18)).setOrigin(0.5)
        this.button(at.start.x, at.start.y, 360, 92, "Start", () => this.start(), "green", 38)

        if (docked) {
            // An HTML field draws over the canvas, so it goes while a pop-up is over it.
            const check = () => this.fieldDom.setVisible(shadesUp().shades.length === 0)
            scene.events.on("update", check)
            scene.events.once("shutdown", () => scene.events.off("update", check))
        } else {
            scene.input.keyboard?.on("keydown-ESC", () => {
                if (!this.page.opened) this.close()
            })
        }
        this.show(false)
    }

    get opened(): boolean {
        return this.isOpen
    }

    get picks(): Picks {
        return {
            standard: this.standard,
            crops: [...this.picked],
            powerUps: this.slotIds.filter((id): id is string => id !== null)
        }
    }

    // Opens the sheet for `mode` with the last picks. One that is open already changes mode.
    open(mode: GameMode): void {
        this.mode = mode
        if (!this.isOpen) {
            this.field.value = ""
            this.error.setText("")
            this.refreshCrops()
            this.show(true)
            if (this.shade !== null) {
                const parts = this.parts as unknown as GameObjects.GameObject[]
                const all = [...parts, ...this.buttons.flatMap((b) => b.objects), this.fieldDom]
                riseIn(this.scene, all, { stagger: 0, dy: 160 })
            }
        }
        this.setStandard(this.standard)
    }

    close(): void {
        this.page.close()
        this.show(false)
    }

    // Switches between a Buffed and a Classic run: the title, rules, slots and note follow.
    private setStandard(standard: boolean): void {
        this.standard = standard
        this.title.setText(modeName(this.mode, standard))
        this.rules.setText(modeRulesText(this.mode, standard))
        this.buffedButton.setSelected(!standard)
        this.classicButton.setSelected(standard)
        this.slotsNote.setText(powerUpSlotsNote(standard))
        this.showNote()
        this.refreshSlots()
    }

    // What kind of run it is, or what a typed seed costs.
    private showNote(): void {
        const custom = this.field.value.trim() !== ""
        this.note.setText(custom ? CUSTOM_SEED_NOTE : runKindNote(this.standard))
    }

    private refreshCrops(): void {
        this.cropIcons.forEach((icon, i) => {
            const id = this.picked[i]
            fitIcon(icon, id === undefined ? "ui-slot-empty" : cropIcon(id), this.at.crops.size)
            this.cropNames[i].setText(id === undefined ? "" : cropName(this.crops[id]))
        })
    }

    // A filled slot shows the power-up's badge; an empty one the + on a dashed slot. Slots
    // whose power-up doesn't drop in this mode are emptied.
    private refreshSlots(): void {
        const { size } = this.at.slots
        const usable = new Set(this.powerUpChoices().map((d) => d.id))
        this.slotIds = this.slotIds.map((id) => (id !== null && usable.has(id) ? id : null))
        this.slots.forEach(({ frame, icon }, i) => {
            const id = this.slotIds[i]
            if (id === null) {
                fitIcon(frame, "ui-slot-empty", size)
                fitIcon(icon, "ui-icon-plus", 30).setVisible(this.isOpen)
            } else {
                fitIcon(frame, powerUpIcon(id), size)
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
        const powerUps = this.standard ? [] : this.picks.powerUps
        if (this.shade !== null) this.show(false)
        this.onStart(this.mode, this.standard, parsed ?? null, [...this.picked], powerUps)
    }

    private show(visible: boolean): void {
        this.isOpen = visible
        if (this.shade !== null) {
            this.shade.setVisible(visible)
            this.shade.input!.enabled = visible
        }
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
        const t = this.scene.add.text(x, y, text, style).setDepth(this.depth + 1)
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
            depth: this.depth + 1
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

export type { PreRunSetup, Picks }
