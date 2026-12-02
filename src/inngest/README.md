# src/inngest/ (Clerk stream)

Inngest client, functions and crons go here. Event names and payloads are fixed in
`src/contracts/events.ts` (`GoatsEvents`, `CRONS`). The Lead adds the `/api/inngest` route
and the Inngest keys to Vercel when the Clerk stream is ready to run jobs.
