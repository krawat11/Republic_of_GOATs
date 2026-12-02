import { describe, expect, it } from "vitest";
import { fixtures } from "@fixtures";
import { PublicPoll } from "@/contracts/api-v1";
import { methodology, rulebook } from "@/copy";
import { count, longDate, percent } from "./format";
import { buildLlmsTxt, pollLine } from "./llms";
import { pollJsonLd, pollMetadata, serializeJsonLd } from "./poll";
import { rateLimit, toPublicPoll, toPublicPollList } from "./public-api";
import { absoluteUrl } from "./site";

const big = fixtures.pollBig.view;
const empty = fixtures.pollEmpty.view;

type Node = Record<string, unknown> & { "@type": string };
const graph = (v = big) => (pollJsonLd(v)["@graph"] as Node[]);
const node = (type: string, v = big) => graph(v).find((n) => n["@type"] === type)!;

describe("format", () => {
  it("follows the share rule: one decimal under 10%, none above", () => {
    expect(percent(0.38)).toBe("38%");
    expect(percent(0.043)).toBe("4.3%");
    expect(percent(0.09)).toBe("9%");
    expect(percent(0)).toBe("0%");
    expect(count(41200)).toBe("41,200");
    expect(longDate("2026-12-01T23:30:00.000Z")).toBe("1 Dec 2026");
  });
});

describe("poll JSON-LD", () => {
  it("is a QAPage whose answers carry vote counts, in rank order", () => {
    const page = node("QAPage");
    expect(page.url).toBe(absoluteUrl(big.path));
    expect(page.dateModified).toBe(big.updatedAt);
    expect(page.description).toBe(big.answerSentence);
    const q = page.mainEntity as Record<string, unknown>;
    expect(q.name).toBe(big.question);
    expect((q.acceptedAnswer as Record<string, unknown>).text).toBe(big.board[0].name);
    expect((q.acceptedAnswer as Record<string, unknown>).upvoteCount).toBe(big.board[0].people);
    expect((q.suggestedAnswer as unknown[]).length).toBe(big.board.length - 1);
    expect(q.answerCount).toBe(big.boardSize + big.belowLine.answers);
  });

  it("has the ranking as an ItemList and a breadcrumb", () => {
    const list = node("ItemList");
    const items = list.itemListElement as { position: number; name: string }[];
    expect(items.map((i) => i.name)).toEqual(big.board.map((b) => b.name));
    expect(items.map((i) => i.position)).toEqual([1, 2, 3, 4, 5, 6].slice(0, items.length));
    expect((node("BreadcrumbList").itemListElement as unknown[]).length).toBe(3);
  });

  it("handles a poll with no votes without inventing an answer", () => {
    const q = node("QAPage", empty).mainEntity as Record<string, unknown>;
    expect(q.acceptedAnswer).toBeUndefined();
    expect(q.suggestedAnswer).toBeUndefined();
  });

  it("can't be broken out of its script tag", () => {
    const evil = { ...big, question: "</script><script>alert(1)</script>" };
    expect(serializeJsonLd(pollJsonLd(evil))).not.toContain("</script>");
  });
});

describe("poll metadata", () => {
  it("uses the question as title, the answer sentence as description and an absolute canonical", () => {
    const m = pollMetadata(big);
    expect(m.title).toBe(big.question);
    expect(m.description).toBe(big.answerSentence);
    expect(m.alternates?.canonical).toBe(absoluteUrl(big.path));
  });
});

describe("public API v1", () => {
  it("serialises a poll to the frozen contract", () => {
    const p = toPublicPoll(big);
    expect(PublicPoll.parse(p)).toEqual(p);
    expect(p.results[0]).toEqual({
      rank: 1,
      name: big.board[0].name,
      share: big.board[0].share,
      headcountShare: big.board[0].headcountShare,
      people: big.board[0].people,
    });
    expect(p.summary).toBe(big.answerSentence);
    expect(p.otherAnswers.count).toBe(big.belowLine.answers);
    expect(p.attribution).toBe("Source: Republic of GOATs");
  });

  it("lists polls with their leader", () => {
    const list = toPublicPollList({ items: fixtures.landing.trending, nextCursor: null });
    expect(list.polls[0].leader).toBe(fixtures.landing.trending[0].top[0]?.name ?? null);
    expect(list.polls[0].url).toBe(absoluteUrl(fixtures.landing.trending[0].path));
  });

  it("rate-limits per IP per minute", () => {
    const t = 1_800_000_000_000;
    for (let i = 0; i < 3; i++) expect(rateLimit("1.2.3.4", t, 3)).toBe(0);
    expect(rateLimit("1.2.3.4", t + 1000, 3)).toBeGreaterThan(0);
    expect(rateLimit("5.6.7.8", t + 1000, 3)).toBe(0);
    expect(rateLimit("1.2.3.4", t + 61_000, 3)).toBe(0);
  });
});

describe("llms.txt", () => {
  it("lists states and top polls with their leader", () => {
    const txt = buildLlmsTxt({
      navigation: fixtures.navigation,
      topPolls: fixtures.landing.mostVoted,
      asOf: "1 Dec 2026",
    });
    expect(txt.startsWith("# Republic of GOATs\n")).toBe(true);
    expect(txt).toContain("/methodology");
    expect(txt).toContain("/api/v1/polls");
    expect(txt).toContain(absoluteUrl("/football"));
    expect(txt.toLowerCase()).not.toContain("citizen");
    const card = fixtures.landing.mostVoted[0];
    expect(pollLine(card)).toContain(card.top[0].name);
  });
});

describe("methodology copy", () => {
  it("says the same numbers as the Rulebook formula", () => {
    const voice = methodology.sections.find((s) => s.id === "voice")!.paragraphs.join(" ");
    expect(voice).toContain("1 second makes a vote count 2, 25 seconds make it 6, 100 make it 11");
    for (const row of rulebook.formula.table.slice(0, 3)) expect(Math.round(1 + Math.sqrt(row.seconds))).toBe(row.voice);
    expect(voice).toContain(rulebook.formula.text);
  });
});
