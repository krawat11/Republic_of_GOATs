/**
 * The engine against a real Postgres. Skipped unless ENGINE_TEST_DATABASE_URL is set
 * (see src/server/engine/testing/db.ts).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { PollView } from "@/contracts/domain";
import { one, rows } from "./sql";
import { createTestDb, hasTestDb, type TestDb } from "./testing/db";

const CASE = "Messi won eight Ballon d'Or awards and a World Cup, and did it with a consistency nobody else has matched.";
const HOUR = 3_600_000;

describe.skipIf(!hasTestDb)("engine on Postgres", () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await createTestDb("engine");
  }, 60_000);
  afterAll(async () => {
    await t?.close();
  });

  const vote = (userId: string, pollSlug: string, text: string, extra: Record<string, unknown> = {}) =>
    t.engine.castVote({ userId }, { pollSlug, text, ...extra });

  it("refuses guests and unknown polls", async () => {
    const poll = await t.poll();
    const ghost = crypto.randomUUID();
    expect(await vote(ghost, poll.slug, "Messi")).toMatchObject({ kind: "blocked", reason: "signed_out" });
    const u = await t.user();
    expect(await vote(u, "no-such-poll", "Messi")).toMatchObject({ kind: "blocked", reason: "poll_not_live" });
  });

  it("counts a first vote below the line, then lists it at 3 people in a small poll", async () => {
    const poll = await t.poll();
    const [a, b, c] = [await t.user(), await t.user(), await t.user()];
    const first = await vote(a, poll.slug, "Pelé");
    expect(first).toMatchObject({ kind: "counted", switched: false, vote: { name: "Pelé", voice: 1, listed: false } });
    if (first.kind === "counted") expect(first.vote.votesToBoard).toBe(2);
    expect(t.events.some((e) => e.name === "answer/created")).toBe(true);

    await vote(b, poll.slug, "pele"); // same answer after normalising
    const third = await vote(c, poll.slug, "PELE!");
    expect(third).toMatchObject({ kind: "counted", vote: { listed: true, votesToBoard: null } });

    const view = await t.engine.getPollView(poll.slug);
    expect(PollView.safeParse(view).success).toBe(true);
    expect(view?.board).toHaveLength(1);
    expect(view?.board[0]).toMatchObject({ name: "Pelé", rank: 1, people: 3, weighted: 3, share: 1, headcountShare: 1 });
    expect(view?.totals.voters).toBe(3);
    const notes = await rows(t.db, sql`select * from public.notifications where kind = 'answer_won_seat'`);
    expect(notes.length).toBeGreaterThanOrEqual(3);
  });

  it("matches aliases, asks 'Which Ronaldo?', and offers 'Did you mean'", async () => {
    const poll = await t.poll();
    const cr7 = await t.entity("Cristiano Ronaldo", [{ alias: "CR7" }, { alias: "Cristiano" }, { alias: "Ronaldo", ambiguous: true }]);
    const r9 = await t.entity("Ronaldo Nazário", [{ alias: "R9" }, { alias: "Ronaldo", ambiguous: true }]);
    await t.db.execute(sql`update public.entities set hint = 'Brazil, b. 1976' where id = ${r9}`);
    const u1 = await t.user();
    const viaAlias = await vote(u1, poll.slug, "cr7");
    expect(viaAlias).toMatchObject({ kind: "counted", vote: { name: "Cristiano Ronaldo" } });

    const u2 = await t.user();
    const which = await vote(u2, poll.slug, "Ronaldo");
    expect(which.kind).toBe("which_one");
    if (which.kind === "which_one") {
      expect(which.options.map((o) => o.entityId).sort()).toEqual([cr7, r9].sort());
      const picked = which.options.find((o) => o.entityId === r9);
      expect(picked?.hint).toBe("Brazil, b. 1976");
      const counted = await vote(u2, poll.slug, "Ronaldo", { entityId: picked?.entityId });
      expect(counted).toMatchObject({ kind: "counted", vote: { name: "Ronaldo Nazário" } });
    }

    const u3 = await t.user();
    const typo = await vote(u3, poll.slug, "Christiano Ronaldo");
    expect(typo.kind).toBe("did_you_mean");
    if (typo.kind === "did_you_mean") {
      expect(typo.options[0].name).toBe("Cristiano Ronaldo");
      const counted = await vote(u3, poll.slug, "Christiano Ronaldo", { answerId: typo.options[0].answerId });
      expect(counted).toMatchObject({ kind: "counted", vote: { name: "Cristiano Ronaldo" } });
    }
    // "No, it's someone else": a new answer once the voter confirms.
    const u4 = await t.user();
    const forced = await vote(u4, poll.slug, "Christiano Ronaldo", { confirmNew: true });
    expect(forced).toMatchObject({ kind: "counted", vote: { name: "Christiano Ronaldo" } });

    const suggestions = await t.engine.suggestAnswers(poll.slug, "ron");
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.length).toBeLessThanOrEqual(5);
    expect(suggestions.map((s) => s.name)).toContain("Ronaldo Nazário");
  });

  it("blocks moderated write-ins", async () => {
    const poll = await t.poll();
    t.moderation.block.add("badword");
    const u = await t.user();
    expect(await vote(u, poll.slug, "badword person")).toMatchObject({ kind: "blocked", reason: "moderation" });
    expect(await t.engine.getMyVote(poll.slug, { userId: u })).toBeNull();
  });

  it("allows one change per 24 hours and tags a switched case", async () => {
    const poll = await t.poll();
    const u = await t.user();
    await vote(u, poll.slug, "Messi");
    expect(await vote(u, poll.slug, "messi")).toMatchObject({ kind: "same_answer" });
    const soon = await vote(u, poll.slug, "Ronaldo de Lima");
    expect(soon.kind).toBe("too_soon");

    const posted = await t.engine.postArgument({ userId: u }, { pollSlug: poll.slug, body: CASE });
    expect(posted).toMatchObject({ kind: "posted", argument: { kind: "case", isMine: true } });
    expect(await t.engine.postArgument({ userId: u }, { pollSlug: poll.slug, body: CASE + " Again." })).toMatchObject({
      kind: "already_made",
    });

    t.clock.advance(25 * HOUR);
    const switched = await vote(u, poll.slug, "Ronaldo de Lima");
    expect(switched).toMatchObject({ kind: "counted", switched: true });
    const page = await t.engine.listArguments(poll.slug, { sort: "top" }, { userId: u });
    expect(page.items[0]).toMatchObject({ isMine: true, switchedTo: { name: "Ronaldo de Lima" } });
  });

  it("must vote before making a case; short text is a comment", async () => {
    const poll = await t.poll();
    const u = await t.user();
    expect(await t.engine.postArgument({ userId: u }, { pollSlug: poll.slug, body: CASE })).toEqual({ kind: "must_vote_first" });
    await vote(u, poll.slug, "Zidane");
    const short = await t.engine.postArgument({ userId: u }, { pollSlug: poll.slug, body: "Elegance." });
    expect(short).toMatchObject({ kind: "posted", argument: { kind: "comment" } });
  });

  it("seconds add voice on a square-root curve, only from eligible voters", async () => {
    const poll = await t.poll();
    const author = await t.user();
    await vote(author, poll.slug, "Messi", { argument: CASE });
    const arg = (await t.engine.listArguments(poll.slug, { sort: "top" }, null)).items[0];
    expect(arg.kind).toBe("case");

    // A big enough poll that the cap does not bind: 120 voters backing other answers.
    const voters: string[] = [];
    for (let i = 0; i < 120; i++) {
      const v = await t.user();
      voters.push(v);
      await vote(v, poll.slug, i % 2 ? "Pelé" : "Maradona");
    }
    expect(await t.engine.secondArgument({ userId: author }, arg.id)).toEqual({ kind: "own_argument" });

    for (const v of voters.slice(0, 25)) {
      const r = await t.engine.secondArgument({ userId: v }, arg.id);
      expect(r).toMatchObject({ kind: "ok", counted: true, secondedByMe: true });
    }
    let mine = await t.engine.getMyVote(poll.slug, { userId: author });
    expect(mine?.voice).toBe(6);

    // A brand-new account's second is visible but does not count yet.
    const fresh = await t.user({ daysOld: 0 });
    await vote(fresh, poll.slug, "Pelé");
    const freshSecond = await t.engine.secondArgument({ userId: fresh }, arg.id);
    expect(freshSecond).toMatchObject({ kind: "ok", counted: false, seconds: 26 });
    // A non-voter's second is visible but does not count until they vote.
    const lurker = await t.user();
    expect(await t.engine.secondArgument({ userId: lurker }, arg.id)).toMatchObject({ counted: false, seconds: 27 });
    mine = await t.engine.getMyVote(poll.slug, { userId: author });
    expect(mine?.voice).toBe(6);
    await vote(lurker, poll.slug, "Pelé");
    mine = await t.engine.getMyVote(poll.slug, { userId: author });
    expect(mine?.voice).toBeCloseTo(1 + Math.sqrt(26), 4);

    // Seconding again takes it back.
    expect(await t.engine.secondArgument({ userId: lurker }, arg.id)).toMatchObject({ secondedByMe: false, seconds: 26 });

    // One backer is below the line, but the weight is in the tally and the total.
    const messi = await one<{ weighted: string; people: number }>(
      t.db,
      sql`select t.weighted, t.people from public.poll_tallies t join public.answers a on a.id = t.answer_id
          where t.poll_id = ${poll.id} and a.display_name = 'Messi'`,
    );
    expect(Number(messi?.weighted)).toBe(6);
    const view = await t.engine.getPollView(poll.slug);
    expect(view?.totals.weighted).toBe(6 + 122); // author, 120 others, the fresh account, the lurker
    expect(view?.belowLine.share).toBeCloseTo(6 / 128, 5);

    // Deleting the case drops the voice back to 1; the vote stays.
    expect(await t.engine.deleteArgument({ userId: author }, arg.id)).toEqual({ kind: "ok" });
    mine = await t.engine.getMyVote(poll.slug, { userId: author });
    expect(mine?.voice).toBe(1);

    expect(await t.engine.recomputeTallies({ pollId: poll.id })).toEqual({ pollsChecked: 1, driftFixed: 0 });
  }, 60_000);

  it("holds small polls level with the 10% cap", async () => {
    const poll = await t.poll();
    const author = await t.user();
    await vote(author, poll.slug, "Messi", { argument: CASE });
    const arg = (await t.engine.listArguments(poll.slug, { sort: "top" }, null)).items[0];
    const others = [await t.user(), await t.user(), await t.user(), await t.user()];
    for (const o of others) {
      await vote(o, poll.slug, "Pelé");
      await t.engine.secondArgument({ userId: o }, arg.id);
    }
    // 5 voters: cap is 0.5, so voice is 1.5 whatever the seconds.
    expect((await t.engine.getMyVote(poll.slug, { userId: author }))?.voice).toBe(1.5);
    // A sixth voter lifts the cap to 0.6 for everyone, live.
    await vote(await t.user(), poll.slug, "Pelé");
    expect((await t.engine.getMyVote(poll.slug, { userId: author }))?.voice).toBe(1.6);
    expect(await t.engine.recomputeTallies({ pollId: poll.id })).toEqual({ pollsChecked: 1, driftFixed: 0 });
  });

  it("merges and unmerges answers, carrying votes and voice", async () => {
    const poll = await t.poll();
    const users = [await t.user(), await t.user(), await t.user(), await t.user()];
    await vote(users[0], poll.slug, "Leo Messi");
    await vote(users[1], poll.slug, "Leo Messi");
    await vote(users[2], poll.slug, "Lionel Messi");
    await vote(users[3], poll.slug, "Lionel Messi");
    const answers = await rows<{ id: string; display_name: string }>(
      t.db,
      sql`select id, display_name from public.answers where poll_id = ${poll.id}`,
    );
    const leo = answers.find((a) => a.display_name === "Leo Messi")!;
    const lionel = answers.find((a) => a.display_name === "Lionel Messi")!;
    expect(
      await t.engine.mergeAnswers({ fromAnswerId: leo.id, intoAnswerId: lionel.id, actor: { kind: "human", userId: users[0] }, reason: "same person" }),
    ).toEqual({ kind: "ok" });
    let view = await t.engine.getPollView(poll.slug);
    expect(view?.board[0]).toMatchObject({ name: "Lionel Messi", people: 4 });
    expect(view?.record.merged).toBe(1);
    // Typing the merged name now lands on the survivor.
    const late = await t.user();
    expect(await vote(late, poll.slug, "Leo Messi", { confirmNew: true })).toMatchObject({ vote: { name: "Leo Messi" } });

    // Undo is refused while a live answer holds the same text; remove it and undo works.
    const late2 = await t.user();
    void late2;
    await t.db.execute(sql`delete from public.votes where user_id = ${late}`);
    await t.db.execute(sql`delete from public.poll_tallies where answer_id in (select id from public.answers where poll_id = ${poll.id} and status = 'pending' and display_name = 'Leo Messi')`);
    await t.db.execute(sql`update public.answers set status = 'removed' where poll_id = ${poll.id} and status = 'pending' and display_name = 'Leo Messi'`);
    expect(await t.engine.unmergeAnswer({ answerId: leo.id, actorUserId: users[0], reason: "different" })).toEqual({ kind: "ok" });
    view = await t.engine.getPollView(poll.slug);
    expect(view?.totals.voters).toBe(4);
    const people = await rows<{ display_name: string; people: number }>(
      t.db,
      sql`select a.display_name, t.people from public.poll_tallies t join public.answers a on a.id = t.answer_id
          where t.poll_id = ${poll.id} order by a.display_name`,
    );
    expect(people).toEqual([
      { display_name: "Leo Messi", people: 2 },
      { display_name: "Lionel Messi", people: 2 },
    ]);
    expect(await t.engine.recomputeTallies({ pollId: poll.id })).toEqual({ pollsChecked: 1, driftFixed: 0 });
  });

  it("finds and fixes drift", async () => {
    const poll = await t.poll();
    await vote(await t.user(), poll.slug, "Kaká");
    await t.db.execute(sql`update public.poll_tallies set people = 99 where poll_id = ${poll.id}`);
    const fixed = await t.engine.recomputeTallies({ pollId: poll.id });
    expect(fixed.driftFixed).toBeGreaterThan(0);
    expect((await t.engine.getPollView(poll.slug))?.belowLine).toMatchObject({ answers: 1, names: ["Kaká"] });
    const logged = await one(t.db, sql`select 1 from public.mod_actions where action = 'recompute_drift' and poll_id = ${poll.id}`);
    expect(logged).toBeTruthy();
  });

  it("lets answers leave the board after 7 days under 1.5%", async () => {
    const poll = await t.poll();
    const backers: string[] = [];
    for (let i = 0; i < 3; i++) {
      const u = await t.user();
      backers.push(u);
      await vote(u, poll.slug, "Garrincha");
    }
    expect((await t.engine.getPollView(poll.slug))?.boardSize).toBe(1);
    for (let i = 0; i < 260; i++) await vote(await t.user(), poll.slug, i % 2 ? "Messi" : "Pelé");
    // 3 of 263 is 1.1%: under the exit line, but it keeps its seat for now.
    let view = await t.engine.getPollView(poll.slug);
    expect(view?.board.map((r) => r.name)).toContain("Garrincha");
    t.clock.advance(8 * 24 * HOUR);
    await t.engine.recomputeTallies({ pollId: poll.id });
    view = await t.engine.getPollView(poll.slug);
    expect(view?.board.map((r) => r.name)).not.toContain("Garrincha");
    expect(view?.belowLine.answers).toBe(1);
  }, 60_000);

  it("snapshots, landing rows, cards, search and profiles read the same numbers", async () => {
    const poll = await t.poll({ question: "Who is the greatest goalkeeper of all time?", slug: "greatest-goalkeeper-of-all-time" });
    const u = await t.user({ name: "keeper fan" });
    for (const name of ["Buffon", "Buffon", "Buffon", "Yashin", "Yashin", "Yashin"]) {
      await vote(name === "Buffon" && u ? await t.user() : await t.user(), poll.slug, name);
    }
    await vote(u, poll.slug, "Buffon", { argument: CASE });
    expect((await t.engine.writeSnapshots(t.clock.now.toISOString().slice(0, 10))).polls).toBeGreaterThan(0);

    const rows_ = await t.engine.getLandingRows({ userId: u });
    expect(rows_.mostVoted.length).toBeGreaterThan(0);
    expect(rows_.forYou).toBeDefined();
    const card = rows_.mostVoted.find((c) => c.slug === poll.slug) ?? (await t.engine.listPollCards({ limit: 200 })).items.find((c) => c.slug === poll.slug);
    expect(card?.top[0]?.name).toBe("Buffon");
    expect(card?.path).toBe("/football/greatest-goalkeeper-of-all-time");

    const found = await t.engine.search("buffon");
    expect(found.polls.map((p) => p.slug)).toContain(poll.slug);
    const nothing = await t.engine.search("greatest snooker player");
    expect(nothing.polls).toHaveLength(0);
    expect(nothing.askSuggestion?.question).toBe("Who is the greatest snooker player of all time?");

    const view = await t.engine.getPollView(poll.slug);
    expect(view?.answerSentence).toMatch(/voters rank Buffon the greatest goalkeeper of all time \(\d+%\), ahead of Yashin/);

    const username = (await one<{ username: string }>(t.db, sql`select username::text as username from public.users where id = ${u}`))!.username;
    const passport = await t.engine.getProfile(username);
    expect(passport).toMatchObject({ stats: { votes: 1 }, stamps: [{ categorySlug: "football" }] });

    const nav = await t.engine.getNavigation();
    expect(nav.find((g) => g.slug === "sport")?.categories.map((c) => c.slug)).toContain("football");
    const category = await t.engine.getCategoryPage("football", { userId: u });
    expect(category?.totals.polls).toBeGreaterThan(0);
    expect(await t.engine.setFollow({ userId: u }, { categorySlug: "football", following: true })).toEqual({ kind: "ok" });
    expect((await t.engine.getCategoryPage("football", { userId: u }))?.following).toBe(true);
    const history = await t.engine.getRankHistory(poll.slug);
    expect(history?.series[0]?.points.length).toBe(1);
    const inbox = await t.engine.listNotifications({ userId: u }, {});
    expect(Array.isArray(inbox.items)).toBe(true);
  }, 60_000);

  it("lets a delegate table a motion", async () => {
    const u = await t.user();
    expect(await t.engine.getAskEligibility({ userId: u })).toMatchObject({ isDelegate: false, votesNeeded: 5 });
    for (let i = 0; i < 5; i++) {
      const p = await t.poll();
      await vote(u, p.slug, "Someone");
    }
    expect(await t.engine.getAskEligibility({ userId: u })).toMatchObject({ isDelegate: true, dailyLimit: 1, remainingToday: 1 });
    const live = await t.engine.submitQuestion(
      { userId: u },
      { templateKey: "best-in-place", slotValues: ["biryani", "Hyderabad"], categorySlug: "food" },
    );
    expect(live).toMatchObject({ kind: "live", poll: { question: "What is the best biryani in Hyderabad?", path: "/food/best-biryani-in-hyderabad" } });
    expect(
      await t.engine.submitQuestion({ userId: u }, { templateKey: "best-in-place", slotValues: ["pizza", "Naples"], categorySlug: "food" }),
    ).toMatchObject({ kind: "limit_reached" });
    t.clock.advance(24 * HOUR);
    expect(
      await t.engine.submitQuestion({ userId: u }, { templateKey: "best-in-place", slotValues: ["biryani", "Hyderabad"], categorySlug: "food" }),
    ).toMatchObject({ kind: "duplicate" });
  });

  it("replies, likes, flags and reports", async () => {
    const poll = await t.poll();
    const [a, b, c, d] = [await t.user(), await t.user(), await t.user(), await t.user()];
    await vote(a, poll.slug, "Cruyff", { argument: CASE });
    const arg = (await t.engine.listArguments(poll.slug, { sort: "new" }, null)).items[0];
    const reply = await t.engine.postReply({ userId: b }, { argumentId: arg.id, body: "Total football, yes." });
    expect(reply.kind).toBe("posted");
    if (reply.kind === "posted") {
      expect(await t.engine.likeReply({ userId: c }, reply.reply.id)).toEqual({ kind: "ok" });
      const replies = await t.engine.listReplies(arg.id, {}, { userId: c });
      expect(replies.items[0]).toMatchObject({ likes: 1, likedByMe: true });
    }
    await vote(b, poll.slug, "Johan Cruijff", { confirmNew: true });
    const ids = await rows<{ id: string; display_name: string }>(t.db, sql`select id, display_name from public.answers where poll_id = ${poll.id}`);
    const from = ids.find((x) => x.display_name === "Johan Cruijff")!.id;
    const into = ids.find((x) => x.display_name === "Cruyff")!.id;
    for (const u of [a, c, d]) await t.engine.flagSameAs({ userId: u }, { answerId: from, sameAsAnswerId: into });
    expect(t.events.filter((e) => e.name === "answer/flagged")).toHaveLength(1);
    expect(await t.engine.report({ userId: c }, { target: "argument", targetId: arg.id, reason: "spam" })).toEqual({ kind: "ok" });
  });
});
