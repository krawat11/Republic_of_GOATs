# Interface handover

Owns `src/components/`, `src/styles/`, `src/app/(site)/`.

## Start here
1. Tokens are in `src/styles/tokens.css`, mapped to Tailwind in `src/app/globals.css`. Visual
   reference: `design/goats-almanac.html` in the project files (the round-2 Almanac render).
2. Data: `engine` from `@/server` (the fake engine until Gate C) and `fixtures` from `@fixtures`.
   Components take contract types (`PollCard`, `PollView`, `ArgumentView`...) as props.
3. The fake engine's magic inputs reach every vote state: "ronaldo" (Which one?), "christiano"
   (Did you mean?), "flip" (too soon), "slur" (blocked), an unknown name (the lobby).
4. Sign-in: call `signInWithGoogle` with a `next` path; keep the guest's typed answer in
   sessionStorage and submit it on return. Rulebook: show once when `viewer.rulebookSeenAt` is
   null, then call `markRulebookSeen`. Text comes from `src/copy/rulebook.ts`.
5. Replace the temporary `src/app/(site)/page.tsx`. Build the gallery at `/dev/components`.

## Done
- Nothing yet.
