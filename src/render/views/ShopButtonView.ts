// The play screen's Shop button, at the right end of the bottom bar (on the board beside the field
// in landscape): a market stall, Shop, and
// the free restocks banked. Clicking it opens the shop page. Disabled while an upgrade offer is
// open (the pick comes first), while paused, and after the run ends. Hidden in Puzzle.
// See specs/ui.md.
import { Scene } from "phaser"
import type { GameState } from "../../sim/types"
import { canOpenShop } from "../../sim/shop"
import { shopButtonText } from "../format"
import { Button } from "./Button"
import { isWide } from "../wide"
import { playLayout } from "./layout"

export class ShopButtonView {
    private button: Button
    private wide = isWide()

    constructor(scene: Scene, onClick: () => void) {
        const { x, y, w, h } = playLayout().shop
        this.button = new Button(scene, x, y, w, h, "Shop", onClick, {
            style: "yellow",
            icon: "ui-icon-shop-stall",
            iconSize: this.wide ? 68 : 52,
            fontSize: this.wide ? 30 : 22
        })
    }

    update(state: GameState, paused: boolean): void {
        this.button.setVisible(state.mode !== "puzzle")
        const text = this.wide ? shopButtonText(state).replace("\n", " · ") : shopButtonText(state)
        this.button
            .setFontSize(this.wide ? 30 : text.includes("\n") ? 18 : 22)
            .setText(text)
            .setEnabled(!paused && canOpenShop(state))
    }
}
