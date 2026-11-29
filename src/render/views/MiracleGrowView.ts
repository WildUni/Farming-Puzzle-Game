// Miracle grow button on the right-hand tab: shown once the upgrade is owned. Tapping it starts
// (or cancels) choosing a growing plot to finish; while it recharges it shows the time left and
// ignores clicks.
import { Scene } from "phaser"
import type { GameState } from "../../sim/types"
import { miracleTargets } from "../../sim/main"
import { modifiersFor } from "../../sim/upgrades"
import { miracleGrowText } from "../format"
import { SideTabButton } from "./SideTabButton"

export class MiracleGrowView {
    private button: SideTabButton

    // `top` is the button's top edge on the right-hand tab.
    constructor(scene: Scene, top: number, onClick: () => void) {
        this.button = new SideTabButton(scene, top, "upgrade-miracle-grow", onClick)
    }

    // `choosing`: the plot to finish is being picked.
    update(state: GameState, choosing: boolean): void {
        const visible = modifiersFor(state.upgrades).miracleGrow > 0
        const active = visible && choosing
        const enabled = visible && (active || miracleTargets(state).length > 0)
        this.button.update(visible, active ? "Cancel" : miracleGrowText(state), enabled, active)
    }
}
