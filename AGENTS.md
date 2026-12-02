<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Republic of GOATs: rules for every agent

- Read README.md (streams, folders you own) and docs/contracts.md before writing code.
- Edit only the folders your stream owns. Anything else is a request to the Lead.
- Code against src/contracts/, never another stream's internals. Contracts change only via a Lead contract PR.
- People are "voters", never "citizens". Seconds, cases, voice: see src/copy/lexicon.ts.
- Browsers never write to the database. All writes go through server code (the engine).
- No secrets in the repo. Keys live in Vercel, Supabase and GitHub settings.
- Before a PR: `npm run check`. Database changes: new migration + `npm run db:pull`.
- At the end of a session, update docs/handover/<stream>.md: done, next, blocked.
