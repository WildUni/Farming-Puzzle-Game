// A short hash of the game rules (src/sim and src/data, tests left out). The web build and the
// Edge Functions each carry it, and the server refuses runs played on other rules.
import { createHash } from "node:crypto"
import { readFileSync, readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"

function rulesVersion() {
    const src = new URL("../src/", import.meta.url)
    const hash = createHash("sha256")
    for (const dir of ["data", "sim"]) {
        const folder = new URL(`${dir}/`, src)
        const files = readdirSync(fileURLToPath(folder))
            .filter((f) => /\.(ts|json)$/.test(f) && !f.endsWith(".test.ts"))
            .sort()
        for (const file of files) {
            // Windows checkouts may use CRLF; the version must not depend on that.
            const text = readFileSync(new URL(file, folder), "utf8").replace(/\r\n/g, "\n")
            hash.update(`${dir}/${file}\0${text}\0`)
        }
    }
    return hash.digest("hex").slice(0, 12)
}

export { rulesVersion }
