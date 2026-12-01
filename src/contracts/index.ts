/**
 * The seven contracts frozen at Gate A, and where each one lives:
 *
 * 1. Database schema      supabase/migrations/*.sql   (typed: src/db/schema.ts, generated)
 * 2. Engine functions     src/contracts/engine.ts
 * 3. Clerk functions      src/contracts/clerk.ts + src/contracts/events.ts
 * 4. Public read API v1   src/contracts/api-v1.ts
 * 5. Design tokens        src/styles/tokens.css
 * 6. Fixtures             fixtures/*.json (checked by fixtures/fixtures.test.ts)
 * 7. Copy and lexicon     src/copy/
 *
 * Shared shapes for all of them: src/contracts/domain.ts.
 * Change any of these only through a contract PR from the Lead (docs/contracts.md).
 */
export * from "./domain";
export * from "./engine";
export * from "./clerk";
export * from "./events";
export * from "./api-v1";
