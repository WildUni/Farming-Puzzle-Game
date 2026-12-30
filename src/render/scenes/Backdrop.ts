// The farm behind the three columns of the landscape layout, always running under every other
// scene. Shows nothing in portrait, and only loads its picture once it is needed.
import { Scene } from "phaser"
import farm from "../../assets/PlotRush/Plot-Rush-Menu-Assets/background/bg-farm-landscape.webp"
import { addCover } from "../art"
import { isWide, placeColumn } from "../wide"

const KEY = "wide-bg"

export class Backdrop extends Scene {
    constructor() {
        super("Backdrop")
    }

    preload() {
        if (isWide()) this.load.image(KEY, farm)
    }

    create() {
        placeColumn(this, "middle", () => this.scene.restart())
        if (!isWide()) return
        const { width, height } = this.scale
        this.cameras.main.setViewport(0, 0, width, height)
        addCover(this, KEY, width, height)
    }
}
