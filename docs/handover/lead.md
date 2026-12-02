# Lead handover

## Done (phase 1, foundation)
- Next.js 16 scaffold (App Router, Cache Components, Tailwind 4), proxy.ts session refresh.
- Schema: 5 migrations, 36 tables-and-rules checks in `supabase/tests/database/`. RLS on every
  table; browsers read public rows only and write nothing.
- Google sign-in: `src/lib/auth.ts` (`getViewer`), `src/lib/auth-actions.ts`
  (`signInWithGoogle`, `signOut`, `markRulebookSeen`), `/auth/callback`, `/auth/sign-in`.
- Contracts 1 to 7, fixtures, fake engine, Almanac tokens, first-draft Rulebook copy.
- CI (`.github/workflows/ci.yml`) and migration deploys (`deploy-migrations.yml`).

## Next
- Gate A: Keshav sets up accounts (docs/setup.md) and signs in on the Vercel preview.
- Start Engine, Interface, Clerk and Discovery once Gate A passes.
- Add the `/api/inngest` route and keys when Clerk is ready.

## Blocked
- Google sign-in on a preview needs the Supabase project, Google OAuth client and Vercel env vars.
