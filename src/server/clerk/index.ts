/**
 * The Clerk (the AI): question review, moderation, merge review, embeddings and the Daily
 * Ballot. Implements src/contracts/clerk.ts.
 *
 * Every call: a time limit (app_settings.ai.timeoutMs for anything a voter waits on), one
 * ai_runs row with tokens and cost, and on timeout / error / refusal / no budget the answer is
 * "review" or "queue". Never a silent approve or allow.
 *
 * Built on first use, so importing this file needs no keys. Needs ANTHROPIC_API_KEY,
 * DATABASE_URL and, for duplicate search, VOYAGE_API_KEY (without it embedQuestion returns null
 * and review falls back to the exact-text duplicate check).
 */
import "server-only";
import type { Clerk } from "@/contracts/clerk";
import { getDb } from "@/db/client";
import { optionalServerEnv, serverEnv } from "@/lib/env";
import { createClerk } from "./create";
import { drizzleClerkStore } from "./db-store";
import { anthropicModelClient, voyageEmbedder, type Embedder } from "./llm";

const noEmbedder: Embedder = {
  async embed(_text, { model }) {
    return { status: "error", usage: { inputTokens: 0, outputTokens: 0 }, model, error: "VOYAGE_API_KEY is not set" };
  },
};

const voyageOrNone = (key: string | null): Embedder => (key ? voyageEmbedder(key) : noEmbedder);

let instance: ReturnType<typeof createClerk> | undefined;

export function getClerk(): ReturnType<typeof createClerk> {
  instance ??= createClerk({
    store: drizzleClerkStore(getDb()),
    model: anthropicModelClient(serverEnv("ANTHROPIC_API_KEY")),
    embedder: voyageOrNone(optionalServerEnv("VOYAGE_API_KEY")),
  });
  return instance;
}

export const clerk: Clerk = {
  reviewQuestion: (input) => getClerk().reviewQuestion(input),
  moderate: (text, kind, context) => getClerk().moderate(text, kind, context),
  proposeMerges: (pollId) => getClerk().proposeMerges(pollId),
  embedQuestion: (question) => getClerk().embedQuestion(question),
  scoreBallot: (date) => getClerk().scoreBallot(date),
  draftDailyBallot: (date) => getClerk().draftDailyBallot(date),
  writePlaybook: () => getClerk().writePlaybook(),
};

export { createClerk } from "./create";
export { canAutoMerge } from "./merges";
