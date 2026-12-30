// ESLint flat config. Formatting is left to Prettier (see .prettierrc).
import js from "@eslint/js"
import tseslint from "typescript-eslint"

export default tseslint.config(
    {
        ignores: ["dist/", "node_modules/", "public/", "supabase/functions/_shared/game.js"]
    },
    js.configs.recommended,
    tseslint.configs.recommended,
    {
        // Vite configs and build scripts run in Node.
        files: ["vite/**/*.mjs", "scripts/**/*.mjs"],
        languageOptions: { globals: { process: "readonly", console: "readonly", URL: "readonly" } }
    },
    {
        // Only src/render may use Phaser. src/sim must run in plain Node, and
        // src/render/format.ts, cues.ts, placeholders.ts and layoutRule.ts stay Phaser-free so they can be
        // unit tested.
        files: ["src/**/*.ts"],
        ignores: ["src/render/**"],
        rules: {
            "no-restricted-imports": [
                "error",
                { paths: [{ name: "phaser", message: "Only src/render may import Phaser." }] }
            ]
        }
    },
    {
        files: [
            "src/render/format.ts",
            "src/render/cues.ts",
            "src/render/placeholders.ts",
            "src/render/layoutRule.ts"
        ],
        rules: {
            "no-restricted-imports": [
                "error",
                {
                    paths: [
                        {
                            name: "phaser",
                            message: "These files must stay Phaser-free."
                        }
                    ]
                }
            ]
        }
    }
)
