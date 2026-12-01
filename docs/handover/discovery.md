# Discovery handover

Owns `src/server/seo/`, `src/app/api/v1/`, `content/` and `src/copy/`. Also, by agreement with the
Lead: `src/app/robots.ts`, `src/app/sitemap.ts`, `src/app/llms.txt/` and `src/app/(site)/methodology/`.

## Done (phase 1)
- **Poll page head and JSON-LD** (`src/server/seo/poll.ts`): `pollMetadata(view)` gives title (the
  question), description (the answer-first sentence), absolute canonical, Open Graph dates.
  `pollJsonLd(view)` is one `@graph` with QAPage (each listed answer with `upvoteCount` = people),
  ItemList (the ranking), BreadcrumbList, licence and publisher. `<JsonLd data={...} />` prints it
  safely. `siteJsonLd()` (WebSite + Organization + SearchAction) is for the root layout.
- **Public API v1**: `GET /api/v1/polls/{slug}` and `GET /api/v1/polls?category=&cursor=`, mapped
  in `src/server/seo/public-api.ts` and parsed against the frozen contract before sending. CORS
  open, `s-maxage=60`, 301 for old slugs, 404/400/429 as the contract says, per-instance IP limit
  (120/min).
- **robots.txt** names 18 search and AI crawlers and lets them in; `/auth/`, `/admin/`, `/api/`
  (except `/api/v1/`) are off-limits.
- **sitemap.xml**: home, methodology, 20 states, every live poll with `lastmod`, cached 1 hour.
- **llms.txt**: what the site is, how to cite it, methodology and API, the top 50 polls with
  their current leader, every state. Cached 1 hour.
- **Methodology page** `/methodology`, words in `src/copy/methodology.ts`, TechArticle JSON-LD.
- **160 seed polls** in `content/seed-polls.ts`: 8 per state, 3 landmark + 5 local, all with
  real subtopics; slugs and template keys are derived from the question. `content/seed-polls.sql`
  is generated from it (idempotent; loaded and re-loaded cleanly into the real schema).
- **No-JavaScript check**: `node content/check-discovery.mjs <base-url>` fetches every poll in
  the sitemap as GPTBot and fails unless the server HTML carries the API's answer sentence, a
  self-canonical and QAPage JSON-LD.

## Next
- Interface's poll page: call `pollMetadata(view)` from `generateMetadata` and render
  `<JsonLd data={pollJsonLd(view)} />` plus `view.answerSentence` as the first paragraph, then run
  the check script against the preview. Each board row needs `id="answer-{rank}"` (the JSON-LD
  links to it).
- Lead: add `<JsonLd data={siteJsonLd()} />` to the root layout.
- Share images (`opengraph-image` per poll), monthly result history page, IndexNow pings on big
  moves (needs an Engine event), Vercel firewall rule for `/api/v1` rate limiting.
- Load the seeds on production once Supabase exists: `psql "$DATABASE_URL" -f content/seed-polls.sql`.
- Rulebook final words (first draft still stands).

## Blocked
- Nothing. Pages run on fixtures until `GOATS_DATA=live`.
