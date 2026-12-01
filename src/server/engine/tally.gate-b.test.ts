/**
 * Gate B: thousands of random votes, switches, cases, seconds and deletions, then the nightly
 * recompute must find nothing to fix. Live tallies == tallies rebuilt from the raw tables.
 *
 * GATE_B_OPS=10000 for the full gate run (default 2,000 to keep `npm test` quick).
 * Skipped unless ENGINE_TEST_DATABASE_URL is set.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, hasTestDb, type TestDb } from "./testing/db";

const OPS = Number(process.env.GATE_B_OPS ?? 2000);
const CASE = "This is a case long enough to earn seconds: it argues at length, with reasons, for the pick it backs.";
const NAMES = ["Messi", "Pelé", "Maradona", "Cruyff", "Zidane", "Ronaldo de Lima", "Beckenbauer", "Di Stéfano", "Puskás", "Eusébio"];

/** Small deterministic PRNG so a failure can be replayed with the same seed. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe.skipIf(!hasTestDb)("Gate B: live tallies equal the recompute", () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await createTestDb("gateb");
  }, 60_000);
  afterAll(async () => {
    await t?.close();
  });

  it(`${OPS} random moves leave no drift`, async () => {
    const seed = Number(process.env.GATE_B_SEED ?? 20261201);
    const rand = mulberry32(seed);
    const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];

    // One small poll (the 10% cap binds) and one that grows past 100 voters.
    const polls = [await t.poll(), await t.poll()];
    const users: string[] = [];
    for (let i = 0; i < 160; i++) {
      // Old verified accounts count; unverified ones never do. Both stay that way as the clock moves.
      users.push(await t.user({ verified: i % 7 !== 0 }));
    }
    const pollUsers = [users.slice(0, 40), users];
    const argumentIds = new Map<string, string[]>(); // pollSlug -> argument ids
    const authors = new Map<string, string>(); // argument id -> author

    const counts: Record<string, number> = {};
    const bump = (k: string) => (counts[k] = (counts[k] ?? 0) + 1);

    for (let i = 0; i < OPS; i++) {
      const p = rand() < 0.3 ? 0 : 1;
      const poll = polls[p];
      const user = pick(pollUsers[p]);
      const roll = rand();
      if (roll < 0.45) {
        const r = await t.engine.castVote({ userId: user }, { pollSlug: poll.slug, text: pick(NAMES), confirmNew: true } as never);
        bump(`vote:${r.kind}`);
      } else if (roll < 0.55) {
        const r = await t.engine.postArgument({ userId: user }, { pollSlug: poll.slug, body: rand() < 0.8 ? CASE : "Short take." });
        bump(`argument:${r.kind}`);
        if (r.kind === "posted") {
          argumentIds.set(poll.slug, [...(argumentIds.get(poll.slug) ?? []), r.argument.id]);
          authors.set(r.argument.id, user);
        }
      } else if (roll < 0.95) {
        const ids = argumentIds.get(poll.slug) ?? [];
        if (ids.length === 0) continue;
        const r = await t.engine.secondArgument({ userId: user }, pick(ids));
        bump(`second:${r.kind}`);
      } else if (roll < 0.97) {
        const ids = argumentIds.get(poll.slug) ?? [];
        if (ids.length === 0) continue;
        const id = pick(ids);
        // Only the author can delete; try as a random user and as the right one half the time.
        const r = await t.engine.deleteArgument({ userId: rand() < 0.5 ? (authors.get(id) ?? user) : user }, id);
        bump(`delete:${r.kind}`);
      } else {
        t.clock.advance(25 * 3_600_000); // lets voters switch again
        bump("clock");
      }
    }

    const result = await t.engine.recomputeTallies();
    console.info(`[gate-b] seed ${seed}, ${OPS} moves:`, counts, result);
    expect(result.pollsChecked).toBe(2);
    expect(result.driftFixed).toBe(0);
    expect(counts["vote:counted"]).toBeGreaterThan(0);
    expect(counts["second:ok"]).toBeGreaterThan(0);

    // And the voice formula holds in the engine's own pure function.
    expect([1, 25, 100].map((u) => t.engine.voice(u, 1_000_000))).toEqual([2, 6, 11]);
  }, 600_000);
});
