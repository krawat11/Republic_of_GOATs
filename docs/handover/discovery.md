# Discovery handover

Owns `src/server/seo/`, `src/app/api/v1/`, `content/` and `src/copy/`.

## Start here
1. Public API v1 shapes: `src/contracts/api-v1.ts` (`PublicPoll`, `PublicPollList`). Build from
   `engine.getPollView` / `engine.listPollCards`; never query the database directly.
2. Poll pages must show the ranking and `answerSentence` with JavaScript off. JSON-LD (QAPage,
   ItemList), canonical URLs, slug redirects via `engine.resolveSlug`, sitemap, robots.txt open
   to AI crawlers, llms.txt, methodology page.
3. `src/copy/` has a first draft of the Rulebook, lexicon and messages from the Almanac render.
   You own the final words; keep "voters", never "citizens" (a test enforces it).
4. Seed content: 160 polls across the 20 categories in `supabase/migrations/*_reference_data.sql`.

## Done
- Nothing yet.
