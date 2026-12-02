/**
 * Merge review. Rules find candidate pairs (alias library, spelling distance, shared words) and
 * mark the ones that are ambiguous on their own ("Ronaldo" when two Ronaldos exist). Claude then
 * judges each pair. Ambiguity from EITHER side wins: an ambiguous pair is never auto-merged,
 * whatever the confidence. The engine applies merges; the Clerk only proposes.
 */
import { z } from "zod";
import type { Id } from "@/contracts/domain";
import type { ClerkMeta, MergeProposal } from "@/contracts/clerk";
import { MERGE_SYSTEM } from "./prompts";
import { quote, type Runner } from "./runner";
import type { AliasRow, MergeAnswer } from "./store";
import { isTokenSubset, sameTokens, similarity } from "./text";

const MAX_PAIRS = 30;
const FALLBACK_CONFIDENCE_CAP = 0.5;

export type Candidate = {
  from: MergeAnswer;
  into: MergeAnswer;
  /** Why the rules picked this pair. */
  signal: "alias" | "same_words" | "spelling" | "short_name";
  strength: number;
  /** Rules say FROM could mean more than one thing. */
  ambiguous: boolean;
};

export const MergeOutput = z.object({
  pairs: z.array(
    z.object({
      pair: z.number().int(),
      same: z.boolean(),
      ambiguous: z.boolean(),
      confidence: z.number(),
      reason: z.string(),
    }),
  ),
});
export type MergeOutput = z.infer<typeof MergeOutput>;

/** Bigger answer absorbs the smaller; a listed answer never folds into one in the lobby. */
function direction(a: MergeAnswer, b: MergeAnswer): [MergeAnswer, MergeAnswer] {
  if (a.status !== b.status) return a.status === "listed" ? [b, a] : [a, b];
  if (a.people !== b.people) return a.people < b.people ? [a, b] : [b, a];
  // Tie: the longer, fuller name is usually the canonical one ("Lionel Messi" over "Messi").
  if (a.displayName.length !== b.displayName.length) return a.displayName.length < b.displayName.length ? [a, b] : [b, a];
  return a.id < b.id ? [b, a] : [a, b];
}

/** Rules-only candidate pairs for one poll. Exported for tests. */
export function findCandidates(answers: MergeAnswer[], aliases: AliasRow[]): Candidate[] {
  const byAlias = new Map<string, AliasRow[]>();
  for (const alias of aliases) {
    const list = byAlias.get(alias.aliasNormalised) ?? [];
    list.push(alias);
    byAlias.set(alias.aliasNormalised, list);
  }
  const aliasInfo = (answer: MergeAnswer) => {
    const rows = byAlias.get(answer.normalised) ?? [];
    const entities = new Set(rows.map((r) => r.entityId));
    if (answer.entityId) entities.add(answer.entityId);
    return { entities, ambiguous: rows.some((r) => r.isAmbiguous) || entities.size > 1 };
  };

  // A short name that is contained in two or more different longer answers is ambiguous here.
  const containedIn = new Map<Id, number>();
  for (const a of answers) {
    containedIn.set(a.id, answers.filter((b) => b.id !== a.id && isTokenSubset(a.normalised, b.normalised)).length);
  }

  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  for (let i = 0; i < answers.length; i++) {
    for (let j = i + 1; j < answers.length; j++) {
      const a = answers[i];
      const b = answers[j];
      if (a.normalised === b.normalised) continue; // the unique index makes this impossible for active rows
      const infoA = aliasInfo(a);
      const infoB = aliasInfo(b);
      const sharedEntity = [...infoA.entities].some((e) => infoB.entities.has(e));
      const subset = isTokenSubset(a.normalised, b.normalised) || isTokenSubset(b.normalised, a.normalised);
      const spelling = similarity(a.normalised, b.normalised);

      let signal: Candidate["signal"] | null = null;
      let strength = 0;
      if (sharedEntity) [signal, strength] = ["alias", 1];
      else if (sameTokens(a.normalised, b.normalised)) [signal, strength] = ["same_words", 0.95];
      else if (spelling >= 0.75 && Math.min(a.normalised.length, b.normalised.length) >= 4) [signal, strength] = ["spelling", spelling];
      else if (subset) [signal, strength] = ["short_name", 0.7];
      if (!signal) continue;

      const [from, into] = direction(a, b);
      const key = `${from.id}>${into.id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const fromInfo = from === a ? infoA : infoB;
      const ambiguous = fromInfo.ambiguous || (containedIn.get(from.id) ?? 0) >= 2;
      candidates.push({ from, into, signal, strength, ambiguous });
    }
  }
  return candidates.sort((x, y) => y.strength - x.strength).slice(0, MAX_PAIRS);
}

/** Combine the rules and Claude's judgement. Exported for tests. */
export function combine(candidates: Candidate[], output: MergeOutput | null): MergeProposal[] {
  if (!output) {
    return candidates.map((c) => ({
      fromAnswerId: c.from.id,
      intoAnswerId: c.into.id,
      confidence: Math.min(c.strength, FALLBACK_CONFIDENCE_CAP),
      ambiguous: c.ambiguous,
      reason: `Needs a marshal (${c.signal.replace("_", " ")} match)`,
    }));
  }
  const proposals: MergeProposal[] = [];
  for (const judged of output.pairs) {
    const candidate = candidates[judged.pair];
    if (!candidate) continue;
    const ambiguous = candidate.ambiguous || judged.ambiguous;
    if (!judged.same && !ambiguous) continue; // clearly different things: nothing to propose
    proposals.push({
      fromAnswerId: candidate.from.id,
      intoAnswerId: candidate.into.id,
      confidence: Math.max(0, Math.min(1, judged.same && !ambiguous ? judged.confidence : Math.min(judged.confidence, FALLBACK_CONFIDENCE_CAP))),
      ambiguous,
      reason: judged.reason.trim().slice(0, 200) || candidate.signal,
    });
  }
  // One answer can only fold into one other: keep its most confident proposal.
  const best = new Map<Id, MergeProposal>();
  for (const p of proposals) {
    const current = best.get(p.fromAnswerId);
    if (!current || p.confidence > current.confidence) best.set(p.fromAnswerId, p);
  }
  return [...best.values()];
}

export async function proposeMerges(runner: Runner, pollId: Id): Promise<ClerkMeta & { proposals: MergeProposal[] }> {
  const context = await runner.store.getMergeContext(pollId);
  if (!context) {
    const aiRunId = await runner.rules({ task: "merge_review", subject: { type: "poll", id: pollId }, payload: { pollId }, output: { proposals: [] }, verdict: "no_poll" });
    return { aiRunId, fallback: false, proposals: [] };
  }
  const candidates = findCandidates(context.answers, context.aliases);
  const payload = {
    pollId,
    pairs: candidates.map((c) => ({ from: c.from.displayName, into: c.into.displayName, signal: c.signal, ambiguous: c.ambiguous })),
  };
  if (!candidates.length) {
    const aiRunId = await runner.rules({ task: "merge_review", subject: { type: "poll", id: pollId }, payload, output: { proposals: [] }, verdict: "none" });
    return { aiRunId, fallback: false, proposals: [] };
  }

  const answerList = context.answers.map((a) => `${a.displayName} (${a.people} voters)`).join("\n");
  const pairList = candidates.map((c, i) => `${i}. FROM "${c.from.displayName}" INTO "${c.into.displayName}"`).join("\n");
  const run = await runner.structured({
    task: "merge_review",
    subject: { type: "poll", id: pollId },
    payload,
    system: MERGE_SYSTEM,
    user: [
      quote("poll_question", context.pollQuestion),
      quote("answers", answerList),
      quote("pairs", pairList),
      "Judge every pair, using its number as `pair`.",
    ].join("\n\n"),
    schema: MergeOutput,
    maxTokens: 2048,
    lane: "inline",
    effort: "low",
    verdictOf: (o) => `${o.pairs.filter((p) => p.same).length} same of ${o.pairs.length}`,
  });
  return { ...run.meta, proposals: combine(candidates, run.output) };
}

/** Whether the engine may apply a proposal without a human. */
export function canAutoMerge(proposal: MergeProposal, meta: ClerkMeta, threshold: number): boolean {
  return !meta.fallback && !proposal.ambiguous && proposal.confidence >= threshold;
}
