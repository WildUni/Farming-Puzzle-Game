// Runs a handler of src/server/handlers.ts as an Edge Function: CORS, the size cap, who is
// asking, and database access with the secret key. game.js is built by `npm run build-functions`.
import { createClient } from "npm:@supabase/supabase-js@2.121.0"
import { corsHeaders as CORS } from "npm:@supabase/supabase-js@2.121.0/cors"
import { RULES_VERSION } from "./game.js"

const MAX_BODY = 2_000_000

function secretKey(): string {
    const named = Deno.env.get("SUPABASE_SECRET_KEYS")
    if (named) {
        const key = JSON.parse(named)["default"]
        if (key) return key
    }
    return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
}

const admin = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false }
})

const db = {
    async rpc(name: string, args: Record<string, unknown>) {
        const { data, error } = await admin.rpc(name, args)
        if (error) throw error
        return data
    }
}

function reply(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...CORS, "Content-Type": "application/json" }
    })
}

type Handler = (
    ctx: {
        db: typeof db
        playerId: string
        rulesVersion: string
        randomSeed: () => number
    },
    body: unknown
) => Promise<{ status: number; body: Record<string, unknown> }>

export function serve(handler: Handler): void {
    Deno.serve(async (request: Request) => {
        if (request.method === "OPTIONS") return new Response("ok", { headers: CORS })
        if (request.method !== "POST") return reply(405, { error: "bad-method" })
        try {
            const token = (request.headers.get("Authorization") ?? "").replace(/^Bearer /i, "")
            const { data } = await admin.auth.getUser(token)
            if (!data?.user) return reply(401, { error: "signed-out" })

            if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY) {
                return reply(413, { error: "too-big" })
            }
            const text = await request.text()
            if (text.length > MAX_BODY) return reply(413, { error: "too-big" })
            let body: unknown
            try {
                body = JSON.parse(text)
            } catch {
                return reply(400, { error: "bad-request" })
            }
            const ctx = {
                db,
                playerId: data.user.id,
                rulesVersion: RULES_VERSION,
                randomSeed: () => crypto.getRandomValues(new Uint32Array(1))[0]
            }
            const result = await handler(ctx, body)
            return reply(result.status, result.body)
        } catch (error) {
            console.error(error)
            return reply(500, { error: "server-error" })
        }
    })
}
