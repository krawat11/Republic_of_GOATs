/**
 * In-memory fakes for the Clerk's tests and the Gate B eval. Not used in production.
 */
import type { Id, IsoDate } from "@/contracts/domain";
import { normalise } from "@/lib/normalise";
import type { Embedder, ModelClient, ModelOutcome, StructuredRequest } from "./llm";
import type { AiRunRow, BallotCandidateInsert, CategoryRow, ClerkStore, MergeAnswer, AliasRow, PollForReview, ReportInsert, TemplateRow } from "./store";

export const TEMPLATES: TemplateRow[] = [
  { id: "t1", key: "greatest-of-all-time", pattern: "Who is the greatest {0} of all time?", slotSpecs: [{ label: "who", min: 2, max: 40 }], isActive: true },
  { id: "t2", key: "greatest-from", pattern: "Who is the greatest {0} from {1}?", slotSpecs: [{ label: "who", min: 2, max: 40 }, { label: "place", min: 2, max: 40 }], isActive: true },
  { id: "t3", key: "best-of-all-time", pattern: "What is the best {0} of all time?", slotSpecs: [{ label: "thing", min: 2, max: 40 }], isActive: true },
  { id: "t4", key: "best-of-the-era", pattern: "What is the best {0} of the {1}?", slotSpecs: [{ label: "thing", min: 2, max: 40 }, { label: "era", min: 2, max: 40 }], isActive: true },
  { id: "t5", key: "best-in-place", pattern: "What is the best {0} in {1}?", slotSpecs: [{ label: "thing", min: 2, max: 40 }, { label: "place", min: 2, max: 40 }], isActive: true },
  { id: "t6", key: "which-has-best", pattern: "Which {0} has the best {1}?", slotSpecs: [{ label: "kind", min: 2, max: 40 }, { label: "thing", min: 2, max: 40 }], isActive: true },
  { id: "t7", key: "best-for", pattern: "What is the best {0} for {1}?", slotSpecs: [{ label: "thing", min: 2, max: 40 }, { label: "who", min: 2, max: 40 }], isActive: true },
  { id: "t8", key: "greatest-by", pattern: "What is the greatest {0} by {1}?", slotSpecs: [{ label: "thing", min: 2, max: 40 }, { label: "by", min: 2, max: 40 }], isActive: true },
  { id: "t9", key: "most-influential", pattern: "Who is the most influential {0} of the {1}?", slotSpecs: [{ label: "who", min: 2, max: 40 }, { label: "era", min: 2, max: 40 }], isActive: true },
  { id: "t10", key: "most-underrated", pattern: "What is the most underrated {0}?", slotSpecs: [{ label: "thing", min: 2, max: 40 }], isActive: true },
  { id: "t11", key: "most-overrated", pattern: "What is the most overrated {0}?", slotSpecs: [{ label: "thing", min: 2, max: 40 }], isActive: true },
];

const cat = (slug: string, name: string, groupSlug: string, subtopics: string[]): CategoryRow => ({
  id: `c-${slug}`,
  slug,
  name,
  groupSlug,
  subtopics: subtopics.map((s) => ({ id: `s-${slug}-${s}`, slug: s, name: s })),
});

/** The launch categories from the reference-data migration. */
export const CATEGORIES: CategoryRow[] = [
  cat("football", "Football", "sport", ["players", "positions", "clubs-and-stadiums", "kits-and-design", "managers-and-officials", "moments"]),
  cat("basketball", "Basketball", "sport", ["players", "positions", "teams", "coaches", "moments"]),
  cat("tennis", "Tennis", "sport", ["players", "shots", "matches-and-rivalries"]),
  cat("motorsport", "Motorsport", "sport", ["drivers", "cars-and-teams", "circuits", "moments"]),
  cat("combat-sports", "Combat sports", "sport", ["boxing", "mma", "fights"]),
  cat("hip-hop", "Hip-hop", "music", ["artists", "albums", "songs-and-verses", "producers"]),
  cat("rock", "Rock", "music", ["bands", "musicians", "albums"]),
  cat("pop", "Pop", "music", ["artists", "songs", "videos"]),
  cat("movies", "Movies", "film-and-tv", ["films", "people", "craft", "characters"]),
  cat("tv-series", "TV series", "film-and-tv", ["series", "characters", "moments"]),
  cat("animation-and-anime", "Animation and anime", "film-and-tv", ["films", "anime", "characters"]),
  cat("video-games", "Video games", "games", ["games", "hardware", "design"]),
  cat("food", "Food", "food-and-drink", ["dishes", "cuisines", "street-food"]),
  cat("cities-and-travel", "Cities and travel", "places", ["cities", "transport", "nature"]),
  cat("architecture", "Architecture", "places", ["buildings", "architects", "structures"]),
  cat("books", "Books", "books", ["novels", "writers", "series", "adaptations"]),
  cat("history", "History", "history", ["people", "empires-and-states", "events"]),
  cat("science", "Science", "science-and-tech", ["scientists", "discoveries", "communicators"]),
  cat("tech", "Tech", "science-and-tech", ["inventions", "products", "software", "founders"]),
  cat("philosophy-and-ideas", "Philosophy and ideas", "ideas", ["philosophers", "ideas", "advice"]),
];

export class FakeStore implements ClerkStore {
  settings: Record<string, unknown> = {};
  spent = 0;
  runs: (AiRunRow & { id: Id })[] = [];
  reports: ReportInsert[] = [];
  polls = new Map<Id, PollForReview>();
  pollReviews: { pollId: Id; status: string; reason: string; question: string }[] = [];
  livePolls: { slug: string; question: string; voters: number }[] = [];
  texts = new Map<Id, { text: string; pollId: Id; pollQuestion: string }>();
  mergeContexts = new Map<Id, { categoryId: Id | null; pollQuestion: string; answers: MergeAnswer[]; aliases: AliasRow[] }>();
  scores: { pollId: Id; scoreDate: IsoDate; debateScore: number }[] = [];
  candidates: (BallotCandidateInsert & { id: Id; status: "proposed" | "approved" | "rejected" | "published" })[] = [];
  playbooks: string[] = [];

  async getSetting(key: string) {
    return this.settings[key] ?? null;
  }
  async spendSince() {
    return this.spent + this.runs.reduce((sum, r) => sum + r.costUsd, 0);
  }
  async insertAiRun(row: AiRunRow) {
    const id = `run-${this.runs.length + 1}`;
    this.runs.push({ ...row, id });
    return id;
  }
  async listCategories() {
    return CATEGORIES;
  }
  async listTemplates() {
    return TEMPLATES;
  }
  async getPollForReview(pollId: Id) {
    return this.polls.get(pollId) ?? null;
  }
  async findSimilarLivePolls() {
    return this.livePolls.slice(0, 20);
  }
  async findLivePollsByText(question: string) {
    const words = new Set(normalise(question).split(" "));
    return this.livePolls.filter((p) => normalise(p.question).split(" ").filter((w) => words.has(w)).length >= 3);
  }
  async setPollEmbedding() {}
  async applyPollReview(pollId: Id, review: { status: string; reason: string; question: string }) {
    const poll = this.polls.get(pollId);
    if (!poll || poll.status !== "under_review") return false;
    this.pollReviews.push({ pollId, ...review });
    poll.status = review.status as PollForReview["status"];
    return true;
  }
  async getArgumentForModeration(id: Id) {
    return this.texts.get(id) ?? null;
  }
  async getReplyForModeration(id: Id) {
    return this.texts.get(id) ?? null;
  }
  async getAnswerForModeration(id: Id) {
    return this.texts.get(id) ?? null;
  }
  async openClerkReport(report: ReportInsert) {
    if (this.reports.some((r) => r.targetId === report.targetId && r.reason === report.reason)) return "exists" as const;
    this.reports.push(report);
    return "opened" as const;
  }
  async getMergeContext(pollId: Id) {
    return this.mergeContexts.get(pollId) ?? null;
  }
  async pollsWithNewAnswersSince() {
    return [...this.mergeContexts.keys()];
  }
  async housePollStats() {
    return [];
  }
  async upsertBallotScore(row: { pollId: Id; scoreDate: IsoDate; debateScore: number }) {
    this.scores.push(row);
  }
  async recentScores() {
    return [];
  }
  async recentLiveQuestions() {
    return this.livePolls.map((p) => p.question);
  }
  async latestPlaybook() {
    return this.playbooks.at(-1) ?? null;
  }
  async insertPlaybook(body: string) {
    this.playbooks.push(body);
  }
  async replaceBallotCandidates(date: IsoDate, rows: BallotCandidateInsert[]) {
    this.candidates = this.candidates.filter((c) => !(c.ballotDate === date && c.status === "proposed"));
    const ids = rows.map((_, i) => `cand-${date}-${i}`);
    rows.forEach((row, i) => this.candidates.push({ ...row, id: ids[i], status: "proposed" }));
    return ids;
  }
  async ballotCandidatesFor(date: IsoDate) {
    return this.candidates.filter((c) => c.ballotDate === date).map((c) => ({ id: c.id, status: c.status, reason: c.reason }));
  }
}

/** A model that answers from a function, or fails the way you tell it to. */
export class FakeModel implements ModelClient {
  calls: StructuredRequest<unknown>[] = [];
  constructor(private readonly answer: (request: StructuredRequest<unknown>) => unknown | { fail: "timeout" | "error" | "refused" }) {}

  async structured<T>(request: StructuredRequest<T>): Promise<ModelOutcome<T>> {
    this.calls.push(request as StructuredRequest<unknown>);
    const usage = { inputTokens: 1000, outputTokens: 100 };
    const value = this.answer(request as StructuredRequest<unknown>);
    if (value && typeof value === "object" && "fail" in value) {
      return { status: (value as { fail: "timeout" | "error" | "refused" }).fail, usage, model: request.model, error: "fake failure" };
    }
    return { status: "ok", output: request.schema.parse(value), usage, model: request.model };
  }
}

export const fakeEmbedder: Embedder = {
  async embed(_text, { model }) {
    return { status: "ok", vector: Array.from({ length: 1024 }, () => 0.01), usage: { inputTokens: 10, outputTokens: 0 }, model };
  },
};
