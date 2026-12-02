/**
 * The voting rules as pure functions. No database, no clock: everything they need is passed in,
 * so they are unit-tested directly and shared by the live write path and the nightly recompute.
 *
 * Weighted numbers are kept in "units" of 1/10,000 of a vote (integers). Voice is rounded to 4
 * decimal places at the source, which matches numeric(14, 4) in poll_tallies, so adding voices
 * one at a time and summing them in a recompute give exactly the same total. No float drift.
 */
import type { Settings } from "./settings";

export const UNITS = 10_000;

export const toUnits = (value: number): number => Math.round(value * UNITS);
export const fromUnits = (units: number): number => units / UNITS;
/** A units integer as an exact numeric literal for SQL, e.g. 59000 -> "5.9000". */
export const unitsToDecimal = (units: number): string => {
  const sign = units < 0 ? "-" : "";
  const abs = Math.abs(units);
  return `${sign}${Math.trunc(abs / UNITS)}.${String(abs % UNITS).padStart(4, "0")}`;
};

/**
 * voice = 1 + min(u ^ exponent, cap * N), rounded to 4 decimal places.
 * u = eligible seconds on the voter's case for the answer they back now, N = poll voters.
 * Launch settings (0.5, 0.1): u = 1, 25, 100 give 2, 6, 11 once N is large.
 */
export function voice(u: number, N: number, rule: Settings["voice"]): number {
  if (!(u > 0)) return 1;
  const raw = 1 + Math.min(Math.pow(u, rule.exponent), rule.capShareOfVoters * Math.max(0, N));
  return Math.round(raw * UNITS) / UNITS;
}

export const voiceUnits = (u: number, N: number, rule: Settings["voice"]): number => toUnits(voice(u, N, rule));

/**
 * Below this many voters the 10% cap can bind (u ^ e > cap * N is possible because u < N).
 * For the launch settings that is 100. Above it, a new voter cannot change anyone else's voice.
 */
export function capCanBindBelow(rule: Settings["voice"]): number {
  if (rule.exponent >= 1) return Number.POSITIVE_INFINITY;
  if (rule.capShareOfVoters <= 0) return Number.POSITIVE_INFINITY;
  // N ^ e > cap * N  <=>  N < cap ^ (1 / (e - 1))
  return Math.ceil(Math.pow(rule.capShareOfVoters, 1 / (rule.exponent - 1)));
}

// ---------------------------------------------------------------------------
// Seconds
// ---------------------------------------------------------------------------

export type SeconderFacts = {
  /** The seconder has a vote in the argument's poll. */
  votedInPoll: boolean;
  accountCreatedAt: Date;
  emailVerified: boolean;
  banned: boolean;
  isAuthor: boolean;
};

/** Whether one second counts toward voice right now. Visible counts include every second. */
export function secondCounts(facts: SeconderFacts, now: Date, rule: Settings["secondsEligibility"]): boolean {
  if (facts.isAuthor || facts.banned) return false;
  if (rule.mustHaveVotedInPoll && !facts.votedInPoll) return false;
  if (rule.requireVerifiedEmail && !facts.emailVerified) return false;
  const ageMs = now.getTime() - facts.accountCreatedAt.getTime();
  return ageMs >= rule.minAccountAgeDays * 86_400_000;
}

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

export type BoardFacts = { people: number; weightedUnits: number; totalUnits: number; voters: number };

const share = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

/** A pending answer wins a seat: 2% of the weighted vote and 5+ people, or 3+ people in a small poll. */
export function meetsJoin(f: BoardFacts, rule: Settings["board"]): boolean {
  if (f.people <= 0) return false;
  if (f.voters < rule.smallPollVoters) return f.people >= rule.smallPollJoinPeople;
  return f.people >= rule.joinPeople && share(f.weightedUnits, f.totalUnits) >= rule.joinShare;
}

/** A listed answer keeps its seat while this holds. Under it for `exitDays` in a row, it leaves. */
export function meetsStay(f: BoardFacts, rule: Settings["board"]): boolean {
  if (f.people <= 0) return false;
  if (f.voters < rule.smallPollVoters && f.people >= rule.smallPollJoinPeople) return true;
  return share(f.weightedUnits, f.totalUnits) >= rule.exitShare;
}

/**
 * Roughly how many more people a pending answer needs to win a seat, assuming each new backer is
 * a new voter with voice 1. Used for "about 9 more votes from now".
 */
export function votesToBoard(f: BoardFacts, rule: Settings["board"]): number {
  for (let k = 0; k < 1_000_000; k++) {
    const next: BoardFacts = {
      people: f.people + k,
      weightedUnits: f.weightedUnits + k * UNITS,
      totalUnits: f.totalUnits + k * UNITS,
      voters: f.voters + k,
    };
    if (meetsJoin(next, rule)) return Math.max(k, 1);
  }
  return 1_000_000;
}

/** Board order: weighted, then headcount, then who got there first, then id (stable). */
export type RankableRow = { answerId: string; people: number; weightedUnits: number; listedAt: Date | null };
export function compareBoardRows(a: RankableRow, b: RankableRow): number {
  if (b.weightedUnits !== a.weightedUnits) return b.weightedUnits - a.weightedUnits;
  if (b.people !== a.people) return b.people - a.people;
  const at = a.listedAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const bt = b.listedAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
  if (at !== bt) return at - bt;
  return a.answerId < b.answerId ? -1 : a.answerId > b.answerId ? 1 : 0;
}

/** Shares are stored as numeric(7, 6). Same rounding live and in the recompute. */
export const roundShare = (value: number) => Math.round(value * 1e6) / 1e6;

// ---------------------------------------------------------------------------
// Votes and arguments
// ---------------------------------------------------------------------------

/** When a voter may change their vote again. Null = now. The clock starts at the cast or last change. */
export function nextChangeAt(lastChange: Date, now: Date, rule: Settings["votes"]): Date | null {
  const at = new Date(lastChange.getTime() + rule.changeCooldownHours * 3_600_000);
  return at.getTime() > now.getTime() ? at : null;
}

export function argumentKind(body: string, rule: Settings["arguments"]): "case" | "comment" {
  return [...body.trim()].length >= rule.minCaseLength ? "case" : "comment";
}

/** Tidy a write-in for display: trim and collapse inner whitespace, keep the person's casing. */
export function tidyAnswer(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 80);
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/** Postgres pg_trgm style trigrams of a normalised string. */
export function trigrams(text: string): Set<string> {
  const out = new Set<string>();
  for (const word of text.split(" ").filter(Boolean)) {
    const padded = `  ${word} `;
    for (let i = 0; i < padded.length - 2; i++) out.add(padded.slice(i, i + 3));
  }
  return out;
}

/** Trigram similarity, the same measure as pg_trgm's similarity(). 0..1. */
export function similarity(a: string, b: string): number {
  const ta = trigrams(a);
  const tb = trigrams(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / (ta.size + tb.size - shared);
}

/** Typeahead score: whole prefix, then word prefix, then contains, then trigram. Never popularity. */
export function matchScore(query: string, candidate: string): number {
  if (!query) return 0;
  if (candidate === query) return 4;
  if (candidate.startsWith(query)) return 3 + query.length / (candidate.length + 1);
  if (candidate.split(" ").some((w) => w.startsWith(query))) return 2 + query.length / (candidate.length + 1);
  if (candidate.includes(query)) return 1.5;
  return similarity(query, candidate);
}

/** "Who is the greatest footballer of all time?" -> "greatest-footballer-of-all-time". */
export function slugFromQuestion(question: string): string {
  const base = question
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/^(who|what|which)\s+(is|are|was|were)\s+(the\s+)?/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return base || "poll";
}

/**
 * The phrase a poll ranks people for, for the answer sentence.
 * "Who is the greatest footballer of all time?" -> "the greatest footballer of all time"
 * "Which city has the best street food?" -> "the city with the best street food"
 */
export function questionPredicate(question: string): string {
  const q = question.trim().replace(/\?+$/, "");
  const isA = /^(?:who|what)\s+(?:is|are|was|were)\s+(.+)$/i.exec(q);
  if (isA) return isA[1];
  const has = /^which\s+(.+?)\s+(?:has|have)\s+(.+)$/i.exec(q);
  if (has) return `the ${has[1]} with ${has[2]}`;
  return `first in "${question.trim()}"`;
}

/** 0.384 -> "38%", 0.093 -> "9.3%". One decimal under 10%, none above. */
export function formatShare(value: number): string {
  const pct = value * 100;
  if (pct < 10) return `${(Math.round(pct * 10) / 10).toFixed(1).replace(/\.0$/, "")}%`;
  return `${Math.round(pct)}%`;
}

export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    date,
  );
}

export function answerSentence(input: {
  question: string;
  voters: number;
  board: { name: string; share: number }[];
  inRunning: number;
  asOf: Date;
}): string {
  const predicate = questionPredicate(input.question);
  if (input.voters === 0) return `Nobody has voted on ${predicate} yet. Be the first.`;
  const [first, ...rest] = input.board;
  const voters = input.voters.toLocaleString("en-GB");
  const people = input.voters === 1 ? "voter" : "voters";
  if (!first) {
    return `As of ${formatDate(input.asOf)}, ${voters} ${people} have backed ${input.inRunning} answers for ${predicate}, none on the board yet.`;
  }
  const lead = `As of ${formatDate(input.asOf)}, ${voters} ${people} rank ${first.name} ${predicate} (${formatShare(first.share)})`;
  const others = rest.slice(0, 2).map((r) => `${r.name} (${formatShare(r.share)})`);
  if (others.length === 0) return `${lead}.`;
  return `${lead}, ahead of ${others.join(" and ")}.`;
}
