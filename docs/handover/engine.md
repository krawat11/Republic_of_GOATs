# Engine handover

Owns `src/server/engine/` and `src/app/admin/`.

## Done (phase 1, engine PR)
- `Engine` and `EngineJobs` from `src/contracts/engine.ts`, built in `src/server/engine/` with
  `createEngine(deps)`. `realEngine` / `realEngineJobs` in `index.ts` are lazy, so nothing
  connects until `GOATS_DATA=live`.
- Rules (`rules.ts`, pure, unit-tested): voice = 1 + min(u^0.5, 0.1 N) rounded to 4 dp, seconds
  eligibility, seats (2% + 5 people, 3 people under 50 voters, exit under 1.5% for 7 days),
  board order, 24-hour change rule, answer sentence, slugs.
- Live tallies (`tally.ts`): every vote, switch, second and case deletion locks the poll row,
  reads the affected voters' contributions before and after the raw write and moves
  `poll_tallies` by the difference, all in one transaction. Weights are integer 1/10,000 units,
  so live sums and the recompute match exactly. In polls under 100 voters (where the 10% cap can
  bind) a new voter also refreshes every capped voice.
- Matching (`matching.ts`): picked answer/entity, exact normalised match, alias and library match,
  "Which Ronaldo?" for ambiguous aliases, "Did you mean" via pg_trgm, then a new answer (moderated
  first through the Clerk; Clerk failures mean "queue", never block).
- Recompute (`recompute.ts`, `jobs.ts`): rebuilds counters, tallies, shares, seats and ranks from
  raw tables, logs drift to `mod_actions`, demotes answers 7 days under the exit line. Merges and
  unmerges (undo uses the vote/argument ids stored on the merge's `mod_actions` row), snapshots,
  Daily Ballot publishing.
- Reads: poll view, cards with badges, landing rows, navigation, category page, rank history,
  typeahead (text match only), cases, replies, passport, search with "Ask this question",
  templates, poll cards, slug redirects, notifications, ask eligibility, submitQuestion.
- Tests: `rules.test.ts` (pure, always runs), `engine.db.test.ts` and `tally.gate-b.test.ts`
  (real Postgres, skipped unless `ENGINE_TEST_DATABASE_URL` is set). Gate B at 10,000 random
  moves: drift 0.

## Running the database tests
`ENGINE_TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54322/postgres npm test`
(after `npm run db:start`), or any Postgres 16 with pg_trgm, unaccent, citext and pgvector.
`GATE_B_OPS=10000` for the full gate run (~1 minute). The harness builds a template database
from `testing/supabase-shim.sql` plus every migration and gives each test file its own copy.

## Asked of the Lead (contract)
- `CastVoteInput.confirmNew?: boolean`: without it a voter who means a different person than the
  "Did you mean" suggestion can never add their answer. The engine already reads it.
- `EditArgumentResult` needs a `too_short` kind (a case edited under 80 characters). Interim:
  `blocked` with reason `moderation` and a plain message.
- `AnswerOption.hint` ("Portugal, b. 1985") has no column; always null until entities get one.
- CI: add a step that runs `npm test` with `ENGINE_TEST_DATABASE_URL` in the `database` job, so
  Gate B runs on every PR.

## Next
- Inngest: replace the logging `emit` in `index.ts` with the Clerk's client once it exists.
- Notifications beyond "won a seat": seconds received, overtaken, milestones.
- Power freeze is minimal: seconds stop moving weight while a poll is frozen and the recompute
  skips frozen polls. Proper per-window handling comes with the trust work.
- Admin panel (`src/app/admin/`), moderation queue, strikes and bans, rate limits.
- Category shelves leave out polls with no subtopic (no shelf to put them on).

## Blocked
- Nothing. Live use waits on Gate A (Supabase project) and the contract items above.
