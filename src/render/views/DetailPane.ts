// What is picked on a landscape page's left board, shown in full on its right one. It is filled
// the way a Popup is, so the same drawing works on both, but it is part of the page: always there,
// and cleared to show something else.
import type { GameObjects, Scene } from "phaser"
import { Button } from "./Button"
import type { Popup } from "./Popup"

// What a page needs to draw details on, a Popup or a DetailPane.
type DetailSurface = Pick<Popup, "add" | "addButton" | "clear" | "isOpen">

class DetailPane implements DetailSurface {
    readonly isOpen = true
    private parts: GameObjects.GameObject[] = []
    private buttons: Button[] = []

    constructor(private scene: Scene) {}

    add<T extends GameObjects.GameObject>(object: T): T {
        this.parts.push(object)
        return object
    }

    addButton(...args: ConstructorParameters<typeof Button>): Button {
        const button = new Button(...args)
        this.buttons.push(button)
        return button
    }

    clear(): void {
        this.scene.tweens.killTweensOf(this.parts)
        for (const part of this.parts) part.destroy()
        for (const button of this.buttons) button.destroy()
        this.parts = []
        this.buttons = []
    }
}

export { DetailPane }
export type { DetailSurface }
