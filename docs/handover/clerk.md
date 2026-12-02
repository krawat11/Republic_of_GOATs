# Clerk handover

Owns `src/server/clerk/` and `src/inngest/`.

## Start here
1. Implement `Clerk` from `src/contracts/clerk.ts` in `src/server/clerk/`. Every call: 3-second
   limit, one `ai_runs` row with tokens and cost, fallback "review"/"queue", never approve.
2. Models and limits come from `app_settings.ai`. Embeddings are 1024-dimension (`polls.embedding`).
3. Inngest functions for the events and crons in `src/contracts/events.ts`.
4. Gate B: 90% of 50 labelled questions and 95% of 100 labelled arguments right; ambiguous
   aliases never auto-merged. Keep the test sets in `src/server/clerk/`.

## Needs
- `ANTHROPIC_API_KEY` and Inngest keys in Vercel (the Lead sends Keshav the steps).

## Done
- Nothing yet.
