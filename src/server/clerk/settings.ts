/**
 * The Clerk's tunable limits, read from app_settings ("ai" and "daily_ballot"). Defaults match
 * the reference-data migration so a missing row never turns the safety rules off.
 */
import { z } from "zod";

export const AiSettings = z.object({
  /** Limit for calls made while a voter waits (question review, moderation, merge review). */
  timeoutMs: z.number().int().positive().default(3000),
  monthlyBudgetUsd: z.number().nonnegative().default(5),
  autoMergeConfidence: z.number().min(0).max(1).default(0.95),
  /** Inline work: review, moderation, merges. */
  fastModel: z.string().default("claude-haiku-5-5"),
  /** Background editorial work: Daily Ballot drafts and the playbook. Haiku too: the budget is minimal. */
  editorModel: z.string().default("claude-haiku-5-5"),
  /** Limit for background (cron) calls, where nobody is waiting. */
  backgroundTimeoutMs: z.number().int().positive().default(30_000),
  /** Voyage model; must return 1024 dimensions to match polls.embedding. */
  embeddingModel: z.string().default("voyage-3.5"),
  embeddingDimensions: z.literal(1024).default(1024),
});
export type AiSettings = z.infer<typeof AiSettings>;

export const BallotSettings = z.object({
  publishUtc: z.string().regex(/^\d{2}:\d{2}$/).default("12:00"),
  perDay: z.number().int().positive().default(2),
  autopilot: z.boolean().default(false),
});
export type BallotSettings = z.infer<typeof BallotSettings>;

/** Parse a stored settings value, falling back to the defaults field by field. */
export function parseAiSettings(value: unknown): AiSettings {
  const parsed = AiSettings.safeParse(value ?? {});
  return parsed.success ? parsed.data : AiSettings.parse({});
}

export function parseBallotSettings(value: unknown): BallotSettings {
  const parsed = BallotSettings.safeParse(value ?? {});
  return parsed.success ? parsed.data : BallotSettings.parse({});
}
