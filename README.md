# SoundTwin

Find your music twin from your real listening. Log in with Last.fm (with Spotify connected to Last.fm), and SoundTwin scores your taste against every other user, names your twin and lists your 10 closest matches.

**Not affiliated with Spotify or Last.fm.**

## Status

| Phase | Scope | State |
| --- | --- | --- |
| 1 | Project setup, Supabase schema, Last.fm login, taste import, twin matching, Twins + Compare screens | ✅ built |
| 2 | Live "Listening now" for twin + friends (Supabase Realtime) | next |
| 3 | Live parties (synced YouTube + Now Playing), requests, chat | later |
| 4 | Live party map, Wrapped screenshot upload, Spotify tester login | later |

## Stack

Next.js 15 (App Router, TypeScript) + Tailwind 4 on Vercel · Supabase Postgres (service role from the server only) · Last.fm API · Vitest.

## Setup

1. **Supabase** – create a project, then run the files in `supabase/migrations/` in filename order (SQL editor, or `supabase db push`). `..._init.sql` creates the tables; the five `seed_cities` parts load 24,323 cities. Easier: after deploying, open `https://<your-app>/api/admin/seed-cities?key=<CRON_SECRET>` once and the server loads the cities itself (GeoNames, population ≥ 15,000).
2. **Last.fm** – create an API account at <https://www.last.fm/api/account/create>. Callback URL: `https://<your-app>/api/auth/lastfm/callback`.
3. **Environment variables** – copy `.env.example` to `.env.local` (local) or add them in Vercel → Settings → Environment Variables:

| Variable | Where it comes from |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API (used from phase 2 for Realtime) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API (**server only**) |
| `LASTFM_API_KEY` | Last.fm API account |
| `LASTFM_SHARED_SECRET` | Last.fm API account (**server only**) |
| `SESSION_SECRET` | `openssl rand -base64 48` |
| `ENCRYPTION_KEY` | `openssl rand -base64 32` (must be exactly 32 bytes) |
| `CRON_SECRET` | `openssl rand -hex 24` (Vercel Cron sends it as a Bearer token) |
| `NEXT_PUBLIC_APP_URL` | e.g. `https://soundtwin.vercel.app` |

4. `npm install && npm run dev`, open <http://localhost:3000>. For local login, set `NEXT_PUBLIC_APP_URL=http://localhost:3000` (Last.fm accepts any callback URL passed in the login link).

Scripts: `npm test` (unit tests), `npm run build`, `npm run lint`, `node scripts/build-city-seed.mjs` (regenerate the city seed).

## How login works

`/api/auth/lastfm/start` sends you to Last.fm with a one-time `state` (also stored in a short-lived cookie). Last.fm redirects back to `/api/auth/lastfm/callback?state=…&token=…`; the server checks the state, calls `auth.getSession` (signed with the shared secret), encrypts the session key with AES-256-GCM, creates or updates the user, and sets a signed, httpOnly `st_session` cookie (HMAC-SHA256, 30 days).

The browser never sees an API key. All database access happens on the server with the service role key after the session cookie is verified. RLS is enabled on **every** table; the anon key can only read `cities`. Read-only policies keyed on `auth.uid()` are in place for phase 2, when the server will mint short-lived Realtime JWTs.

## How matching works

On login (and nightly via Vercel Cron, `vercel.json`), `src/lib/refresh.ts` pulls from Last.fm:

- `user.getTopArtists` for 12 months and 1 month (50 each), `user.getTopTracks` (12 months, 50)
- `artist.getTopTags` for every top artist, cached in `artist_tags` for 7 days and shared by all users
- `user.getInfo` (total plays, account age) and `user.getRecentTracks` (last 200 plays, for listening hours)

`src/lib/taste.ts` turns that into a taste profile and `src/lib/matching.ts` scores every pair:

```
Twin = 0.45·A + 0.20·T + 0.25·G + 0.10·R    (+5 for the same Wrapped club, capped at 99)
```

- **A – artists:** each artist weighted by rank (rank 1 = 1.0 … rank 50 = 0.1, linear); the 12-month and 1-month lists blend 70/30. Cosine similarity of the two weight vectors.
- **T – tracks:** Σ over shared top tracks of min(wA, wB) ÷ the smaller list's total weight, then square-rooted so a few shared favourites register (exact track overlap is sparse). 0–1.
- **G – genres:** tag vector = Σ artist weight × (tag count / 100) over each user's artists, ignoring habit tags like "seen live". Cosine similarity.
- **R – rhythm:** 50% volume (min ÷ max of plays per month) + 50% cosine of 24-hour listening histograms. Hours are converted to local time using the longitude of the user's city (15° ≈ 1 hour), so a night owl in Ahmedabad matches a night owl in New York.
- Users with fewer than 20 artists see a "still learning your taste" state and are left out of matching until they have more plays.

`src/lib/match-runner.ts` then scores the user against every eligible user (above 20,000 users it only scores people sharing ≥ 3 top artists), upserts both directions into `matches`, updates `users.twin_id/twin_score` for everyone affected, and writes a `new_twin` notification when someone's twin changes. The Twins screen reads straight from `matches`, so it loads instantly.

Tests: `src/lib/matching.test.ts` and `src/lib/taste.test.ts` (25 tests).

## Project layout

```
src/app/              pages (landing, onboarding, (app)/home|twins|twins/[id]|profile|settings|map|parties, privacy, terms)
src/app/api/          auth, taste refresh, twins, cities, me, follow, onboarding check, cron
src/lib/              lastfm client, crypto, session, matching (pure), taste builder, match runner, data helpers
src/components/       logo, nav (tab bar + sidebar), match ring, cards, city picker
supabase/migrations/  schema with RLS + city seed
```

## Lyrics player (`/player`)

Shows what you're playing on your device (from Last.fm) with lyrics from LRCLIB in 14 styles.

- **Timing from your device** is estimated: Last.fm reports the song but not the position, so the start is worked out from the previous scrobble. Tap a line to fix it.
- **Play here** finds the song on YouTube (`/api/youtube/match`, needs `YOUTUBE_API_KEY`, results cached 24 h) and plays it in a corner tile of exactly 200 × 200 px, YouTube's minimum. Lyrics then follow the video's clock exactly. Minimize pauses the video and hides the tile (YouTube doesn't allow audio from a hidden player).
- **Open in Spotify** opens the song in Spotify.
- `/player?demo=1` previews the styles with a made-up song.

Lyrics are copyrighted; showing them publicly at scale needs a licence.

## Data sources

City data © GeoNames, CC BY 4.0. Listening data via the Last.fm API (non-commercial use; contact Last.fm before charging money).
