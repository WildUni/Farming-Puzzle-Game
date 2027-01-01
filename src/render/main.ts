import { Backdrop } from "./scenes/Backdrop"
import { Boot } from "./scenes/Boot"
import { Game as MainGame } from "./scenes/Game"
import { Inventory } from "./scenes/Inventory"
import { MainMenu } from "./scenes/MainMenu"
import { AUTO, Game, Scale } from "phaser"
import { Preloader } from "./scenes/Preloader"
import { Profile } from "./scenes/Profile"
import { Store } from "./scenes/Store"
import { Shop } from "./scenes/Shop"
import { LandingLeft, LandingRight } from "./scenes/LandingPanels"
import { Curtain } from "./scenes/Curtain"
import { Leaderboards } from "./scenes/Leaderboards"
import { Veil } from "./scenes/Veil"

// Portrait canvas (a wider one in landscape, see wide.ts) that scales to fit the window. `dom` lets scenes place HTML
// elements (the seed input) that scale along with the canvas.
const config: Phaser.Types.Core.GameConfig = {
    type: AUTO,
    width: 720,
    height: 1280,
    parent: "game-container",
    backgroundColor: "#8fc43f", // as index.html's splash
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
        Leaderboards,
        MainGame,
        Shop,
        LandingLeft,
        LandingRight,
        Veil, // drawn over all the pages
        Curtain // over everything
    ]
}

const StartGame = (parent: string) => {
    return new Game({ ...config, parent })
}

export default StartGame
