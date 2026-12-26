import { defineConfig } from "vitest/config"

// The replay tests play whole runs tick by tick to find a seed that shows an event or upgrade.
// Each takes about 3 s alone, close to Vitest's 5 s default when every test file runs in
// parallel, so they get more room.
export default defineConfig({
    test: {
        testTimeout: 20_000
    }
})
