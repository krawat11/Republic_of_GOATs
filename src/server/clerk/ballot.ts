/**
 * The Daily Ballot: score yesterday's house questions, draft tomorrow's, and rewrite the
 * editor's playbook weekly. Drafting and the playbook use the editor model in the background
 * lane (nobody is waiting). Scoring is arithmetic, no model call.
 */
import { z } from "zod";
import type { BallotDraft, ClerkMeta } from "@/contracts/clerk";
import type { IsoDate } from "@/contracts/domain";
import { BALLOT_SYSTEM, PLAYBOOK_SYSTEM } from "./prompts";
import { quote, type Runner } from "./runner";
import type { CategoryRow, HousePollStats, TemplateRow } from "./store";
import { checkSlots, fillTemplate, questionKey } from "./text";

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);

/**
 * Debate score, 0..10. What we want from a house question: people vote when they see the card,
 * they argue, they share, and the top two stay close. Weights sum to 1.
 */
export function debateScore(stats: Omit<HousePollStats, "pollId" | "question" | "categorySlug">) {
  const components = {
    voteThrough: clamp01(stats.votes / Math.max(stats.cardViews, 1) / 0.3),
    argumentRate: clamp01(stats.arguments / Math.max(stats.votes, 1) / 0.2),
    closeness: stats.topTwo ? clamp01(1 - (stats.topTwo[0] - stats.topTwo[1]) / 0.3) : 0,
    shareRate: clamp01(stats.shares / Math.max(stats.pageViews, 1) / 0.05),
    spread: clamp01(stats.answers / 10),
    volume: clamp01(Math.log10(stats.votes + 1) / 3),
  };
  const score =
    10 *
    (0.3 * components.voteThrough +
      0.25 * components.argumentRate +
      0.15 * components.closeness +
      0.1 * components.shareRate +
      0.1 * components.spread +
      0.1 * components.volume);
  return { score: Math.round(score * 1000) / 1000, components };
}

export async function scoreBallot(runner: Runner, date: IsoDate): Promise<{ scored: number }> {
  const polls = await runner.store.housePollStats(date);
  for (const poll of polls) {
    const { score, components } = debateScore(poll);
    await runner.store.upsertBallotScore({ pollId: poll.pollId, scoreDate: date, debateScore: score, components });
  }
  await runner.rules({
    task: "score_ballot",
    subject: { type: "ballot" },
    payload: { date },
    output: { scored: polls.length },
    verdict: `${polls.length} scored`,
  });
  return { scored: polls.length };
}

// ---------------------------------------------------------------------------
// Drafting
// ---------------------------------------------------------------------------

export const DraftOutput = z.object({
  candidates: z.array(
    z.object({
      templateKey: z.string(),
      slotValues: z.array(z.string()),
      categorySlug: z.string(),
      predictedScore: z.number(),
      reason: z.string(),
    }),
  ),
});
export type DraftOutput = z.infer<typeof DraftOutput>;

/** Keep only drafts that fit a real template and category and aren't already on the site. */
export function validateDrafts(
  output: DraftOutput,
  ctx: { templates: TemplateRow[]; categories: CategoryRow[]; existingQuestions: string[] },
): BallotDraft[] {
  const taken = new Set(ctx.existingQuestions.map(questionKey));
  const drafts: BallotDraft[] = [];
  for (const c of output.candidates) {
    const template = ctx.templates.find((t) => t.key === c.templateKey && t.isActive);
    const category = ctx.categories.find((cat) => cat.slug === c.categorySlug);
    if (!template || !category) continue;
    const slots = c.slotValues.map((s) => s.trim());
    if (checkSlots(template, slots).length) continue;
    const question = fillTemplate(template.pattern, slots);
    const key = questionKey(question);
    if (taken.has(key)) continue;
    taken.add(key);
    drafts.push({
      question,
      templateKey: template.key,
      slotValues: slots,
      categorySlug: category.slug,
      predictedScore: Math.max(0, Math.min(10, Math.round(c.predictedScore * 1000) / 1000)),
      reason: c.reason.trim().slice(0, 300),
    });
  }
  return drafts;
}

/** Highest predicted scores from different categories. [-1, -1] when fewer than two drafts. */
export function pickTwo(drafts: BallotDraft[]): [number, number] {
  const order = drafts.map((d, i) => ({ d, i })).sort((a, b) => b.d.predictedScore - a.d.predictedScore);
  const first = order[0];
  if (!first) return [-1, -1];
  const second = order.find((o) => o.d.categorySlug !== first.d.categorySlug);
  return second ? [first.i, second.i] : [-1, -1];
}

export async function draftDailyBallot(
  runner: Runner,
  date: IsoDate,
): Promise<ClerkMeta & { candidates: BallotDraft[]; picked: [number, number] }> {
  const [templates, categories, scores, existingQuestions, playbook] = await Promise.all([
    runner.store.listTemplates(),
    runner.store.listCategories(),
    runner.store.recentScores(60),
    runner.store.recentLiveQuestions(400),
    runner.store.latestPlaybook(),
  ]);

  const run = await runner.structured({
    task: "draft_ballot",
    subject: { type: "ballot" },
    payload: { date },
    system: BALLOT_SYSTEM,
    user: [
      `Draft candidates for ${date}.`,
      quote("playbook", playbook ?? "(no playbook yet: this is the first week; favour broad, famous rivalries)"),
      quote(
        "templates",
        templates.filter((t) => t.isActive).map((t) => `${t.key}: ${t.pattern}`).join("\n"),
      ),
      quote("categories", categories.map((c) => `${c.slug} (${c.name})`).join("\n")),
      quote(
        "recent_scores",
        scores.length
          ? scores.map((s) => `${s.scoreDate} | ${s.categorySlug} | ${s.debateScore.toFixed(1)} | ${s.question}`).join("\n")
          : "(none yet)",
      ),
      quote("recent_questions", existingQuestions.join("\n") || "(none yet)"),
    ].join("\n\n"),
    schema: DraftOutput,
    maxTokens: 8000,
    lane: "background",
    // Medium keeps a 10-question draft inside the 30-second background limit.
    effort: "medium",
    verdictOf: (o) => `${o.candidates.length} drafted`,
  });
  if (!run.output) return { ...run.meta, candidates: [], picked: [-1, -1] };

  const candidates = validateDrafts(run.output, { templates, categories, existingQuestions });
  const picked = pickTwo(candidates);
  await runner.store.replaceBallotCandidates(
    date,
    candidates.map((c, i) => ({
      ballotDate: date,
      question: c.question,
      templateId: templates.find((t) => t.key === c.templateKey)?.id ?? null,
      slotValues: c.slotValues,
      categoryId: categories.find((cat) => cat.slug === c.categorySlug)!.id,
      predictedScore: c.predictedScore,
      reason: c.reason,
      picked: picked.includes(i),
    })),
  );
  return { ...run.meta, candidates, picked };
}

// ---------------------------------------------------------------------------
// Playbook
// ---------------------------------------------------------------------------

const PlaybookOutput = z.object({ body: z.string() });

export async function writePlaybook(runner: Runner): Promise<ClerkMeta & { body: string }> {
  const [scores, previous] = await Promise.all([runner.store.recentScores(56), runner.store.latestPlaybook()]);
  const run = await runner.structured({
    task: "write_playbook",
    subject: { type: "playbook" },
    payload: { scores: scores.length },
    system: PLAYBOOK_SYSTEM,
    user: [
      quote("previous_playbook", previous ?? "(none yet)"),
      quote(
        "evidence",
        scores.length
          ? scores.map((s) => `${s.scoreDate} | ${s.categorySlug} | ${s.debateScore.toFixed(2)} | ${s.question}`).join("\n")
          : "(no scored house questions yet)",
      ),
    ].join("\n\n"),
    schema: PlaybookOutput,
    maxTokens: 4000,
    lane: "background",
    effort: "medium",
    verdictOf: () => "written",
  });
  // On failure keep last week's playbook rather than writing an empty one.
  if (!run.output || !run.output.body.trim()) return { ...run.meta, body: previous ?? "" };
  const body = run.output.body.trim();
  await runner.store.insertPlaybook(body);
  return { ...run.meta, body };
}
