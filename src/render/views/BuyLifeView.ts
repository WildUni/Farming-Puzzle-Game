// Buy-life button for Survival, on the right-hand tab: a heart in a jar and the next life's
// price. Faded and ignores clicks when the player can't afford a life.
import { Scene } from "phaser"
import type { GameState } from "../../sim/types"
import { canBuyLife } from "../../sim/main"
import { buyLifeText } from "../format"
import { SideTabButton } from "./SideTabButton"

export class BuyLifeView {
    private button: SideTabButton

    // `top` is the button's top edge on the right-hand tab.
    constructor(scene: Scene, top: number, onBuy: () => void) {
        this.button = new SideTabButton(scene, top, "shop-life", onBuy)
    }

    get bottom(): number {
        return this.button.bottom
    }

    update(state: GameState): void {
        const visible = state.mode === "survival"
        this.button.update(visible, visible ? buyLifeText(state) : "", visible && canBuyLife(state))
    }
}
