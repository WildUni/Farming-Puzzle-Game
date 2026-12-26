// Bundles src/server and the game rules into the one file the Edge Functions import (Deno can't
// read src/sim's extensionless imports itself). Run before `supabase functions deploy`.
import { build } from "esbuild"
import { fileURLToPath } from "node:url"
import { rulesVersion } from "./rules_version.mjs"

const root = fileURLToPath(new URL("..", import.meta.url))
const version = rulesVersion()
await build({
    absWorkingDir: root,
    stdin: {
        contents: `export * from "./src/server/handlers"\nexport const RULES_VERSION = ${JSON.stringify(version)}\n`,
        resolveDir: root,
        loader: "ts"
    },
    bundle: true,
    format: "esm",
    platform: "neutral",
    target: "es2022",
    outfile: "supabase/functions/_shared/game.js",
    banner: { js: "// Built by scripts/build-functions.mjs from src/. Do not edit." }
})
console.log(`Built supabase/functions/_shared/game.js (rules ${version})`)
