# Clerk handover

Owns `src/server/clerk/` and `src/inngest/`.

## Done (PR: Clerk phase 1)
- `Clerk` from `src/contracts/clerk.ts` is built (`src/server/clerk/index.ts` exports `clerk`).
  Rules run first, Claude second, guards on Claude's answer third. Every call writes one
  `ai_runs` row (rule-only decisions too, as model `rules`), checks the monthly budget, and on
  timeout / error / refusal / over budget returns "review" or "queue". Never approve or allow.
- Models from `app_settings.ai`: `fastModel` (claude-haiku-5-5) for anything a voter waits on,
  with `timeoutMs` (3 s); `editorModel` (claude-haiku-5-5 since 2026-12-02: Keshav wants the cheapest model; budget $5/month) for the Daily Ballot and playbook,
  with `backgroundTimeoutMs` (30 s).
- Embeddings: Claude has none, so `embedQuestion` uses Voyage `voyage-3.5` at 1024 dimensions.
  Without `VOYAGE_API_KEY` it returns null and background review falls back to trigram search.
- Merges: alias library + spelling + shared-word rules find pairs and flag ambiguity ("Ronaldo"
  when two Ronaldos exist, "Schumacher", "Jordan"); Claude judges; ambiguity from either side
  blocks auto-merge. Auto-merge only through `EngineJobs.mergeAnswers` with a clerk actor.
- Async jobs never remove text: they open a `reports` row (source "clerk") for the marshals.
- Daily Ballot: debate score 0-10 (vote-through, arguments per vote, closeness of top two,
  shares, spread, volume), 10 drafts from the editor model, 2 picks from different states
  (stored as `picked`), weekly playbook rewrite.
- Inngest: one function per event in `GoatsEvents` and per cron in `CRONS` except the email
  digest (belongs with notifications).
- Gate B sets in `src/server/clerk/eval/`: 50 motions, 100 posts, 6 merge polls.
  Run live with `CLERK_EVAL=1 ANTHROPIC_API_KEY=... npm run clerk:eval`.

## Next
- Run the Gate B eval with a real key and tune prompts until it passes.
- After Lead wiring: run one end-to-end motion, case and merge against a local database.

## Needs from the Lead
- Done in e3a0cd6: `engineJobs` export, env keys, background motion review confirmed,
  `ballot_candidates.picked`, ai settings row. Still to come: the `/api/inngest` route on merge.

## Blocked
- Live eval needs `ANTHROPIC_API_KEY` (and ideally `VOYAGE_API_KEY`).
