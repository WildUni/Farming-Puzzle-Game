/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_SUPABASE_URL?: string
    readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
    readonly VITE_TURNSTILE_SITE_KEY?: string
}

// The game rules' hash, set by the Vite configs (scripts/rules_version.mjs).
declare const __RULES_VERSION__: string
