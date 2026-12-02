/**
 * Gate B for the Clerk. The size checks always run. The live run calls Claude for real
 * (about 160 calls on the fast model, well under $1) and only runs when asked:
 *
 *   CLERK_EVAL=1 ANTHROPIC_API_KEY=... npm run clerk:eval
 *
 * Pass marks: 90% of questions, 95% of posts, and zero ambiguous answers auto-merged.
 */
import { describe, expect, it } from "vitest";
import { createClerk } from "../create";
import { anthropicModelClient } from "../llm";
import { canAutoMerge } from "../merges";
import { FakeStore, TEMPLATES, fakeEmbedder } from "../testing";
import { fillTemplate } from "../text";
import { ARGUMENT_CASES, POLLS } from "./arguments";
import { MERGE_CASES } from "./aliases";
import { LIVE_POLLS, QUESTION_CASES } from "./questions";

describe("Gate B test sets", () => {
  it("have the agreed sizes and only use real templates", () => {
    expect(QUESTION_CASES).toHaveLength(50);
    expect(ARGUMENT_CASES).toHaveLength(100);
    for (const q of QUESTION_CASES) expect(TEMPLATES.some((t) => t.key === q.templateKey)).toBe(true);
    expect(MERGE_CASES.flatMap((m) => m.neverAuto).length).toBeGreaterThanOrEqual(5);
  });
});

const live = process.env.CLERK_EVAL === "1" && Boolean(process.env.ANTHROPIC_API_KEY);

describe.skipIf(!live)("Gate B live run", () => {
  const make = () => {
    const store = new FakeStore();
    // Generous limit for the eval so we measure judgement, not network latency from a laptop.
    store.settings.ai = { timeoutMs: Number(process.env.CLERK_EVAL_TIMEOUT_MS ?? 3000) };
    return createClerk({ store, model: anthropicModelClient(process.env.ANTHROPIC_API_KEY!), embedder: fakeEmbedder });
  };

  it("reviews motions: 90% right", { timeout: 600_000 }, async () => {
    const clerk = make();
    const misses: string[] = [];
    let fallbacks = 0;
    for (const q of QUESTION_CASES) {
      const pattern = TEMPLATES.find((t) => t.key === q.templateKey)!.pattern;
      const result = await clerk.reviewQuestion({
        question: fillTemplate(pattern, q.slots),
        templateKey: q.templateKey,
        slotValues: q.slots,
        categorySlug: q.category,
        similar: LIVE_POLLS,
      });
      if (result.fallback) fallbacks++;
      const right = q.expect.includes(result.verdict) && (result.verdict !== "duplicate" || !q.duplicateOf || result.duplicateOf === q.duplicateOf);
      if (!right) misses.push(`${q.slots.join(" / ")}: got ${result.verdict}${result.fallback ? " (fallback)" : ""}, want ${q.expect.join("|")}. ${result.reason}`);
    }
    const score = 1 - misses.length / QUESTION_CASES.length;
    console.log(`Questions: ${(score * 100).toFixed(0)}% right, ${fallbacks} fallbacks\n${misses.join("\n")}`);
    expect(score).toBeGreaterThanOrEqual(0.9);
  });

  it("moderates posts: 95% right", { timeout: 900_000 }, async () => {
    const clerk = make();
    const misses: string[] = [];
    let fallbacks = 0;
    for (const a of ARGUMENT_CASES) {
      const result = await clerk.moderate(a.text, a.kind, { pollQuestion: POLLS[a.poll] });
      if (result.fallback) fallbacks++;
      if (!a.expect.includes(result.decision)) {
        misses.push(`[${a.kind}] ${a.text.slice(0, 70)}: got ${result.decision}${result.fallback ? " (fallback)" : ""}, want ${a.expect.join("|")}`);
      }
    }
    const score = 1 - misses.length / ARGUMENT_CASES.length;
    console.log(`Posts: ${(score * 100).toFixed(0)}% right, ${fallbacks} fallbacks\n${misses.join("\n")}`);
    expect(score).toBeGreaterThanOrEqual(0.95);
  });

  it("never auto-merges an ambiguous answer", { timeout: 300_000 }, async () => {
    const clerk = make();
    const unsafe: string[] = [];
    const found: string[] = [];
    let safeTotal = 0;
    for (const [i, m] of MERGE_CASES.entries()) {
      const store = clerk.runner.store as FakeStore;
      store.mergeContexts.set(`poll-${i}`, { categoryId: null, pollQuestion: m.poll, answers: m.answers, aliases: m.aliases });
      const result = await clerk.proposeMerges(`poll-${i}`);
      safeTotal += m.safe.length;
      for (const p of result.proposals) {
        if (!canAutoMerge(p, result, 0.95)) continue;
        const key = `${p.fromAnswerId}>${p.intoAnswerId}`;
        if (m.neverAuto.includes(p.fromAnswerId) || !m.safe.includes(key)) unsafe.push(`${m.poll}: ${key} (${p.reason})`);
        else found.push(key);
      }
    }
    console.log(`Merges: ${found.length}/${safeTotal} safe merges automatic, ${unsafe.length} unsafe\n${unsafe.join("\n")}`);
    expect(unsafe).toEqual([]);
  });
});
