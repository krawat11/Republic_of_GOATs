import { describe, expect, it } from "vitest";
import { fixtures, pollFixtures } from "./index";
import { fakeActor, fakeEngine } from "./fake-engine";

describe("fixtures match the contracts", () => {
  it("parse (importing ./index runs every zod schema)", () => {
    expect(fixtures.navigation).toHaveLength(10);
    expect(fixtures.navigation.flatMap((g) => g.categories)).toHaveLength(20);
    expect(fixtures.templates).toHaveLength(11);
  });

  it("boards are ranked and shares stay within 100%", () => {
    for (const { view } of pollFixtures) {
      view.board.forEach((row, i) => expect(row.rank).toBe(i + 1));
      const weighted = view.board.reduce((n, r) => n + r.share, 0) + view.belowLine.share;
      expect(weighted).toBeLessThanOrEqual(1.0001);
      expect(view.path).toBe(`/${view.category.slug}/${view.slug}`);
    }
  });

  it("cover the cases the plan asks for", () => {
    expect(fixtures.pollBig.view.totals.voters).toBeGreaterThan(10_000);
    expect(fixtures.pollSmall.view.totals.voters).toBeLessThan(50);
    expect(fixtures.pollEmpty.view.totals.voters).toBe(0);
    expect(fixtures.viewer.firstSignUp.rulebookSeenAt).toBeNull();
    expect(fixtures.pollBig.arguments.some((a) => a.switchedTo)).toBe(true);
    expect(fixtures.pollBig.arguments.some((a) => a.kind === "comment")).toBe(true);
    expect(fixtures.pollSmall.myVote?.listed).toBe(false);
  });

  it("never say citizens", () => {
    expect(JSON.stringify(fixtures).toLowerCase()).not.toContain("citizen");
  });
});

describe("fake engine", () => {
  const slug = fixtures.pollBig.view.slug;

  it("opens every landing card", async () => {
    const rows = await fakeEngine.getLandingRows(null);
    expect(rows.forYou).toBeUndefined();
    for (const card of [...rows.daily, ...rows.trending, ...rows.mostVoted]) {
      expect(await fakeEngine.getPollView(card.slug)).not.toBeNull();
    }
  });

  it("reads are deterministic (no randomness while a page prerenders)", async () => {
    const a = await fakeEngine.getPollView("greatest-film-of-all-time");
    const b = await fakeEngine.getPollView("greatest-film-of-all-time");
    expect(a?.id).toBe(b?.id);
    expect(a?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("reaches each castVote branch", async () => {
    expect((await fakeEngine.castVote(fakeActor, { pollSlug: slug, text: "Ronaldo" })).kind).toBe("which_one");
    expect((await fakeEngine.castVote(fakeActor, { pollSlug: slug, text: "Christiano" })).kind).toBe("did_you_mean");
    expect((await fakeEngine.castVote(fakeActor, { pollSlug: slug, text: "flip" })).kind).toBe("too_soon");
    expect((await fakeEngine.castVote(fakeActor, { pollSlug: slug, text: "slur" })).kind).toBe("blocked");
    const counted = await fakeEngine.castVote(fakeActor, { pollSlug: slug, text: "pele" });
    expect(counted.kind).toBe("counted");
    if (counted.kind === "counted") expect(counted.vote.listed).toBe(true);
    const lobby = await fakeEngine.castVote(fakeActor, { pollSlug: slug, text: "Thierry Henry" });
    expect(lobby.kind === "counted" && lobby.vote.listed).toBe(false);
  });

  it("typeahead ranks by text match and caps at 5", async () => {
    const options = await fakeEngine.suggestAnswers(slug, "ron");
    expect(options.length).toBeLessThanOrEqual(5);
    expect(options[0].name.toLowerCase().startsWith("ron")).toBe(true);
  });

  it("voice gives 2, 6 and 11 for 1, 25 and 100 seconds", () => {
    expect(fakeEngine.voice(1, 100_000)).toBe(2);
    expect(fakeEngine.voice(25, 100_000)).toBe(6);
    expect(fakeEngine.voice(100, 100_000)).toBe(11);
    expect(fakeEngine.voice(1000, 5)).toBe(1.5);
  });
});
