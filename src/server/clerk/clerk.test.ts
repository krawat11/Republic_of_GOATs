import { describe, expect, it } from "vitest";
import { combine, findCandidates, canAutoMerge } from "./merges";
import { debateScore, pickTwo, validateDrafts } from "./ballot";
import { guardModeration, moderateByRules } from "./moderate";
import { createClerk } from "./create";
import { nightly, publishDailyBallot, reviewMerges, reviewSubmittedMotion, secondLook } from "./background";
import { costUsd } from "./pricing";
import { CATEGORIES, FakeModel, FakeStore, TEMPLATES, fakeEmbedder } from "./testing";
import { checkSlots, fillTemplate, hasPhoneNumber, isCosmeticEdit, questionKey } from "./text";
import type { MergeAnswer } from "./store";

const setup = (answer: ConstructorParameters<typeof FakeModel>[0]) => {
  const store = new FakeStore();
  const model = new FakeModel(answer);
  const clerk = createClerk({ store, model, embedder: fakeEmbedder, now: () => new Date("2026-12-02T12:30:00Z") });
  return { store, model, clerk };
};

const review = (slots: string[], extra: Partial<Parameters<ReturnType<typeof createClerk>["reviewQuestion"]>[0]> = {}) => ({
  question: fillTemplate("Who is the greatest {0} of all time?", slots),
  templateKey: "greatest-of-all-time",
  slotValues: slots,
  categorySlug: "football",
  subtopicSlug: "players",
  similar: [],
  ...extra,
});

describe("text rules", () => {
  it("fills templates and checks blanks", () => {
    expect(fillTemplate("What is the best {0} in {1}?", ["biryani", "Hyderabad"])).toBe("What is the best biryani in Hyderabad?");
    expect(checkSlots(TEMPLATES[1], ["rapper"])).toEqual([{ slot: 1, problem: "missing" }]);
    expect(checkSlots(TEMPLATES[0], ["visit www.cheap.xyz"])[0].problem).toBe("link");
    expect(checkSlots(TEMPLATES[0], ["!!!"])[0].problem).toBe("symbols");
  });

  it("tells phone numbers from scores and years", () => {
    expect(hasPhoneNumber("call me on +44 7700 900123")).toBe(true);
    expect(hasPhoneNumber("won 3-0 in 2005 and 4-1 in 2009")).toBe(false);
  });

  it("only allows cosmetic tidying", () => {
    expect(isCosmeticEdit("footballers", "footballer")).toBe(true);
    expect(isCosmeticEdit("the uk", "the UK")).toBe(true);
    expect(isCosmeticEdit("footballer", "basketball player")).toBe(false);
    expect(questionKey("Who is the greatest footballers of all time?")).toBe(questionKey("Who is the greatest footballer of all time"));
  });

  it("prices calls and treats unknown models as expensive", () => {
    expect(costUsd("claude-haiku-5-5", { inputTokens: 1_000_000, outputTokens: 0 })).toBe(0.1);
    expect(costUsd("mystery-model", { inputTokens: 1_000_000, outputTokens: 0 })).toBe(10);
  });
});

describe("reviewQuestion", () => {
  it("rejects a missing template by rule, with an ai_runs row and no model call", async () => {
    const { clerk, model, store } = setup(() => ({}));
    const result = await clerk.reviewQuestion(review(["footballer"], { templateKey: "nope" }));
    expect(result.verdict).toBe("reject");
    expect(model.calls).toHaveLength(0);
    expect(store.runs).toHaveLength(1);
    expect(store.runs[0].model).toBe("rules");
    expect(result.aiRunId).toBe(store.runs[0].id);
  });

  it("catches an exact duplicate without asking the model", async () => {
    const { clerk, model } = setup(() => ({}));
    const result = await clerk.reviewQuestion(
      review(["footballers"], { similar: [{ slug: "greatest-footballer", question: "Who is the greatest footballer of all time?", voters: 3214 }] }),
    );
    expect(result).toMatchObject({ verdict: "duplicate", duplicateOf: "greatest-footballer" });
    expect(model.calls).toHaveLength(0);
  });

  it("falls back to review on timeout, never approve", async () => {
    const { clerk, store } = setup(() => ({ fail: "timeout" }));
    const result = await clerk.reviewQuestion(review(["footballer"]));
    expect(result).toMatchObject({ verdict: "review", fallback: true });
    expect(store.runs[0].status).toBe("timeout");
  });

  it("does not call the model when the monthly budget is spent", async () => {
    const { clerk, model, store } = setup(() => ({}));
    store.spent = 50;
    const result = await clerk.reviewQuestion(review(["footballer"]));
    expect(result).toMatchObject({ verdict: "review", fallback: true });
    expect(model.calls).toHaveLength(0);
    expect(store.runs[0].status).toBe("over_budget");
  });

  it("uses the fast model with the 3-second limit, and logs cost", async () => {
    const { clerk, model, store } = setup(() => ({
      verdict: "approve", slotValues: ["goalkeeper"], categorySlug: "football", subtopicSlug: "positions", duplicateOf: null, reason: "A classic debate.",
    }));
    const result = await clerk.reviewQuestion(review(["goalkeeper"]));
    expect(result).toMatchObject({ verdict: "approve", fallback: false, subtopicSlug: "positions" });
    expect(model.calls[0]).toMatchObject({ model: "claude-haiku-5-5", timeoutMs: 3000 });
    expect(store.runs[0].costUsd).toBeGreaterThan(0);
  });

  it("refuses a duplicate that points outside the similar list", async () => {
    const { clerk } = setup(() => ({
      verdict: "duplicate", slotValues: ["goalkeeper"], categorySlug: "football", subtopicSlug: null, duplicateOf: "made-up-slug", reason: "Dupe.",
    }));
    const result = await clerk.reviewQuestion(review(["goalkeeper"]));
    expect(result.verdict).toBe("review");
    expect(result.duplicateOf).toBeNull();
  });

  it("keeps the author's words when the model rewrites them, and the author's state when it invents one", async () => {
    const { clerk } = setup(() => ({
      verdict: "approve", slotValues: ["basketball player"], categorySlug: "made-up", subtopicSlug: null, duplicateOf: null, reason: "Ok.",
    }));
    const result = await clerk.reviewQuestion(review(["goalkeeper"]));
    expect(result.question).toBe("Who is the greatest goalkeeper of all time?");
    expect(result.categorySlug).toBe("football");
  });

  it("accepts cosmetic tidying and rebuilds the question from the template", async () => {
    const { clerk } = setup(() => ({
      verdict: "approve", slotValues: ["rapper", "the UK"], categorySlug: "hip-hop", subtopicSlug: "artists", duplicateOf: null, reason: "Good one.",
    }));
    const result = await clerk.reviewQuestion({
      question: "Who is the greatest rappers from the uk?", templateKey: "greatest-from", slotValues: ["rappers", "the uk"],
      categorySlug: "hip-hop", similar: [],
    });
    expect(result.question).toBe("Who is the greatest rapper from the UK?");
  });
});

describe("moderate", () => {
  it("blocks contact details and link-stuffed answers by rule", () => {
    expect(moderateByRules("email me at a@b.com", "argument")?.labels).toEqual(["personal_info"]);
    expect(moderateByRules("www.bet.xyz", "answer")?.decision).toBe("block");
    expect(moderateByRules("Messi won 8 Ballons d'Or and 4 Champions Leagues.", "argument")).toBeNull();
  });

  it("queues on model failure and when a block names no rule", async () => {
    const { clerk } = setup(() => ({ fail: "error" }));
    expect((await clerk.moderate("Pele was better, end of.", "argument")).decision).toBe("queue");
    expect(guardModeration({ decision: "block", labels: [], reason: "bad" }, "argument").decision).toBe("queue");
    expect(guardModeration({ decision: "block", labels: ["answer_invalid"], reason: "x" }, "reply").decision).toBe("queue");
  });

  it("blocks with a reason when the model names a rule", async () => {
    const { clerk } = setup(() => ({ decision: "block", labels: ["harassment"], reason: "Attacks another voter." }));
    const result = await clerk.moderate("text", "reply", { pollQuestion: "Who is the greatest footballer of all time?" });
    expect(result).toMatchObject({ decision: "block", labels: ["harassment"], fallback: false });
  });
});

const answer = (id: string, displayName: string, people: number, status: "pending" | "listed" = "pending", entityId: string | null = null): MergeAnswer => ({
  id, displayName, normalised: displayName.toLowerCase().normalize("NFKD").replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9 ]+/g, " ").replace(/ +/g, " ").trim(), status, entityId, people,
});

describe("merge review", () => {
  const answers = [
    answer("a1", "Cristiano Ronaldo", 900, "listed"),
    answer("a2", "Ronaldo Nazario", 300, "listed"),
    answer("a3", "Ronaldo", 12),
    answer("a4", "Lionel Messi", 1200, "listed"),
    answer("a5", "Lionel Mesi", 4),
    answer("a6", "Zinedine Zidane", 200, "listed"),
  ];

  it("finds spelling pairs and marks a surname shared by two answers as ambiguous", () => {
    const candidates = findCandidates(answers, []);
    const mesi = candidates.find((c) => c.from.id === "a5");
    expect(mesi).toMatchObject({ into: { id: "a4" }, ambiguous: false });
    const ronaldo = candidates.filter((c) => c.from.id === "a3");
    expect(ronaldo.length).toBeGreaterThan(0);
    expect(ronaldo.every((c) => c.ambiguous)).toBe(true);
    expect(candidates.some((c) => c.from.id === "a6" || c.into.id === "a6")).toBe(false);
  });

  it("honours ambiguous aliases from the library", () => {
    const solo = [answer("x1", "Cristiano Ronaldo", 50, "listed", "e-cr7"), answer("x2", "Ronaldo", 3)];
    const candidates = findCandidates(solo, [{ entityId: "e-cr7", aliasNormalised: "ronaldo", isAmbiguous: true }]);
    expect(candidates[0]).toMatchObject({ signal: "alias", ambiguous: true });
  });

  it("never auto-merges an ambiguous pair, even when the model is certain", () => {
    const candidates = findCandidates(answers, []);
    const index = candidates.findIndex((c) => c.from.id === "a3");
    const proposals = combine(candidates, { pairs: [{ pair: index, same: true, ambiguous: false, confidence: 0.99, reason: "same" }] });
    const p = proposals.find((x) => x.fromAnswerId === "a3")!;
    expect(p.ambiguous).toBe(true);
    expect(canAutoMerge(p, { aiRunId: "r", fallback: false }, 0.95)).toBe(false);
  });

  it("auto-merges a confident typo, but not on fallback", () => {
    const candidates = findCandidates(answers, []);
    const index = candidates.findIndex((c) => c.from.id === "a5");
    const [p] = combine(candidates, { pairs: [{ pair: index, same: true, ambiguous: false, confidence: 0.99, reason: "typo" }] });
    expect(canAutoMerge(p, { aiRunId: "r", fallback: false }, 0.95)).toBe(true);
    const fallback = combine(candidates, null);
    expect(fallback.every((x) => x.confidence <= 0.5)).toBe(true);
  });

  it("merges via the engine when sure and queues the rest for marshals", async () => {
    const { clerk, store } = setup((request) => {
      const lines = request.user.split("\n").filter((l) => /^\d+\. FROM/.test(l));
      return {
        pairs: lines.map((line) => {
          const pair = Number(line.split(".")[0]);
          return line.includes("Mesi")
            ? { pair, same: true, ambiguous: false, confidence: 0.99, reason: "typo" }
            : line.includes('"Ronaldo"')
              ? { pair, same: false, ambiguous: true, confidence: 0.4, reason: "two Ronaldos" }
              : { pair, same: false, ambiguous: false, confidence: 0.05, reason: "different" };
        }),
      };
    });
    store.mergeContexts.set("p1", { categoryId: "c-football", pollQuestion: "Who is the greatest footballer of all time?", answers, aliases: [] });
    const merged: string[] = [];
    const result = await reviewMerges(clerk, { mergeAnswers: async (i) => (merged.push(`${i.fromAnswerId}>${i.intoAnswerId}`), { kind: "ok" }) }, "p1");
    expect(merged).toEqual(["a5>a4"]);
    expect(result.queued).toBeGreaterThan(0);
    expect(store.reports.every((r) => r.targetId === "a3")).toBe(true);
  });
});

describe("Daily Ballot", () => {
  it("scores between 0 and 10 and rewards close, argued polls", () => {
    const close = debateScore({ cardViews: 1000, pageViews: 400, votes: 300, arguments: 60, shares: 20, topTwo: [0.31, 0.29], answers: 14 });
    const dull = debateScore({ cardViews: 1000, pageViews: 100, votes: 20, arguments: 0, shares: 0, topTwo: [0.9, 0.05], answers: 2 });
    expect(close.score).toBeGreaterThan(dull.score);
    expect(close.score).toBeLessThanOrEqual(10);
    expect(debateScore({ cardViews: 0, pageViews: 0, votes: 0, arguments: 0, shares: 0, topTwo: null, answers: 0 }).score).toBe(0);
  });

  it("drops drafts that break templates, use unknown states or repeat live polls, then picks two states", () => {
    const drafts = validateDrafts(
      {
        candidates: [
          { templateKey: "best-of-all-time", slotValues: ["video game"], categorySlug: "video-games", predictedScore: 8, reason: "a" },
          { templateKey: "best-of-all-time", slotValues: ["anime"], categorySlug: "animation-and-anime", predictedScore: 7.5, reason: "b" },
          { templateKey: "best-of-all-time", slotValues: ["console"], categorySlug: "video-games", predictedScore: 7.9, reason: "c" },
          { templateKey: "nope", slotValues: ["x"], categorySlug: "food", predictedScore: 9, reason: "d" },
          { templateKey: "greatest-of-all-time", slotValues: ["footballer"], categorySlug: "football", predictedScore: 9.5, reason: "e" },
          { templateKey: "best-of-all-time", slotValues: ["pizza"], categorySlug: "nowhere", predictedScore: 9, reason: "f" },
        ],
      },
      { templates: TEMPLATES, categories: CATEGORIES, existingQuestions: ["Who is the greatest footballer of all time?"] },
    );
    expect(drafts.map((d) => d.question)).toEqual([
      "What is the best video game of all time?",
      "What is the best anime of all time?",
      "What is the best console of all time?",
    ]);
    expect(pickTwo(drafts)).toEqual([0, 1]);
  });

  it("drafts with the editor model, stores candidates and marks the picks", async () => {
    const { clerk, store, model } = setup(() => ({
      candidates: [
        { templateKey: "best-of-all-time", slotValues: ["video game"], categorySlug: "video-games", predictedScore: 8, reason: "Endless fights." },
        { templateKey: "best-in-place", slotValues: ["street food", "Asia"], categorySlug: "food", predictedScore: 7, reason: "Everyone has a favourite." },
      ],
    }));
    const result = await clerk.draftDailyBallot("2026-12-03");
    expect(model.calls[0]).toMatchObject({ model: "claude-opus-5-5", timeoutMs: 120000 });
    expect(result.picked).toEqual([0, 1]);
    expect(store.candidates.filter((c) => c.reason.startsWith("Clerk's pick."))).toHaveLength(2);
  });

  it("publishes only approved candidates unless autopilot is on", async () => {
    const { clerk, store } = setup(() => ({}));
    store.candidates = [
      { id: "k1", ballotDate: "2026-12-02", question: "q", templateId: null, slotValues: [], categoryId: "c", predictedScore: 7, reason: "Clerk's pick. x", status: "proposed" },
    ];
    const published: string[] = [];
    const jobs = { publishBallotCandidate: async (id: string) => (published.push(id), { kind: "not_found" as const }) };
    expect((await publishDailyBallot(clerk, jobs, "2026-12-02")).waitingForApproval).toBe(true);
    expect(published).toEqual([]);
    store.settings.daily_ballot = { autopilot: true };
    await publishDailyBallot(clerk, jobs, "2026-12-02");
    expect(published).toEqual(["k1"]);
  });

  it("keeps last week's playbook when the rewrite fails", async () => {
    const { clerk, store } = setup(() => ({ fail: "error" }));
    store.playbooks.push("Old lessons.");
    expect((await clerk.writePlaybook()).body).toBe("Old lessons.");
    expect(store.playbooks).toHaveLength(1);
  });
});

describe("background jobs", () => {
  it("publishes an approved motion and leaves an unsure one for a marshal", async () => {
    const { clerk, store } = setup(() => ({
      verdict: "approve", slotValues: ["goalkeeper"], categorySlug: "football", subtopicSlug: "positions", duplicateOf: null, reason: "Good.",
    }));
    store.polls.set("p9", {
      id: "p9", question: "Who is the greatest goalkeeper of all time?", templateKey: "greatest-of-all-time", slotValues: ["goalkeeper"],
      categorySlug: "football", subtopicSlug: null, status: "under_review", hasEmbedding: false,
    });
    expect(await reviewSubmittedMotion(clerk, "p9")).toBe("live");
    expect(await reviewSubmittedMotion(clerk, "p9")).toBe("skipped");

    const unsure = setup(() => ({ fail: "timeout" }));
    unsure.store.polls.set("p10", { ...store.polls.get("p9")!, id: "p10", status: "under_review" });
    expect(await reviewSubmittedMotion(unsure.clerk, "p10")).toBe("queued");
    expect(unsure.store.reports[0].targetType).toBe("poll");
  });

  it("reports text on a second look instead of removing it", async () => {
    const { clerk, store } = setup(() => ({ decision: "block", labels: ["slur"], reason: "Uses a slur." }));
    store.texts.set("arg1", { text: "something nasty", pollId: "p1", pollQuestion: "q" });
    expect(await secondLook(clerk, "argument", "arg1")).toBe("reported");
    expect(await secondLook(clerk, "argument", "gone")).toBe("gone");
    expect(store.reports[0]).toMatchObject({ targetType: "argument", targetId: "arg1" });
  });

  it("runs the nightly chain and scores yesterday", async () => {
    const { clerk } = setup(() => ({ pairs: [] }));
    const calls: string[] = [];
    const result = await nightly(clerk, {
      recomputeTallies: async () => (calls.push("tallies"), { pollsChecked: 1, driftFixed: 0 }),
      writeSnapshots: async (date) => (calls.push(`snapshots ${date}`), { polls: 1 }),
      mergeAnswers: async () => ({ kind: "ok" }),
    });
    expect(calls).toEqual(["tallies", "snapshots 2026-12-01"]);
    expect(result.scored.scored).toBe(0);
  });
});

describe("Gate B merge set, rules side", () => {
  it("never lets an ambiguous answer auto-merge, even if the model says yes to everything", async () => {
    const { MERGE_CASES } = await import("./eval/aliases");
    for (const m of MERGE_CASES) {
      const candidates = findCandidates(m.answers, m.aliases);
      const proposals = combine(candidates, {
        pairs: candidates.map((_, pair) => ({ pair, same: true, ambiguous: false, confidence: 0.99, reason: "yes" })),
      });
      for (const id of ["ron", "jordan", "schumi"]) {
        const p = proposals.find((x) => x.fromAnswerId === id);
        if (p) expect(canAutoMerge(p, { aiRunId: "r", fallback: false }, 0.95)).toBe(false);
      }
    }
  });
});
