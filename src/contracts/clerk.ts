/**
 * Contract 3: Clerk functions and events (the AI).
 *
 * Owner: Lead (shape). Built by: Clerk in src/server/clerk/ and src/inngest/.
 * Called by: Engine (reviewQuestion, moderate) and the crons.
 *
 * Rules every implementation follows:
 * - Every AI call has a 3-second limit (app_settings.ai.timeoutMs). If the model is slow, fails,
 *   or the monthly budget is spent, the answer is "queue for a human": verdict "review" or
 *   decision "queue". NEVER a silent approve or allow.
 * - Every call writes one ai_runs row with model, tokens, cost and latency, and returns its id.
 * - Ambiguous aliases ("Ronaldo") are never auto-merged, whatever the confidence.
 * - Server only. Uses ANTHROPIC_API_KEY from the environment; never sent to a browser.
 */
import type { Id, IsoDate } from "./domain";

export type ClerkMeta = {
  /** The ai_runs row for this call. */
  aiRunId: Id;
  /** True when the answer is the safe fallback (timeout, error, over budget). */
  fallback: boolean;
};

// ----- Question review -----

export type ReviewQuestionInput = {
  question: string;
  templateKey: string;
  slotValues: string[];
  categorySlug: string;
  subtopicSlug?: string;
  /** The 20 most similar existing live polls (by embedding), supplied by the engine. */
  similar: { slug: string; question: string; voters: number }[];
};
export type ReviewQuestionResult = ClerkMeta & {
  verdict: "approve" | "duplicate" | "reject" | "review";
  /** Tidied wording (capitalisation, plurals). Same as input when unchanged. */
  question: string;
  /** Corrected placement. */
  categorySlug: string;
  subtopicSlug: string | null;
  /** Slug of the existing poll when verdict is "duplicate". */
  duplicateOf: string | null;
  /** Plain-language reason, shown to the author on reject/review. */
  reason: string;
};

// ----- Moderation -----

export type ModerationKind = "argument" | "reply" | "answer";
export type ModerateResult = ClerkMeta & {
  decision: "allow" | "block" | "queue";
  /** Shown to the writer on block. */
  reason: string;
  /** spam, slur, harassment, personal_info, off_topic, ... */
  labels: string[];
};

// ----- Merge review -----

export type MergeProposal = {
  fromAnswerId: Id;
  intoAnswerId: Id;
  /** 0..1. Above app_settings.ai.autoMergeConfidence AND unambiguous = merge automatically. */
  confidence: number;
  ambiguous: boolean;
  reason: string;
};

// ----- Daily Ballot -----

export type BallotDraft = {
  question: string;
  templateKey: string;
  slotValues: string[];
  categorySlug: string;
  predictedScore: number;
  reason: string;
};

export interface Clerk {
  reviewQuestion(input: ReviewQuestionInput): Promise<ReviewQuestionResult>;
  moderate(text: string, kind: ModerationKind, context?: { pollQuestion?: string }): Promise<ModerateResult>;
  /** Compares new answers in a poll against its existing ones. Proposals only; the engine applies. */
  proposeMerges(pollId: Id): Promise<ClerkMeta & { proposals: MergeProposal[] }>;
  /** 1024-dimension embedding for duplicate-question search (polls.embedding). Null on failure. */
  embedQuestion(question: string): Promise<number[] | null>;
  /** Score yesterday's house questions (debate score) into ballot_scores. */
  scoreBallot(date: IsoDate): Promise<{ scored: number }>;
  /** Draft 10 candidates, pick 2 from different categories, store as ballot_candidates. */
  draftDailyBallot(date: IsoDate): Promise<ClerkMeta & { candidates: BallotDraft[]; picked: [number, number] }>;
  /** Weekly: rewrite the editor playbook from the scores. */
  writePlaybook(): Promise<ClerkMeta & { body: string }>;
}
