// A Cloudflare Turnstile token, which Supabase asks for when CAPTCHA protection is on. The
// widget sits at the bottom of the page and shows itself only if it needs the player.
type Turnstile = {
    render(el: HTMLElement, options: Record<string, unknown>): string
    remove(id: string): void
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
let loading: Promise<Turnstile> | null = null

function load(): Promise<Turnstile> {
    loading ??= new Promise((resolve, reject) => {
        const script = document.createElement("script")
        script.src = SCRIPT
        script.onload = () => resolve((window as unknown as { turnstile: Turnstile }).turnstile)
        script.onerror = () => {
            loading = null
            script.remove()
            reject(new Error("turnstile didn't load"))
        }
        document.head.append(script)
    })
    return loading
}

async function turnstileToken(siteKey: string): Promise<string | undefined> {
    const turnstile = await load()
    const box = document.createElement("div")
    Object.assign(box.style, {
        position: "fixed",
        bottom: "12px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: "10"
    })
    document.body.append(box)
    let id: string | undefined
    try {
        return await new Promise<string | undefined>((resolve) => {
            id = turnstile.render(box, {
                sitekey: siteKey,
                appearance: "interaction-only",
                callback: (token: string) => resolve(token),
                "error-callback": () => resolve(undefined)
            })
        })
    } finally {
        if (id !== undefined) turnstile.remove(id)
        box.remove()
    }
}

export { turnstileToken }
