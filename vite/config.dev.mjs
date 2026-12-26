import { defineConfig } from "vite"
import { rulesVersion } from "../scripts/rules_version.mjs"

export default defineConfig({
    base: "./",
    define: { __RULES_VERSION__: JSON.stringify(rulesVersion()) },
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    phaser: ["phaser"]
                }
            }
        }
    },
    server: {
        port: 8080
    }
})
