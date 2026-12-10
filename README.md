# FoundYou

**Meet a stranger. Keep a friend.**

FoundYou is a global, mobile-first stranger-chat app for friendship, dating and connection.
Get matched 1:1 with a random person. If you **both** tap **Keep**, the chat becomes a
permanent DM you can find again by username. Otherwise it disappears.

> Status: **M1 complete**: project setup, design system, branding, 6 languages (incl. Arabic RTL),
> accounts with an 18+ gate, profiles, full database schema + RLS.
> Next: **M2**, mode-based random matching + ephemeral chat.

## Stack

Next.js 15 (App Router, TypeScript) · Tailwind CSS v4 · Supabase (Auth, Postgres, RLS, Realtime) ·
Upstash Redis · next-intl · Zod · Vitest · Vercel

## Run it locally (no accounts needed)

```bash
pnpm install
pnpm dev            # http://localhost:3000
```

With no Supabase keys set, the app runs in **demo mode**: accounts and profiles are stored in
`.data/demo-db.json` and a yellow banner says so. Great for clicking around and designing.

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
| `pnpm test` | Unit tests (validation, age gate, translations parity) |
| `pnpm test:db` | Applies migrations to a throwaway Postgres DB and runs the RLS test suite. Needs `DATABASE_URL` pointing at any Postgres 15+ (e.g. `postgres://postgres@localhost:5432/postgres`) |

## How privacy is enforced

- **Random chats are ephemeral.** Message text lives only in Redis with a TTL and is copied to Postgres
  only when both people tap Keep (M2/M3).
- **No DM without mutual Keep.** Threads/messages are guarded by Row Level Security, not just app code.
- **Search only finds your connections.** There is no public user directory.
- **18+ only.** Date of birth is required, checked on the server and in the database, and never shown.
- **Private data stays private.** DOB and dating preferences live in `profile_private`, readable only by
  the owner. Not even admins can read it through the API.

See `supabase/tests/01_rls.test.sql`: 41 checks covering all of the above.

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
tests/unit/               Vitest
```

## Roadmap

- [x] **M1**: Setup, design tokens, branding, i18n, auth, 18+ gate, profiles
- [ ] **M2**: Mode-based random matching + ephemeral chat
- [ ] **M3**: Mutual Keep, Connections, DMs, search
- [ ] **M4**: Safety: AI moderation, reports, blocks, rate limits, admin dashboard
- [ ] **M5**: Push notifications, PWA install, translation, legal pages, polish, deploy

Translations other than English were drafted by AI. Have native speakers review them before launch.
