# Plot Rush

A farming puzzle game for the browser. Plant crops, fill orders before they run out, and pick upgrades to keep up. Built with Phaser 4, TypeScript and Vite.

Survival and Timed modes are playable. Accounts and leaderboards run on Supabase and stay off until it is set up.

## Run it

Needs [Node.js](https://nodejs.org) 24.

```bash
npm install
npm run dev
```

The game opens on http://localhost:8080.

| Command                   | What it does                                              |
| ------------------------- | --------------------------------------------------------- |
| `npm run dev`             | Development server with hot reload                        |
| `npm run build`           | Production build in `dist/`                               |
| `npm test`                | Tests, in watch mode (`npx vitest run` for a single pass) |
| `npm run typecheck`       | Type check of the game and the Supabase functions         |
| `npm run lint`            | ESLint                                                    |
| `npm run format`          | Prettier                                                  |
| `npm run build-functions` | Bundles the game rules for the Supabase Edge Functions    |

## Where things are

| Path         | What is in it                                               |
| ------------ | ----------------------------------------------------------- |
| `src/sim`    | Game rules in plain TypeScript, no Phaser                   |
| `src/render` | Everything drawn with Phaser: scenes, views and text        |
| `src/app`    | Saves and the online client                                 |
| `src/server` | Starting and checking runs on the server                    |
| `src/data`   | JSON tuning: crops, upgrades, events, difficulty            |
| `supabase`   | Database migrations and Edge Functions                      |
| `specs`      | How each part must behave; read these before changing rules |
| `notes`      | Design doc, UI plan and diary                               |

## Online features

Copy `.env.example` to `.env.local` and fill in the Supabase project URL and publishable key. See [specs/online.md](specs/online.md). To put the game online, follow [notes/Deploy.md](notes/Deploy.md). Deploy the website and the functions together: both carry a version of the game rules, and runs only count when they match.

## License

MIT, see [LICENSE](LICENSE). Started from the [Phaser Vite TypeScript template](https://github.com/phaserjs/template-vite-ts).
