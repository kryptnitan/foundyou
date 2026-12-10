# FoundYou

**Meet a stranger. Keep a friend.**

FoundYou is a global, mobile-first stranger-chat app for friendship, dating and connection.
Get matched 1:1 with a random person. If you **both** tap **Keep**, the chat becomes a
permanent DM you can find again by username. Otherwise it disappears.

> Status: **M3 complete**: tap **Keep**; when both people keep a chat it becomes a permanent DM.
> Chats list with search, unread badges, pin / mute / archive / remove, read receipts and online status.
> Next: **M4**, safety: AI moderation, reports, blocks and an admin dashboard.

## Stack

Next.js 15 (App Router, TypeScript) · Tailwind CSS v4 · Supabase (Auth, Postgres, RLS, Realtime) ·
Upstash Redis · next-intl · Zod · Vitest · Vercel

## Run it locally (no accounts needed)

```bash
pnpm install
pnpm dev            # http://localhost:3000
```

With no Supabase keys set, the app runs in **demo mode**: accounts and profiles are stored in
`.data/demo-db.json`, matching and chat run in memory, and a yellow banner says so.

**Try matching on your own:** open the app in two different browsers (or one normal + one private
window), sign up as two users, pick the same mode and tap **Find someone** in both.

## Connect Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. **SQL Editor** → paste and run `supabase/migrations/20261210000001_init.sql`
   (or `supabase db push` with the Supabase CLI).
3. **Authentication → Sign In / Providers → Email**: keep Email enabled. Sign-ups are created
   server-side and pre-confirmed, so "Confirm email" can stay on.
4. Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` (Project Settings → API).
5. Make yourself an admin (after signing up):
   `update profiles set role = 'admin' where username = 'your_username';`

### Google sign-in (optional)

Supabase → Authentication → Providers → Google → add your Google OAuth client ID/secret.
Add `https://YOUR-DOMAIN/auth/callback` to the redirect allow-list, then set
`NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=1`. Google users pick a username and pass the 18+ gate on first sign-in.

## Connect Upstash Redis (needed for matching in production)

1. Create a Redis database at [upstash.com](https://upstash.com) (pick the region closest to your Vercel region).
2. Copy the **REST URL** and **REST token** into `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`.
3. Supabase → **SQL Editor** → run `supabase/migrations/20261210000002_realtime.sql`
   (lets each user receive events on their own private channel only), then
   `supabase/migrations/20261210000003_keep_and_dms.sql` (Keep + DMs).

Production refuses to start matching without Redis: an in-memory queue can't pair users across serverless instances.

## Deploy to Vercel

1. Import the GitHub repo in Vercel (framework: Next.js, defaults are fine).
2. **Settings → Environment Variables**: add everything from `.env.example` that you've filled in.
3. Deploy. Production refuses to start without Supabase keys (so you can't accidentally ship demo mode).

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server |
| `pnpm build` / `pnpm start` | Production build / serve |
| `pnpm lint` · `pnpm typecheck` | ESLint · TypeScript |
| `pnpm test` | Unit tests (validation, age gate, translation parity, matching rules). With `REDIS_URL` set, the matching rules also run against real Redis |
| `pnpm test:db` | Applies migrations to a throwaway Postgres DB and runs the RLS test suite. Needs `DATABASE_URL` pointing at any Postgres 15+ (e.g. `postgres://postgres@localhost:5432/postgres`) |

## How privacy is enforced

- **Random chats are ephemeral.** Message text lives only in Redis (30-minute TTL) and is deleted the moment
  a chat ends, unless someone tapped Keep, in which case it's held for 10 minutes so the other person can
  Keep too. A chat reaches Postgres only through `keep_session()`, and only when **both** people keep it.
- **Kept pairs aren't random-matched again.** They talk in their DM. Removing a connection lifts this.
- **Atomic matching.** Pairing runs as a single Redis Lua script, so nobody can land in two chats at once.
- **Private realtime channels.** Each user can only listen on their own channel; only the server publishes.
- **No DM without mutual Keep.** Threads/messages are guarded by Row Level Security, not just app code.
- **Search only finds your connections.** There is no public user directory.
- **18+ only.** Date of birth is required, checked on the server and in the database, and never shown.
- **Private data stays private.** DOB and dating preferences live in `profile_private`, readable only by
  the owner. Not even admins can read it through the API.

See `supabase/tests/`: 68 SQL checks, plus `tests/unit/match-store.test.ts` for the matching rules.

## Project layout

```
messages/                 UI strings: en, fr, es, pt, ar (RTL), hi
public/brand, public/icons  Logo + PWA icons
supabase/migrations/      Database schema + RLS
supabase/tests/           SQL tests (RLS, constraints)
src/app/[locale]/         Pages: landing, (auth), onboarding, (app)/match|chats|profile
src/components/           UI components + forms
src/lib/                  Shared constants, validation (Zod), helpers
src/server/               Server-only: backend (Supabase | demo), actions, rate limiting
src/server/match/         Matching engine: Redis Lua scripts + in-memory store (same rules, contract-tested)
src/server/chat/          Random-chat service behind /api/chat/[action] (incl. Keep)
src/server/dm/            DM service behind /api/dm/[action]
src/components/chat/      Chat screen: searching, room, bubbles, dialogs, Keep
src/components/dm/        Chats list + DM screen
tests/unit/               Vitest
```

## Roadmap

- [x] **M1**: Setup, design tokens, branding, i18n, auth, 18+ gate, profiles
- [x] **M2**: Mode-based random matching + ephemeral chat
- [x] **M3**: Mutual Keep, Connections, DMs, search
- [ ] **M4**: Safety: AI moderation, reports, blocks, rate limits, admin dashboard
- [ ] **M5**: Push notifications, PWA install, translation, legal pages, polish, deploy

Translations other than English were drafted by AI. Have native speakers review them before launch.
