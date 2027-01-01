# Putting Plot Rush online

Vercel serves the website and Supabase runs the accounts, run checking and leaderboards. `vercel.json` holds the build settings, so Vercel needs nothing but the two values below.

## First time

### 1. Vercel

1. On [vercel.com](https://vercel.com), log in with GitHub, choose **Add New > Project** and import `WildUni/Farming-Puzzle-Game`. Leave the build settings as they are.
2. Before pressing **Deploy**, open **Environment Variables** and add these, for **Production** only:

    | Name                            | Value                                           |
    | ------------------------------- | ----------------------------------------------- |
    | `VITE_SUPABASE_URL`             | The same as in `.env.local` on your computer    |
    | `VITE_SUPABASE_PUBLISHABLE_KEY` | The same as in `.env.local` (`sb_publishable_`) |

    Both are public. Never add the secret key or the database password: everything that starts with `VITE_` can be read by anyone who opens the game. The build stops if it finds a secret key.

3. Press **Deploy**, and note the address it gives the game (`https://….vercel.app`).

Production only, because the other deployments (one per branch) would otherwise write to the live database. Without the values they play offline.

### 2. Supabase

In the Plot Rush project, under **Authentication > URL Configuration**:

1. **Site URL:** the game's address.
2. **Redirect URLs:** the game's address with a `/` at the end, and `http://localhost:8080/`.

Google login needs these. Emails don't, because they hold a code to type in.

The database also needs every file in `supabase/migrations` (`npx supabase db push --remote`).

### 3. Try it

1. Open the address. The landing page should offer the login choices. If it only says `Tap to play`, the two values are missing.
2. Sign up with a real email address, type in the code and pick a username.
3. Play a **Standard** run to the end. Under the summary it should say `On the Standard leaderboard`.
4. Play a **Classic** run, then level up a crop in the Inventory.
5. Look at the leaderboard, and at Run history on the Profile page.
6. Send a message with **Send feedback** on the landing page (on a wide screen), and find it in the `feedback` table in Supabase.
7. Log out, log in again, and check that the crop level is still there.

## Every update

Each push to `main` updates the website by itself. If `src/sim` or `src/data` changed, or `src/server`, update the functions too, at the same time. If there is a new file in `supabase/migrations`, update the database first:

```
npx supabase db push --remote
npm run build-functions
npx supabase functions deploy
```

Both sides carry a version of the game rules, and a run only counts when they match. In between, runs are played offline and earn no XP.

To undo a bad update, open **Deployments** in Vercel, pick the last good one and choose **Instant Rollback**. Roll the functions back with it if the rules changed.

## Before inviting many people

- **Email:** Supabase's own sender only sends a few emails an hour. Add another one under **Authentication > Emails > SMTP Settings**.
- **CAPTCHA:** guests are free to make, so turn on Turnstile in Supabase, and add its site key to Vercel as `VITE_TURNSTILE_SITE_KEY`.
- **Selling things:** Vercel's free plan is for personal, non-commercial use, so the Store needs a paid plan.
