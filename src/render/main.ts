import { Boot } from "./scenes/Boot"
import { GameOver } from "./scenes/GameOver"
import { Game as MainGame } from "./scenes/Game"
import { HowTo } from "./scenes/HowTo"
import { Inventory } from "./scenes/Inventory"
import { MainMenu } from "./scenes/MainMenu"
import { AUTO, Game, Scale } from "phaser"
import { Preloader } from "./scenes/Preloader"
import { Profile } from "./scenes/Profile"
import { Store } from "./scenes/Store"
import { Shop } from "./scenes/Shop"

// Portrait canvas that scales to fit the window. `dom` lets scenes place HTML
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
    scene: [Boot, Preloader, MainMenu, Inventory, Store, Profile, HowTo, MainGame, Shop, GameOver]
}

const StartGame = (parent: string) => {
    return new Game({ ...config, parent })
}

export default StartGame
