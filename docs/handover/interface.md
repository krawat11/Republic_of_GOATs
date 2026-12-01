# Interface handover

Owns `src/components/`, `src/styles/`, `src/app/(site)/`.

## Start here
1. Tokens are in `src/styles/tokens.css`, mapped to Tailwind in `src/app/globals.css`. Visual
   reference: `design/goats-almanac.html` in the project files (the round-2 Almanac render).
   Interface-only CSS (pop-up motion) is `src/styles/interface.css`, imported by the site layout.
2. Data: guest-view reads go through `src/app/(site)/_lib/data.ts` (`"use cache"`, the cacheable
   page). Anything personal (your vote, seconds, "For you", eligibility) is fetched on the client
   through the server actions in `src/app/(site)/actions.ts` once the viewer is known.
3. Viewer: always `getSiteViewer()` from `_lib/viewer.ts`, never `getViewer()` directly. It wraps
   the Lead's `getViewer()` and adds **preview sign-in**: with no Supabase and `GOATS_DATA=fixtures`,
   `/dev/sign-in?as=firstSignUp|signedIn|guest` signs you in as a fixture voter via a cookie. It
   switches itself off as soon as Supabase is configured (the route 404s).
4. The fake engine's magic inputs reach every vote state: "ronaldo" (Which one?), "christiano"
   (Did you mean?), "flip" (too soon), "slur" (blocked), an unknown name (the lobby).

## How the pieces fit
- `layout.tsx`: `ViewerProvider` > `SignInSheetProvider` > `RulebookProvider`, nav, footer. The
  viewer streams in behind `<Suspense>` through `<ViewerBridge>`, so every page prerenders as the
  guest view (good for crawlers and Cache Components).
- Rulebook: native `<dialog>`, opened only by the top-nav link. It auto-opens once when
  `viewer.rulebookSeenAt` is null (end of first sign-up), with the coral banner and "Got it, take
  me to my vote"; closing calls `markRulebookSeenAction`. Its text is server-rendered into every
  page (inside the closed dialog), from `src/copy/rulebook.ts`.
- Guest vote: the vote box saves `{text, argument, answerId?, entityId?}` to sessionStorage
  (`goats:draft:<slug>`), opens the sign-in sheet with `next` = this page, and submits the draft
  when the person is back signed in and past the Rulebook. Tested end to end on preview sign-in.
- Poll page uses Discovery's `pollMetadata` and `<JsonLd data={pollJsonLd(view)} />`; board rows
  carry `id="answer-{rank}"`. `node content/check-discovery.mjs <url>` passes on a production build.

## Done (phase 1)
- Components: brand (goat mark, seal, passport art), buttons/chips/badges/avatars/share bars,
  segmented tabs, poll card + grid + shelf, board (weighted/headcount toggle, split-decision note,
  lobby row), vote box (typeahead, make your case, every result state), case card (seconds,
  replies, report, switched, update note), rank history chart, passport cover/stats/stamps, sign-in
  sheet, Rulebook pop-up, nav, footer, follow button, question maker.
- Pages: `/` landing, `/[category]` state page, `/[category]/[poll]` poll page (301 for old slugs
  and wrong category), `/states`, `/leaderboard` (Hall of GOATs), `/search`, `/passport/[username]`
  and `/passport`, `/ask`, 404, and the Gate B gallery at `/dev/components`.
- Checked at 390px and 1280px: no horizontal scroll on any page. `npm run check` and `next build` green.

## Next
- Case editing within 15 minutes, "Update:" note after the lock, delete (engine calls exist).
- Notifications (bell in the nav, `listNotifications` / `markNotificationsRead`).
- Sponsored card slot in landing rows (layout reserves nothing yet).
- Accessibility pass with axe on the gallery before Gate B sign-off.
- Gate C: swap `_lib/data.ts` reads to `cacheTag` per poll with the Lead.

## Requests to other streams
- Lead (contract): `BelowLine` has only a count and a combined share, so the "N more answers in
  the running" row can't list the lobby answers by name as the plan describes. Add
  `names: string[]` (no percentages) if we want that list.
- Discovery: `/methodology` lives outside `(site)`, so it has no nav, footer or Rulebook link.
  Moving it to `src/app/(site)/methodology/` gives it the site shell with no other change.
- Copy (Discovery): the lobby line in the vote box is composed in `VoteBox.tsx` because
  `voteMessages.inLobby` needs an "others" count that `MyVote` doesn't carry.

## Blocked
- Nothing.
