# Lead handover

## Done (phase 1, foundation)
- Next.js 16 scaffold (App Router, Cache Components, Tailwind 4), proxy.ts session refresh.
- Schema: 5 migrations, 36 tables-and-rules checks in `supabase/tests/database/`. RLS on every
  table; browsers read public rows only and write nothing.
- Google sign-in: `src/lib/auth.ts` (`getViewer`), `src/lib/auth-actions.ts`
  (`signInWithGoogle`, `signOut`, `markRulebookSeen`), `/auth/callback`, `/auth/sign-in`.
- Contracts 1 to 7, fixtures, fake engine, Almanac tokens, first-draft Rulebook copy.
- CI (`.github/workflows/ci.yml`) and migration deploys (`deploy-migrations.yml`).

## Done (2 December 2026)
- Gate A passed: Supabase (eu-west-1, functions pinned to dub1), Google sign-in published, Vercel
  connected, all 7 migrations applied, Keshav signed in as Voter #1 and is `owner`.
- Merged #1 foundation, then #2 Discovery, #4 Interface, #3 Clerk, #5 Engine into main.
- Joined up: `/api/inngest` route, site-wide JSON-LD in the root layout, /privacy and /terms.

## Done (3 December 2026)
- Anthropic key in Vercel (Console workspace "Republic of GOATs", $5 monthly cap); every Clerk task
  runs on claude-haiku-5-5 (migration 20261202000100).
- Inngest via the Vercel Marketplace (Hobby). Its auto-sync tries the protected `-git-main-` URL and
  fails, so the app is synced by hand to https://republic-of-goats.vercel.app/api/inngest
  (13 functions). Press Resync in the Inngest dashboard after any job change until the domain is in.
- Live data checked: all pages, API v1, sitemap and llms.txt render from a local copy of the schema
  with the 160 seed polls, and `next build` passes with GOATS_DATA=live.
- The 160 launch polls reach production as a Supabase seed (`supabase/config.jsonc` points at
  `content/seed-polls.sql`; the deploy workflow pushes with `--include-seed`). Not a migration, so
  the Engine test databases stay empty. Checked with the CLI on a fresh database: 160 polls, and a
  second push changes nothing.

- First live build failed on Vercel: prerendering all 160 poll pages from the US build machines
  (database in Ireland) hit the 50 s "use cache" limit. The poll route now prebuilds 20 star polls
  and renders the rest on first visit (Interface's page, changed by the Lead for the join-up).
- For other streams: Daily Ballot cron failed on 3 Dec inserting `ballot_candidates` (Clerk);
  the engine clock calls `new Date()` outside a cache during prerender (Engine, logs only);
  a missing poll returns 200 instead of 404 (Interface).

## Next (phase 2, join up)
- After the seed deploys: GOATS_DATA=live in Vercel (Production and Preview), redeploy.
- Connect republicofgoats.com in Vercel, then set it as the Inngest integration's production domain;
  make privacy@ and hello@ addresses work.
- VOYAGE_API_KEY (optional for now) and the live Clerk eval.
- Run Engine DB tests in CI (Engine asked for this). They pass locally against Postgres 16.

## Blocked
- Nothing. Inngest and AI keys need Keshav to create accounts.
