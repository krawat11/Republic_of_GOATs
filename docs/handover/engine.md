# Engine handover

Owns `src/server/engine/` and `src/app/admin/`.

## Start here
1. Implement `Engine` and `EngineJobs` from `src/contracts/engine.ts` in `src/server/engine/`
   (replace the placeholder `realEngine`). Use `getDb()` from `src/db/client.ts`, and
   `db.transaction()` for every vote, switch, second, deletion and merge.
2. Read rule numbers from `app_settings` (seeded in `supabase/migrations/*_reference_data.sql`).
3. Normalising: `public.normalise()` in SQL and `src/lib/normalise.ts` are the same function.
4. Gate B test: 10,000 random votes, switches and seconds give live tallies equal to
   `recomputeTallies`, and `voice(1|25|100, large N)` = 2, 6, 11.

## Done
- Nothing yet.
