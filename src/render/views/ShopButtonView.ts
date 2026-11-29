// The play screen's Shop button, at the right end of the bottom bar: a market stall, Shop, and
// the free restocks banked. Clicking it opens the shop page. Disabled while an upgrade offer is
// open (the pick comes first), while paused, and after the run ends. Hidden in Puzzle.
// See specs/ui.md.
import { Scene } from "phaser"
import type { GameState } from "../../sim/types"
import { canOpenShop } from "../../sim/shop"
import { shopButtonText } from "../format"
import { Button } from "./Button"
import { BUTTON_H, BUTTON_W, SHOP_X } from "./DrawerView"
import { PLAY } from "./layout"

export class ShopButtonView {
    private button: Button

    constructor(scene: Scene, onClick: () => void) {
        this.button = new Button(scene, SHOP_X, PLAY.barY, BUTTON_W, BUTTON_H, "Shop", onClick, {
            style: "yellow",
            icon: "ui-icon-shop-stall",
            iconSize: 52,
            fontSize: 22
        })
    }

    update(state: GameState, paused: boolean): void {
        this.button.setVisible(state.mode !== "puzzle")
        const text = shopButtonText(state)
        this.button
            .setFontSize(text.includes("\n") ? 18 : 22)
            .setText(text)
            .setEnabled(!paused && canOpenShop(state))
    }
}
