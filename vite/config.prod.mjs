import { Buffer } from "node:buffer"
import { defineConfig, loadEnv } from "vite"
import { rulesVersion } from "../scripts/rules_version.mjs"

const phasermsg = () => {
    return {
        name: "phasermsg",
        buildStart() {
            process.stdout.write(`Building for production...\n`)
        },
        buildEnd() {
            const line = "---------------------------------------------------------"
            const msg = `❤️❤️❤️ Tell us about your game! - games@phaser.io ❤️❤️❤️`
            process.stdout.write(`${line}\n${msg}\n${line}\n`)

            process.stdout.write(`✨ Done ✨\n`)
        }
    }
}

// Everything in a VITE_ setting ends up in the public game, and without these two the game plays
// offline without a word. So a live build on Vercel stops if they are missing, and every build
// stops if the key is the secret one. See notes/Deploy.md.
function checkSettings(env) {
    const key = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ""
    // An old-style key says its role in its middle part.
    const payload = Buffer.from(key.split(".")[1] ?? "", "base64url").toString()
    if (key.startsWith("sb_secret_") || payload.includes("service_role")) {
        throw new Error(
            "VITE_SUPABASE_PUBLISHABLE_KEY holds a secret key. Use the publishable one."
        )
    }
    if (process.env.VERCEL_ENV !== "production") return
    const missing = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"].filter((n) => !env[n])
    if (missing.length > 0) {
        throw new Error(`Set ${missing.join(" and ")} in Vercel for Production, then redeploy.`)
    }
}

checkSettings(loadEnv("production", process.cwd(), "VITE_"))

export default defineConfig({
    base: "./",
    define: { __RULES_VERSION__: JSON.stringify(rulesVersion()) },
    logLevel: "warning",
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    phaser: ["phaser"]
                }
            }
        },
        minify: "terser",
        terserOptions: {
            compress: {
                passes: 2
            },
            mangle: true,
            format: {
                comments: false
            }
        }
    },
    server: {
        port: 8080
    },
    plugins: [phasermsg()]
})
