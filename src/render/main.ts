import { Backdrop } from "./scenes/Backdrop"
import { Boot } from "./scenes/Boot"
import { Game as MainGame } from "./scenes/Game"
import { HowTo } from "./scenes/HowTo"
import { Inventory } from "./scenes/Inventory"
import { MainMenu } from "./scenes/MainMenu"
import { AUTO, Game, Scale } from "phaser"
import { Preloader } from "./scenes/Preloader"
import { Profile } from "./scenes/Profile"
import { Store } from "./scenes/Store"
import { Shop } from "./scenes/Shop"
import { RunLeft, RunRight } from "./scenes/RunPanels"
import { LandingLeft, LandingRight } from "./scenes/LandingPanels"
import { Veil } from "./scenes/Veil"

// Portrait canvas (a wider one in landscape, see wide.ts) that scales to fit the window. `dom` lets scenes place HTML
// elements (the seed input) that scale along with the canvas.
const config: Phaser.Types.Core.GameConfig = {
    type: AUTO,
    width: 720,
    height: 1280,
    parent: "game-container",
    backgroundColor: "#028af8",
    scale: {
        mode: Scale.FIT,
        autoCenter: Scale.CENTER_BOTH
    },
    dom: { createContainer: true },
    scene: [
        Boot,
        Backdrop, // drawn under all that follow
        Preloader,
        MainMenu,
        Inventory,
        Store,
        Profile,
        HowTo,
        MainGame,
        RunLeft,
        RunRight,
        Shop,
        LandingLeft,
        LandingRight,
        Veil // drawn over all the others
    ]
}

const StartGame = (parent: string) => {
    return new Game({ ...config, parent })
}

export default StartGame
