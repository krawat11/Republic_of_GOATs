import { describe, expect, it } from "vitest";
import {
  answerSentence,
  capCanBindBelow,
  compareBoardRows,
  formatShare,
  meetsJoin,
  meetsStay,
  nextChangeAt,
  questionPredicate,
  secondCounts,
  similarity,
  slugFromQuestion,
  unitsToDecimal,
  voice,
  votesToBoard,
  UNITS,
} from "./rules";
import { DEFAULT_SETTINGS } from "./settings";

const V = DEFAULT_SETTINGS.voice;
const B = DEFAULT_SETTINGS.board;

describe("voice", () => {
  it("gives 2, 6 and 11 for 1, 25 and 100 seconds in a big poll (Gate B)", () => {
    expect(voice(1, 100_000, V)).toBe(2);
    expect(voice(25, 100_000, V)).toBe(6);
    expect(voice(100, 100_000, V)).toBe(11);
    expect(voice(1_000, 100_000, V)).toBeCloseTo(32.6228, 4);
    expect(voice(10_000, 1_000_000, V)).toBe(101);
  });

  it("starts at 1", () => {
    expect(voice(0, 10, V)).toBe(1);
    expect(voice(0, 0, V)).toBe(1);
  });

  it("caps at 10% of voters, so small polls stay level", () => {
    expect(voice(100, 30, V)).toBe(4); // "nobody's vote can be worth more than 4"
    expect(voice(4, 5, V)).toBe(1.5); // "5 voters: every vote at 1.5 or less"
  });

  it("is rounded to 4 decimal places", () => {
    expect(voice(2, 1000, V)).toBe(2.4142);
    expect(Number.isInteger(voice(3, 1000, V) * UNITS)).toBe(true);
  });

  it("knows when the cap can bind", () => {
    expect(capCanBindBelow(V)).toBe(100);
  });
});

describe("seconds eligibility", () => {
  const now = new Date("2026-12-10T00:00:00Z");
  const old = new Date("2026-12-01T00:00:00Z");
  const base = { votedInPoll: true, accountCreatedAt: old, emailVerified: true, banned: false, isAuthor: false };
  const rule = DEFAULT_SETTINGS.secondsEligibility;
  it("counts a 3-day-old verified voter in the poll", () => expect(secondCounts(base, now, rule)).toBe(true));
  it("not before voting", () => expect(secondCounts({ ...base, votedInPoll: false }, now, rule)).toBe(false));
  it("not unverified", () => expect(secondCounts({ ...base, emailVerified: false }, now, rule)).toBe(false));
  it("not your own", () => expect(secondCounts({ ...base, isAuthor: true }, now, rule)).toBe(false));
  it("not a new account", () =>
    expect(secondCounts({ ...base, accountCreatedAt: new Date("2026-12-08T00:00:00Z") }, now, rule)).toBe(false));
});

describe("the board", () => {
  const u = (n: number) => n * UNITS;
  it("small polls list at 3 people with no share rule", () => {
    expect(meetsJoin({ people: 3, weightedUnits: u(3), totalUnits: u(40), voters: 40 }, B)).toBe(true);
    expect(meetsJoin({ people: 2, weightedUnits: u(2), totalUnits: u(10), voters: 10 }, B)).toBe(false);
  });
  it("big polls need 2% and 5 people", () => {
    expect(meetsJoin({ people: 5, weightedUnits: u(5), totalUnits: u(200), voters: 200 }, B)).toBe(true);
    expect(meetsJoin({ people: 5, weightedUnits: u(5), totalUnits: u(300), voters: 300 }, B)).toBe(false);
    // One high-voice voter can't list a joke answer alone.
    expect(meetsJoin({ people: 1, weightedUnits: u(11), totalUnits: u(200), voters: 200 }, B)).toBe(false);
  });
  it("stays down to 1.5%", () => {
    expect(meetsStay({ people: 5, weightedUnits: u(4), totalUnits: u(200), voters: 200 }, B)).toBe(true);
    expect(meetsStay({ people: 5, weightedUnits: u(2), totalUnits: u(200), voters: 200 }, B)).toBe(false);
  });
  it("estimates votes to the board", () => {
    // "You and 3 others back Pelé ... about 9 more votes" style estimate.
    expect(votesToBoard({ people: 4, weightedUnits: u(4), totalUnits: u(600), voters: 600 }, B)).toBe(9);
    expect(votesToBoard({ people: 1, weightedUnits: u(1), totalUnits: u(10), voters: 10 }, B)).toBe(2);
  });
  it("ranks by weight, then people, then who got there first", () => {
    const t = new Date("2026-12-01T00:00:00Z");
    const rows = [
      { answerId: "b", people: 3, weightedUnits: u(5), listedAt: t },
      { answerId: "a", people: 4, weightedUnits: u(5), listedAt: t },
      { answerId: "c", people: 9, weightedUnits: u(9), listedAt: t },
    ].sort(compareBoardRows);
    expect(rows.map((r) => r.answerId)).toEqual(["c", "a", "b"]);
  });
});

describe("votes", () => {
  const rule = DEFAULT_SETTINGS.votes;
  it("allows one change per 24 hours", () => {
    const cast = new Date("2026-12-01T12:00:00Z");
    expect(nextChangeAt(cast, new Date("2026-12-01T13:00:00Z"), rule)?.toISOString()).toBe("2026-12-02T12:00:00.000Z");
    expect(nextChangeAt(cast, new Date("2026-12-02T12:00:00Z"), rule)).toBeNull();
  });
});

describe("text", () => {
  it("writes exact decimals", () => {
    expect(unitsToDecimal(59000)).toBe("5.9000");
    expect(unitsToDecimal(-1)).toBe("-0.0001");
    expect(unitsToDecimal(24142)).toBe("2.4142");
  });
  it("trigram similarity sees typos", () => {
    expect(similarity("christiano ronaldo", "cristiano ronaldo")).toBeGreaterThan(0.6);
    expect(similarity("pele", "lionel messi")).toBeLessThan(0.2);
  });
  it("makes slugs", () => {
    expect(slugFromQuestion("Who is the greatest footballer of all time?")).toBe("greatest-footballer-of-all-time");
    expect(slugFromQuestion("Which city has the best street food?")).toBe("which-city-has-the-best-street-food");
    expect(slugFromQuestion("What is the best biryani in Hyderabad?")).toBe("best-biryani-in-hyderabad");
  });
  it("formats shares", () => {
    expect(formatShare(0.384)).toBe("38%");
    expect(formatShare(0.093)).toBe("9.3%");
    expect(formatShare(0.05)).toBe("5%");
  });
  it("writes the answer sentence like the fixtures", () => {
    expect(questionPredicate("Which city has the best street food?")).toBe("the city with the best street food");
    expect(
      answerSentence({
        question: "Who is the greatest footballer of all time?",
        voters: 41_200,
        board: [
          { name: "Lionel Messi", share: 0.38 },
          { name: "Cristiano Ronaldo", share: 0.27 },
          { name: "Pelé", share: 0.18 },
        ],
        inRunning: 12,
        asOf: new Date("2026-12-01T10:00:00Z"),
      }),
    ).toBe(
      "As of 1 Dec 2026, 41,200 voters rank Lionel Messi the greatest footballer of all time (38%), ahead of Cristiano Ronaldo (27%) and Pelé (18%).",
    );
    expect(
      answerSentence({ question: "What is the best football kit design of all time?", voters: 0, board: [], inRunning: 0, asOf: new Date() }),
    ).toBe("Nobody has voted on the best football kit design of all time yet. Be the first.");
  });
});
