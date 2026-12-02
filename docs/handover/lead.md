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

## Next (phase 2, join up)
- Inngest: create the app, add INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY in Vercel, sync /api/inngest.
- ANTHROPIC_API_KEY and VOYAGE_API_KEY in Vercel so Clerk runs live; run the Clerk eval.
- Switch pages from fixtures to live data (GOATS_DATA=live) once the engine reads are checked.
- Connect republicofgoats.com in Vercel; make privacy@ and hello@ addresses work.
- Run Engine DB tests in CI (Engine asked for this).

## Blocked
- Nothing. Inngest and AI keys need Keshav to create accounts.
