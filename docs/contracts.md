# Contracts: rules of the road

The contracts were frozen at Gate A. Every stream codes against them instead of against each
other's code.

## Reading them

- Data shapes: `src/contracts/domain.ts`. Zod schemas with inferred types. "No page ever
  computes a ranking": pages read `PollView`.
- Engine: `src/contracts/engine.ts`. Reads take an optional viewer, writes take an `actor`
  from `getViewer()` (`src/lib/auth.ts`). Rule refusals come back as result unions, never throws.
- Clerk: `src/contracts/clerk.ts`. Slow, failed or over-budget AI calls return "review" or
  "queue". Never a silent approve.
- Who changes a poll's status: the engine creates motions as `under_review`. The Clerk's
  background review may move a poll from `under_review` to `live` or `rejected` (never from any
  other status), writing a `mod_actions` row with `actor_kind = 'clerk'`. Only marshals and the
  owner hide a live poll.
- Events and crons: `src/contracts/events.ts`. Payloads carry ids only.
- Public API v1: `src/contracts/api-v1.ts`. Frozen once shipped; additive changes only.
- Database: `supabase/migrations/`. Browsers can read public rows and write nothing. Every
  write is server code with the service role.
- Tokens: `src/styles/tokens.css`, exposed to Tailwind in `src/app/globals.css` (`bg-butter`,
  `text-ink`, `rounded-card`, `font-display`...). Coral is only for the #1 answer and the vote button.
- Fixtures: `fixtures/`. `import { fixtures } from "@fixtures"` for data, `engine` from
  `@/server` for calls (it is `fakeEngine` until `GOATS_DATA=live`).
- Copy: `src/copy/`. The Rulebook pop-up and the crawlable HTML read the same text.

## Changing one

1. Open an issue or message the Lead with what you need and why.
2. The Lead opens a **contract PR** that changes the contract file, the fixtures and the fake
   engine together, and merges it before any code that uses the change.
3. Every stream merges `main` into its branch the same day.

Schema changes are always a new migration file (`supabase/migrations/<timestamp>_<name>.sql`),
never an edit to a merged one. After a migration: `npm run db:start && npm run db:pull` and
commit the regenerated `src/db/`. CI fails if `src/db` drifts from the migrations.

## Vocabulary

People are **voters**, never citizens. In code and the database an upvote on an argument is an
`argument_upvote`; anywhere a person can see it, it is a **second**. Arguments are **cases**,
vote power is **voice**, a listed answer has **won a seat**, below the line is **the lobby**.
Full list: `src/copy/lexicon.ts`.
