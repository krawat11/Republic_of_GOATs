/**
 * Everything the Clerk reads from or writes to the database, as one interface. The real one is
 * db-store.ts (Drizzle, service role); tests use an in-memory fake. Keeping SQL out of the rules
 * means every rule can be tested without Postgres.
 *
 * The Clerk writes only its own records: ai_runs, ballot_candidates, ballot_scores,
 * editor_playbook, reports it raises (source "clerk") and, for motions it reviews in the
 * background, the poll's review status. Votes, merges and publishing go through EngineJobs.
 */
import type { Id, IsoDate } from "@/contracts/domain";

export type AiTask =
  | "review_question"
  | "moderate"
  | "merge_review"
  | "draft_ballot"
  | "score_ballot"
  | "write_playbook"
  | "embed";
export type AiRunStatus = "ok" | "timeout" | "error" | "over_budget";

export type AiRunRow = {
  task: AiTask;
  model: string;
  subjectType?: string | null;
  subjectId?: Id | null;
  input: unknown;
  output?: unknown;
  verdict?: string | null;
  status: AiRunStatus;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
};

export type SlotSpec = { label: string; min?: number; max?: number; example?: string };
export type TemplateRow = { id: Id; key: string; pattern: string; slotSpecs: SlotSpec[]; isActive: boolean };
export type CategoryRow = {
  id: Id;
  slug: string;
  name: string;
  groupSlug: string;
  subtopics: { id: Id; slug: string; name: string }[];
};

export type PollForReview = {
  id: Id;
  question: string;
  templateKey: string | null;
  slotValues: string[];
  categorySlug: string;
  subtopicSlug: string | null;
  status: "live" | "under_review" | "rejected" | "hidden";
  hasEmbedding: boolean;
};

export type MergeAnswer = {
  id: Id;
  displayName: string;
  normalised: string;
  status: "pending" | "listed";
  entityId: Id | null;
  /** Head count from poll_tallies (0 when not tallied yet). */
  people: number;
};
export type AliasRow = { entityId: Id; aliasNormalised: string; isAmbiguous: boolean };

export type TextForModeration = { text: string; pollId: Id; pollQuestion: string } | null;

export type HousePollStats = {
  pollId: Id;
  question: string;
  categorySlug: string;
  cardViews: number;
  pageViews: number;
  votes: number;
  arguments: number;
  shares: number;
  /** Shares of the top two answers, 0..1, from poll_tallies. Null when fewer than two. */
  topTwo: [number, number] | null;
  answers: number;
};

export type ScoredQuestion = {
  question: string;
  categorySlug: string;
  scoreDate: IsoDate;
  debateScore: number;
};

export type BallotCandidateInsert = {
  ballotDate: IsoDate;
  question: string;
  templateId: Id | null;
  slotValues: string[];
  categoryId: Id;
  predictedScore: number;
  reason: string;
  /** One of the Clerk's two picks for the day. */
  picked: boolean;
};

export type ReportInsert = {
  targetType: "poll" | "answer" | "argument" | "reply" | "user";
  targetId: Id;
  reason: string;
};

export interface ClerkStore {
  // settings and spend
  getSetting(key: "ai" | "daily_ballot"): Promise<unknown>;
  /** Sum of ai_runs.cost_usd since the given instant. */
  spendSince(since: Date): Promise<number>;
  insertAiRun(row: AiRunRow): Promise<Id>;

  // reference data
  listCategories(): Promise<CategoryRow[]>;
  listTemplates(): Promise<TemplateRow[]>;

  // question review
  getPollForReview(pollId: Id): Promise<PollForReview | null>;
  /** Live polls nearest to this embedding (cosine), excluding one poll. */
  findSimilarLivePolls(embedding: number[], limit: number, excludePollId?: Id): Promise<{ slug: string; question: string; voters: number }[]>;
  /** Live polls whose normalised question matches (exact-duplicate guard when embeddings fail). */
  findLivePollsByText(question: string, limit: number): Promise<{ slug: string; question: string; voters: number }[]>;
  setPollEmbedding(pollId: Id, embedding: number[]): Promise<void>;
  /** Only moves a poll that is still under_review. Returns false when it had already moved. */
  applyPollReview(
    pollId: Id,
    review: { status: "live" | "rejected" | "under_review"; reason: string; question: string; categorySlug: string; subtopicSlug: string | null; aiRunId: Id },
  ): Promise<boolean>;

  // moderation
  getArgumentForModeration(argumentId: Id): Promise<TextForModeration>;
  getReplyForModeration(replyId: Id): Promise<TextForModeration>;
  getAnswerForModeration(answerId: Id): Promise<TextForModeration>;
  /** Opens a report from the Clerk unless an open Clerk report on the same target exists. */
  openClerkReport(report: ReportInsert): Promise<"opened" | "exists">;

  // merges
  getMergeContext(pollId: Id): Promise<{ categoryId: Id | null; pollQuestion: string; answers: MergeAnswer[]; aliases: AliasRow[] } | null>;
  /** Polls that got a new answer since the given instant (nightly merge sweep). */
  pollsWithNewAnswersSince(since: Date): Promise<Id[]>;

  // Daily Ballot
  housePollStats(date: IsoDate): Promise<HousePollStats[]>;
  upsertBallotScore(row: { pollId: Id; scoreDate: IsoDate; debateScore: number; components: Record<string, number> }): Promise<void>;
  recentScores(days: number): Promise<ScoredQuestion[]>;
  recentLiveQuestions(limit: number): Promise<string[]>;
  latestPlaybook(): Promise<string | null>;
  insertPlaybook(body: string): Promise<void>;
  /** Replaces any still-proposed candidates for that date. */
  replaceBallotCandidates(date: IsoDate, rows: BallotCandidateInsert[]): Promise<Id[]>;
  ballotCandidatesFor(date: IsoDate): Promise<{ id: Id; status: "proposed" | "approved" | "rejected" | "published"; picked: boolean }[]>;
}
