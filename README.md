# Republic of GOATs

The people decide who's greatest. A public site where anyone can read live rankings for "greatest
of all time" questions, and voters write in answers, make their case and second the best
arguments. [republicofgoats.com](https://republicofgoats.com)

Next.js 16 (App Router, Cache Components) on Vercel, Supabase Postgres and Auth, Drizzle,
Tailwind 4, Inngest and the Claude API later.

## Run it

```bash
npm install
cp .env.example .env.local      # defaults run every page on fixtures, no accounts needed
npm run dev                     # http://localhost:3000
```

With a local database (needs Docker):

```bash
npm run db:start                # Postgres + Auth on :54321/:54322, applies supabase/migrations
npm run db:test                 # pgTAP checks: RLS, schema, sign-up trigger
```

`npm run check` runs types, lint and unit tests, the same as CI.

## How the build is split

Five streams work in parallel against **contracts**, never against each other's code. The full
plan is the "Build plan: phases and workstreams" section of the product plan doc.

| Stream | Owns | Builds |
| --- | --- | --- |
| Lead | `supabase/`, `src/contracts/`, `src/db/`, `src/lib/`, `src/server/index.ts`, `fixtures/`, `.github/`, `docs/` | schema, auth, contracts, fixtures, CI; reviews and merges every PR |
| Engine | `src/server/engine/`, `src/app/admin/` | voting rules, matching, tallies, admin |
| Interface | `src/components/`, `src/styles/`, `src/app/(site)/` | Almanac components and every page, on fixtures first |
| Clerk | `src/server/clerk/`, `src/inngest/` | Claude API, review, moderation, merges, Daily Ballot |
| Discovery | `src/server/seo/`, `src/app/api/v1/`, `src/app/robots.ts`, `src/app/sitemap.ts`, `src/app/llms.txt/`, `src/app/(site)/methodology/`, `content/`, `src/copy/` | SSR head, JSON-LD, sitemap, llms.txt, API v1, share images, seed polls |

Edit only the folders you own. Anything else is a request to its owner.

## The seven contracts

| # | Contract | File |
| --- | --- | --- |
| 1 | Database schema | `supabase/migrations/*.sql` (typed in `src/db/schema.ts`, generated) |
| 2 | Engine functions | `src/contracts/engine.ts` |
| 3 | Clerk functions and events | `src/contracts/clerk.ts`, `src/contracts/events.ts` |
| 4 | Public read API v1 | `src/contracts/api-v1.ts` |
| 5 | Design tokens | `src/styles/tokens.css` |
| 6 | Fixtures | `fixtures/*.json`, `fixtures/fake-engine.ts` |
| 7 | Copy and lexicon | `src/copy/` |

Shared shapes: `src/contracts/domain.ts`. How to change a contract: [docs/contracts.md](docs/contracts.md).
First-time accounts and keys: [docs/setup.md](docs/setup.md). Where each stream is up to:
[docs/handover/](docs/handover/).
