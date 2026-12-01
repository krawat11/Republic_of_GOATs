/**
 * What the Clerk does when an event or cron fires. Plain async functions, so they can be tested
 * without Inngest; src/inngest/ wraps each one in a durable function.
 *
 * The Clerk never removes a voter's text or applies a merge itself. It raises a report for the
 * marshals, or asks the engine (EngineJobs) to merge when it is sure and the alias is not
 * ambiguous.
 */
import type { Id, IsoDate } from "@/contracts/domain";
import type { EngineJobs } from "@/contracts/engine";
import type { ModerationKind } from "@/contracts/clerk";
import { PICK_PREFIX } from "./ballot";
import type { createClerk } from "./create";
import { canAutoMerge } from "./merges";

type ClerkInstance = ReturnType<typeof createClerk>;

export const isoDate = (d: Date): IsoDate => d.toISOString().slice(0, 10) as IsoDate;
export const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);

// ---------------------------------------------------------------------------
// Motions reviewed in the background
// ---------------------------------------------------------------------------

export type MotionOutcome = "live" | "rejected" | "duplicate" | "queued" | "skipped";

/**
 * A motion the engine stored as under_review (usually because the inline review timed out).
 * Approve and reject are applied; "review" and fallbacks stay under_review with a report.
 */
export async function reviewSubmittedMotion(clerk: ClerkInstance, pollId: Id): Promise<MotionOutcome> {
  const { store } = clerk.runner;
  const poll = await store.getPollForReview(pollId);
  if (!poll || poll.status !== "under_review") return "skipped";
  if (!poll.templateKey) {
    await store.openClerkReport({ targetType: "poll", targetId: pollId, reason: "Clerk: motion has no template, needs a marshal" });
    return "queued";
  }

  const embedding = poll.hasEmbedding ? null : await clerk.embedQuestion(poll.question);
  if (embedding) await store.setPollEmbedding(pollId, embedding);
  const byVector = embedding ? await store.findSimilarLivePolls(embedding, 20, pollId) : [];
  const byText = await store.findLivePollsByText(poll.question, 10);
  const similar = [...new Map([...byVector, ...byText].map((p) => [p.slug, p])).values()].slice(0, 20);

  const result = await clerk.reviewQuestion({
    question: poll.question,
    templateKey: poll.templateKey,
    slotValues: poll.slotValues,
    categorySlug: poll.categorySlug,
    subtopicSlug: poll.subtopicSlug ?? undefined,
    similar,
  });

  const placement = { question: result.question, categorySlug: result.categorySlug, subtopicSlug: result.subtopicSlug, aiRunId: result.aiRunId };
  if (!result.fallback && result.verdict === "approve") {
    await store.applyPollReview(pollId, { status: "live", reason: result.reason, ...placement });
    return "live";
  }
  if (!result.fallback && (result.verdict === "reject" || result.verdict === "duplicate")) {
    const reason = result.verdict === "duplicate" ? `${result.reason} (same as /p/${result.duplicateOf})` : result.reason;
    await store.applyPollReview(pollId, { status: "rejected", reason, ...placement });
    return result.verdict === "duplicate" ? "duplicate" : "rejected";
  }
  await store.openClerkReport({ targetType: "poll", targetId: pollId, reason: `Clerk: motion needs a marshal. ${result.reason}` });
  return "queued";
}

// ---------------------------------------------------------------------------
// Second look at posted text
// ---------------------------------------------------------------------------

export async function secondLook(clerk: ClerkInstance, kind: ModerationKind, id: Id): Promise<"allow" | "reported" | "gone"> {
  const { store } = clerk.runner;
  const item =
    kind === "argument"
      ? await store.getArgumentForModeration(id)
      : kind === "reply"
        ? await store.getReplyForModeration(id)
        : await store.getAnswerForModeration(id);
  if (!item) return "gone";
  const result = await clerk.moderate(item.text, kind, { pollQuestion: item.pollQuestion });
  if (result.decision === "allow") return "allow";
  const labels = result.labels.length ? ` [${result.labels.join(", ")}]` : "";
  const what = result.decision === "block" ? "would block" : "unsure";
  await store.openClerkReport({ targetType: kind, targetId: id, reason: `Clerk ${what}${labels}: ${result.reason}` });
  return "reported";
}

// ---------------------------------------------------------------------------
// Merges
// ---------------------------------------------------------------------------

export async function reviewMerges(
  clerk: ClerkInstance,
  jobs: Pick<EngineJobs, "mergeAnswers">,
  pollId: Id,
  flagged?: { answerId: Id; sameAsAnswerId: Id },
): Promise<{ merged: number; queued: number }> {
  const { store } = clerk.runner;
  const [settings, result, context] = await Promise.all([
    clerk.runner.aiSettings(),
    clerk.proposeMerges(pollId),
    store.getMergeContext(pollId),
  ]);
  const name = (id: Id) => context?.answers.find((a) => a.id === id)?.displayName ?? id;
  let merged = 0;
  let queued = 0;
  const merging = new Set<Id>();

  for (const p of result.proposals) {
    // Never fold into something that is itself being folded away in this pass.
    if (canAutoMerge(p, result, settings.autoMergeConfidence) && !merging.has(p.intoAnswerId)) {
      const outcome = await jobs.mergeAnswers({
        fromAnswerId: p.fromAnswerId,
        intoAnswerId: p.intoAnswerId,
        actor: { kind: "clerk", aiRunId: result.aiRunId },
        reason: p.reason,
      });
      if (outcome.kind === "ok") {
        merging.add(p.fromAnswerId);
        merged++;
        continue;
      }
    }
    const status = await store.openClerkReport({
      targetType: "answer",
      targetId: p.fromAnswerId,
      reason: `Clerk: merge "${name(p.fromAnswerId)}" into "${name(p.intoAnswerId)}"? ${p.ambiguous ? "Ambiguous. " : ""}${p.reason} (confidence ${p.confidence.toFixed(2)}, into ${p.intoAnswerId})`,
    });
    if (status === "opened") queued++;
  }

  if (flagged) {
    const covered = result.proposals.some(
      (p) =>
        (p.fromAnswerId === flagged.answerId && p.intoAnswerId === flagged.sameAsAnswerId) ||
        (p.fromAnswerId === flagged.sameAsAnswerId && p.intoAnswerId === flagged.answerId),
    );
    if (!covered) {
      const status = await store.openClerkReport({
        targetType: "answer",
        targetId: flagged.answerId,
        reason: `Voters flagged "${name(flagged.answerId)}" as the same as "${name(flagged.sameAsAnswerId)}"; the Clerk wasn't sure (into ${flagged.sameAsAnswerId})`,
      });
      if (status === "opened") queued++;
    }
  }
  return { merged, queued };
}

export async function reportSurge(clerk: ClerkInstance, input: { pollId: Id; answerId: Id; ratio: number }) {
  return clerk.runner.store.openClerkReport({
    targetType: "poll",
    targetId: input.pollId,
    reason: `Surge: an answer (${input.answerId}) gained ${input.ratio.toFixed(1)}x its normal hourly rate. Check for brigading.`,
  });
}

// ---------------------------------------------------------------------------
// Crons
// ---------------------------------------------------------------------------

export async function nightly(clerk: ClerkInstance, jobs: Pick<EngineJobs, "recomputeTallies" | "writeSnapshots" | "mergeAnswers">) {
  const now = clerk.runner.now();
  const yesterday = isoDate(addDays(now, -1));
  const tallies = await jobs.recomputeTallies();
  const snapshots = await jobs.writeSnapshots(yesterday);
  const polls = await clerk.runner.store.pollsWithNewAnswersSince(addDays(now, -1));
  let merged = 0;
  let queued = 0;
  for (const pollId of polls) {
    const r = await reviewMerges(clerk, jobs, pollId);
    merged += r.merged;
    queued += r.queued;
  }
  const scored = await clerk.scoreBallot(yesterday);
  return { tallies, snapshots, merges: { polls: polls.length, merged, queued }, scored };
}

/** Publish the day's approved house questions (or, on autopilot, the Clerk's picks). */
export async function publishDailyBallot(clerk: ClerkInstance, jobs: Pick<EngineJobs, "publishBallotCandidate">, date: IsoDate) {
  const settings = await clerk.runner.ballotSettings();
  const candidates = await clerk.runner.store.ballotCandidatesFor(date);
  let toPublish = candidates.filter((c) => c.status === "approved");
  if (!toPublish.length && settings.autopilot) {
    toPublish = candidates.filter((c) => c.status === "proposed" && c.reason?.startsWith(PICK_PREFIX));
  }
  const published: Id[] = [];
  for (const c of toPublish.slice(0, settings.perDay)) {
    const result = await jobs.publishBallotCandidate(c.id);
    if (result.kind === "published") published.push(c.id);
  }
  return { published, waitingForApproval: !toPublish.length && candidates.length > 0 };
}

/** The Speaker approved a candidate after publish time: publish it now instead of tomorrow. */
export async function onBallotApproved(
  clerk: ClerkInstance,
  jobs: Pick<EngineJobs, "publishBallotCandidate">,
  input: { candidateId: Id; date: IsoDate },
) {
  const settings = await clerk.runner.ballotSettings();
  const now = clerk.runner.now();
  const [hours, minutes] = settings.publishUtc.split(":").map(Number);
  const publishAt = new Date(`${input.date}T00:00:00Z`);
  publishAt.setUTCHours(hours, minutes);
  if (input.date !== isoDate(now) || now < publishAt) return { published: false };
  const result = await jobs.publishBallotCandidate(input.candidateId);
  return { published: result.kind === "published" };
}
