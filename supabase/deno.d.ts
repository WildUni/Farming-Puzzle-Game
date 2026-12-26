// The parts of Deno the Edge Functions use, so tsc can check them without Deno installed.
declare const Deno: {
    env: { get(name: string): string | undefined }
    serve(handler: (request: Request) => Response | Promise<Response>): void
}
