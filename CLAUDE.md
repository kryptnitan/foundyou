# FoundYou — project conventions

"Meet a stranger. Keep a friend." Global stranger-chat PWA: random 1:1 matching by mode (Friends / Dating / Just Talk), ephemeral chats that become permanent DMs only on **mutual Keep**.

## Stack
- Next.js 15 (App Router, TypeScript strict) + Tailwind CSS v4, deployed on Vercel
- Supabase: Auth, Postgres, Row Level Security, Realtime (private Broadcast channels + Presence)
- Upstash Redis: match queues, ephemeral chat buffers, presence, rate limits
- next-intl for i18n (en, fr, es, pt, ar [RTL], hi)
- Zod for all input validation; Vitest (unit) + Playwright (e2e) + pgTAP-style SQL tests for RLS

## Non-negotiable rules
1. **Ephemeral means ephemeral.** Random-chat message content lives ONLY in Redis (TTL 30 min after last activity). It is written to Postgres only inside the mutual-Keep transaction. On session end without mutual Keep: delete the Redis keys immediately.
2. **No DM without mutual Keep.** Every DM read/write path is guarded by RLS (`is_thread_member()`), never only by app code.
3. **Search returns only the caller's connections.** No global user directory, ever.
4. **18+ only.** DOB is required at sign-up; server rejects < 18. DOB is never exposed to other users (age shown only as a range in Dating filters).
5. **No images in random chats.** Media only in kept DMs, blurred by default.
6. **No PII in logs.** Log user IDs, never usernames, emails, message text or DOB.
7. All writes go through server actions / route handlers that: validate (Zod) → rate-limit (Upstash) → authorize → act.
8. Matching pairs atomically via a single Redis Lua script. Never pair in application code with read-then-write.

## Conventions
- `src/app/[locale]/...` for routes; all UI strings in `messages/<locale>.json`; no hard-coded copy.
- Use logical CSS properties (`ms-`, `me-`, `ps-`, `pe-`) for RTL safety; never `ml-`/`mr-`.
- Design tokens live in the `@theme` block of `src/app/globals.css` (Tailwind v4): cream, surface, coral, tangerine, espresso, cocoa, sand, mint, brick, sunshine, rose, sky + tints and `*-ink` text variants. Don't use raw hex in components.
- Contrast: never white text on Sunshine; use Espresso.
- Server-only code in `src/server/**` (imports `server-only`). Supabase service-role key only used there.
- Feature flags read from the `feature_flags` table (cached 60s): `translate`, `donations`, `voice_notes`, `dark_mode`.
- Commits: one per milestone minimum, conventional commits (`feat:`, `fix:`, `chore:`).
- Every milestone: `pnpm lint && pnpm typecheck && pnpm test && pnpm test:db` must pass before commit.
- Demo mode (no Supabase env) uses `src/server/backend/demo.ts`; keep it in sync with DB rules when adding backend methods.
- Matching rules live in TWO places that must stay identical: `src/server/match/scoring.ts` (memory store) and `src/server/match/lua.ts` (Redis). `tests/unit/match-store.test.ts` runs the same cases on both; run with `REDIS_URL` set.
- Realtime: the server publishes with `publish()` (`src/server/realtime/publish.ts`); clients only subscribe via `useUserEvents`. Event types live in `src/lib/events.ts`.
- Keep: content reaches Postgres ONLY via `keep_session()` (service role, idempotent). Ended chats are held in Redis for the 10-min keep window only if someone tapped Keep; otherwise deleted at once. Kept pairs get a permanent (`+inf`) entry in the avoid set; `unavoid()` on connection removal.
- DMs: reads/writes run as the user (RLS) via `src/server/backend/supabase.ts`; the demo backend mirrors the same membership rule (`membership()`).
- Chat messages: render user text with `dir="auto"` so mixed-script messages read correctly.
- Admin: `/admin` + `/api/admin/[action]` require `profile.role === 'admin'` (404 otherwise). `admin_*` SQL functions are service-role only and return aggregates/metadata — never message content or DOBs. Admin UI is English-only (strings still live in messages/*.json). Charts follow the dataviz skill: one series per chart, labelled bars, table view.
- Flags: render country flags with `<Flag code>` (images), never emoji flags (Windows shows letters).
- After adding a migration, run `pnpm db:setup-sql` to regenerate `supabase/setup.sql`.
- Interests/languages are `text[]` columns on `profiles` (not join tables): simpler, and `&&` overlap is fast for matching.

## Milestones
M1 setup/tokens/branding/i18n/auth/18+/profiles → M2 matching + ephemeral chat → M3 Keep/Connections/DMs/search → M4 admin dashboard + launch prep → go live → M5 push/PWA/translate/polish.
Parked by the owner until there are enough users: AI moderation, scam warnings, block/report UI, auto-suspend (see README).
