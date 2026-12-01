/**
 * Every write a voter can make. Each one:
 * - checks who is acting (signed out, suspended, posting ban) and returns a result, never throws,
 *   for a rule the voter can hit;
 * - runs moderation BEFORE opening a transaction (the Clerk can take up to 3 seconds);
 * - does the raw write and the tally update in ONE transaction, holding the poll row lock;
 * - sends background events only after the transaction commits.
 */
import { sql } from "drizzle-orm";
import { blockMessages } from "@/copy";
import type { BlockReason, Blocked } from "@/contracts/engine";
import type {
  CastVoteInput,
  CastVoteResult,
  EditArgumentResult,
  PostArgumentInput,
  PostArgumentResult,
  PostReplyResult,
  ReportTarget,
  RequestSignals,
  SecondResult,
  SimpleResult,
} from "@/contracts/engine";
import { flush, moderate, type EngineDeps, type PendingEvent } from "./deps";
import { createAnswer, resolveAnswer } from "./matching";
import { argumentKind, nextChangeAt, secondCounts } from "./rules";
import { normalise } from "@/lib/normalise";
import type { Settings } from "./settings";
import { isUuid, one, rows, run, uuidArray, type Executor } from "./sql";
import {
  applyContributionDiff,
  capSensitiveVoters,
  isFrozen,
  lockPoll,
  readContributions,
  refreshArgumentCounters,
  refreshBoard,
  type Ctx,
} from "./tally";
import { argumentViews, myVote, replyViews } from "./views";

export const blocked = (reason: BlockReason, message?: string): Blocked => ({
  kind: "blocked",
  reason,
  message: message ?? blockMessages[reason],
});

export type Env = {
  deps: EngineDeps;
  now: Date;
  settings: Settings;
};

/** Run `fn` in a transaction with a Ctx, then send its events. */
export async function inTx<T>(env: Env, fn: (ctx: Ctx, events: PendingEvent[]) => Promise<T>): Promise<T> {
  const events: PendingEvent[] = [];
  const result = await env.deps.db.transaction(async (tx) =>
    fn({ tx: tx as unknown as Executor, now: env.now, settings: env.settings }, events),
  );
  await flush(env.deps, events);
  return result;
}

type ActorRow = {
  id: string;
  created_at: Date;
  email_verified_at: Date | null;
  is_banned: boolean;
  posting_banned_until: Date | null;
};

export async function actorRow(db: Executor, userId: string): Promise<ActorRow | undefined> {
  if (!isUuid(userId)) return undefined;
  return one<ActorRow>(
    db,
    sql`select id, created_at, email_verified_at, is_banned, posting_banned_until from public.users where id = ${userId}`,
  );
}

/** Voting and seconding: signed in and not suspended. */
async function checkVoter(env: Env, userId: string): Promise<Blocked | ActorRow> {
  const user = await actorRow(env.deps.db, userId);
  if (!user) return blocked("signed_out");
  if (user.is_banned) return blocked("voting_suspended");
  return user;
}

/** Posting cases, comments and replies: also no posting ban. */
async function checkPoster(env: Env, userId: string): Promise<Blocked | ActorRow> {
  const user = await checkVoter(env, userId);
  if ("kind" in user) return user;
  if (user.posting_banned_until && new Date(user.posting_banned_until).getTime() > env.now.getTime()) {
    return blocked("posting_banned");
  }
  return user;
}

async function livePoll(db: Executor, slug: string) {
  return one<{ id: string; category_id: string; question: string; status: string }>(
    db,
    sql`select id, category_id, question, status from public.polls where slug = ${slug}`,
  );
}

async function logSignals(ctx: Ctx, userId: string, kind: "vote" | "second" | "argument", signals?: RequestSignals) {
  if (!signals || (!signals.ipHash && !signals.deviceHash)) return;
  await run(
    ctx.tx,
    sql`insert into public.account_signals (user_id, kind, ip_hash, device_hash)
        values (${userId}, ${kind}, ${signals.ipHash ?? null}, ${signals.deviceHash ?? null})`,
  );
}

// ---------------------------------------------------------------------------
// Votes
// ---------------------------------------------------------------------------

export async function castVote(
  env: Env,
  userId: string,
  input: CastVoteInput & { confirmNew?: boolean },
  signals: RequestSignals | undefined,
  postArgumentFn: (body: string) => Promise<PostArgumentResult>,
): Promise<CastVoteResult> {
  const user = await checkVoter(env, userId);
  if ("kind" in user) return user;
  const pollRow = await livePoll(env.deps.db, input.pollSlug);
  if (!pollRow || pollRow.status !== "live") return blocked("poll_not_live");

  // A brand-new write-in is moderated before anything is written. Known answers skip this.
  let moderatedNew: { decision: "allow" | "block" | "queue" } | null = null;
  const typed = (input.text ?? "").trim();

  for (let attempt = 0; attempt < 2; attempt++) {
    const outcome = await inTx(env, async (ctx, events): Promise<CastVoteResult | { kind: "moderate"; text: string }> => {
      const poll = await lockPoll(ctx, pollRow.id);
      if (!poll || poll.status !== "live") return blocked("poll_not_live");

      const existing = await one<{ id: string; answer_id: string; created_at: Date; changed_at: Date | null; normalised: string }>(
        ctx.tx,
        sql`select v.id, v.answer_id, v.created_at, v.changed_at, a.normalised
            from public.votes v join public.answers a on a.id = v.answer_id
            where v.poll_id = ${poll.id} and v.user_id = ${userId} for update of v`,
      );

      // 24-hour rule, checked before anything is created. Re-picking the same answer is not a change.
      if (existing) {
        const retry = nextChangeAt(new Date(existing.changed_at ?? existing.created_at), env.now, env.settings.votes);
        if (retry) {
          const sameById = input.answerId === existing.answer_id;
          const sameByText = !input.answerId && !input.entityId && normalise(typed) === existing.normalised;
          if (sameById || sameByText) {
            const vote = await myVote(ctx, poll.id, userId);
            if (vote) return { kind: "same_answer", vote };
          } else {
            return { kind: "too_soon", retryAt: retry.toISOString() };
          }
        }
      }

      const resolution = await resolveAnswer(ctx, { id: poll.id, categoryId: pollRow.category_id }, {
        text: typed,
        answerId: input.answerId,
        entityId: input.entityId,
        confirmNew: input.confirmNew,
      });
      if (resolution.kind === "empty") return blocked("moderation", "Type an answer to vote.");
      if (resolution.kind === "did_you_mean" || resolution.kind === "which_one") return resolution;

      let answerId: string;
      let created = false;
      if (resolution.kind === "new") {
        if (!moderatedNew) return { kind: "moderate", text: resolution.name };
        if (moderatedNew.decision === "block") return blocked("moderation");
        const a = await createAnswer(ctx, poll.id, resolution.name, resolution.normalised, userId);
        answerId = a.id;
        created = a.created;
      } else {
        answerId = resolution.answerId;
        created = resolution.created;
      }

      if (existing && existing.answer_id === answerId) {
        const vote = await myVote(ctx, poll.id, userId);
        if (vote) return { kind: "same_answer", vote };
      }

      // Who can this write change? The voter; on a first vote, the authors of cases they already
      // seconded here (those seconds now count); in a small poll, anyone the 10% cap holds back.
      const affected = new Set<string>([userId]);
      let secondedHere: string[] = [];
      if (!existing) {
        const seconded = await rows<{ argument_id: string; author_id: string }>(
          ctx.tx,
          sql`select a.id as argument_id, a.user_id as author_id
              from public.argument_upvotes up join public.arguments a on a.id = up.argument_id
              where up.user_id = ${userId} and a.poll_id = ${poll.id}`,
        );
        secondedHere = seconded.map((s) => s.argument_id);
        for (const s of seconded) affected.add(s.author_id);
        for (const id of await capSensitiveVoters(ctx, poll.id, poll.voterCount)) affected.add(id);
      }
      const votersBefore = poll.voterCount;
      const before = await readContributions(ctx, poll.id, [...affected]);

      const raw = (typed || resolution.name).slice(0, 120);
      if (existing) {
        await run(
          ctx.tx,
          sql`update public.votes set answer_id = ${answerId}, raw_input = ${raw}, changed_at = ${env.now.toISOString()}
              where id = ${existing.id}`,
        );
        await run(
          ctx.tx,
          sql`insert into public.vote_history (vote_id, poll_id, user_id, from_answer_id, to_answer_id, reason, changed_at)
              values (${existing.id}, ${poll.id}, ${userId}, ${existing.answer_id}, ${answerId}, 'switch', ${env.now.toISOString()})`,
        );
      } else {
        await run(
          ctx.tx,
          sql`insert into public.votes (poll_id, user_id, answer_id, raw_input, created_at)
              values (${poll.id}, ${userId}, ${answerId}, ${raw}, ${env.now.toISOString()})`,
        );
        await refreshArgumentCounters(ctx, secondedHere);
      }

      const votersAfter = existing ? votersBefore : votersBefore + 1;
      const after = await readContributions(ctx, poll.id, [...affected]);
      const { touched } = await applyContributionDiff(ctx, poll, before, after, votersBefore, votersAfter);
      const board = await refreshBoard(ctx, poll);
      await logSignals(ctx, userId, "vote", signals);

      if (created) events.push({ name: "answer/created", data: { answerId, pollId: poll.id } });
      for (const near of board.nearThreshold) {
        if (touched.has(near)) events.push({ name: "answer/near-threshold", data: { answerId: near, pollId: poll.id } });
      }

      const vote = await myVote(ctx, poll.id, userId);
      if (!vote) throw new Error("vote vanished inside its own transaction");
      return { kind: "counted", vote, switched: Boolean(existing), argumentId: null };
    });

    if (outcome.kind === "moderate") {
      const verdict = await moderate(env.deps, outcome.text, "answer", { pollQuestion: pollRow.question });
      moderatedNew = { decision: verdict.decision };
      if (verdict.decision === "block") return blocked("moderation");
      continue;
    }
    if (outcome.kind === "counted" && input.argument?.trim()) {
      const posted = await postArgumentFn(input.argument);
      return { ...outcome, argumentId: posted.kind === "posted" ? posted.argument.id : null };
    }
    return outcome;
  }
  throw new Error("castVote: moderation retry did not settle");
}

// ---------------------------------------------------------------------------
// Cases and comments
// ---------------------------------------------------------------------------

export async function postArgument(
  env: Env,
  userId: string,
  input: PostArgumentInput,
  signals?: RequestSignals,
): Promise<PostArgumentResult> {
  const user = await checkPoster(env, userId);
  if ("kind" in user) return user;
  const pollRow = await livePoll(env.deps.db, input.pollSlug);
  if (!pollRow || pollRow.status !== "live") return blocked("poll_not_live");
  const body = (input.body ?? "").trim().slice(0, 2000);
  if (!body) return blocked("moderation", "Write something first.");

  const vote = await one<{ answer_id: string }>(
    env.deps.db,
    sql`select answer_id from public.votes where poll_id = ${pollRow.id} and user_id = ${userId}`,
  );
  if (!vote) return { kind: "must_vote_first" };
  const kind = argumentKind(body, env.settings.arguments);
  if (kind === "case") {
    const made = await one<{ id: string }>(
      env.deps.db,
      sql`select id from public.arguments where poll_id = ${pollRow.id} and user_id = ${userId}
            and answer_id = ${vote.answer_id} and kind = 'case' and deleted_at is null and removed_at is null`,
    );
    if (made) return { kind: "already_made", argumentId: made.id };
  }

  const verdict = await moderate(env.deps, body, "argument", { pollQuestion: pollRow.question });
  if (verdict.decision === "block") return blocked("moderation");

  const id = await inTx(env, async (ctx, events) => {
    const poll = await lockPoll(ctx, pollRow.id);
    if (!poll || poll.status !== "live") return null;
    // Re-read the vote under the lock: it may have switched since the checks above.
    const current = await one<{ answer_id: string }>(
      ctx.tx,
      sql`select answer_id from public.votes where poll_id = ${poll.id} and user_id = ${userId}`,
    );
    if (!current) return null;
    const inserted = await one<{ id: string }>(
      ctx.tx,
      sql`insert into public.arguments (poll_id, user_id, answer_id, kind, body, edit_until, created_at)
          values (${poll.id}, ${userId}, ${current.answer_id}, ${kind}, ${body},
                  ${new Date(env.now.getTime() + env.settings.arguments.editMinutes * 60_000).toISOString()},
                  ${env.now.toISOString()})
          on conflict do nothing returning id`,
    );
    if (!inserted) return "duplicate" as const;
    await run(ctx.tx, sql`update public.polls set argument_count = argument_count + 1 where id = ${poll.id}`);
    await logSignals(ctx, userId, "argument", signals);
    events.push({ name: "argument/posted", data: { argumentId: inserted.id, pollId: poll.id } });
    return inserted.id;
  });
  if (id === null) return { kind: "must_vote_first" };
  if (id === "duplicate") {
    const made = await one<{ id: string }>(
      env.deps.db,
      sql`select id from public.arguments where poll_id = ${pollRow.id} and user_id = ${userId}
            and kind = 'case' and deleted_at is null and removed_at is null
          order by created_at desc limit 1`,
    );
    return { kind: "already_made", argumentId: made?.id ?? "" };
  }
  const [argument] = await readArguments(env, [id], userId);
  return { kind: "posted", argument };
}

async function readArguments(env: Env, ids: string[], viewerId: string | null) {
  return argumentViews({ tx: env.deps.db, now: env.now, settings: env.settings }, ids, viewerId);
}

type OwnArgument = {
  id: string;
  poll_id: string;
  user_id: string;
  answer_id: string;
  kind: "case" | "comment";
  edit_until: Date;
  question: string;
};

async function ownArgument(env: Env, userId: string, argumentId: string): Promise<OwnArgument | undefined> {
  if (!isUuid(argumentId)) return undefined;
  return one<OwnArgument>(
    env.deps.db,
    sql`select a.id, a.poll_id, a.user_id, a.answer_id, a.kind, a.edit_until, p.question
        from public.arguments a join public.polls p on p.id = a.poll_id
        where a.id = ${argumentId} and a.user_id = ${userId} and a.deleted_at is null and a.removed_at is null`,
  );
}

export async function editArgument(
  env: Env,
  userId: string,
  input: { argumentId: string; body: string },
): Promise<EditArgumentResult> {
  const user = await checkPoster(env, userId);
  if ("kind" in user) return user;
  const arg = await ownArgument(env, userId, input.argumentId);
  if (!arg) return { kind: "not_found" };
  if (new Date(arg.edit_until).getTime() < env.now.getTime()) {
    return { kind: "locked", lockedAt: new Date(arg.edit_until).toISOString() };
  }
  const body = (input.body ?? "").trim().slice(0, 2000);
  if (!body) return blocked("moderation", "Write something first.");
  // A case stays a case: it may already have seconds. (Interim copy until the contract has a code.)
  if (arg.kind === "case" && argumentKind(body, env.settings.arguments) !== "case") {
    return blocked("moderation", `A case needs at least ${env.settings.arguments.minCaseLength} characters.`);
  }
  const verdict = await moderate(env.deps, body, "argument", { pollQuestion: arg.question });
  if (verdict.decision === "block") return blocked("moderation");
  await run(
    env.deps.db,
    sql`update public.arguments set body = ${body} where id = ${arg.id} and edit_until >= ${env.now.toISOString()}`,
  );
  if (verdict.decision === "queue") {
    await flush(env.deps, [{ name: "argument/posted", data: { argumentId: arg.id, pollId: arg.poll_id } }]);
  }
  const [argument] = await readArguments(env, [arg.id], userId);
  return { kind: "edited", argument };
}

export async function addArgumentUpdate(
  env: Env,
  userId: string,
  input: { argumentId: string; note: string },
): Promise<SimpleResult> {
  const user = await checkPoster(env, userId);
  if ("kind" in user) return user;
  const arg = await ownArgument(env, userId, input.argumentId);
  if (!arg) return { kind: "not_found" };
  const note = (input.note ?? "").trim().slice(0, 1000);
  if (!note) return blocked("moderation", "Write something first.");
  const verdict = await moderate(env.deps, note, "argument", { pollQuestion: arg.question });
  if (verdict.decision === "block") return blocked("moderation");
  await run(
    env.deps.db,
    sql`update public.arguments set update_note = ${note}, update_note_at = ${env.now.toISOString()} where id = ${arg.id}`,
  );
  return { kind: "ok" };
}

export async function deleteArgument(env: Env, userId: string, argumentId: string): Promise<SimpleResult> {
  const user = await actorRow(env.deps.db, userId);
  if (!user) return blocked("signed_out");
  const arg = await ownArgument(env, userId, argumentId);
  if (!arg) return { kind: "not_found" };
  await inTx(env, async (ctx) => {
    const poll = await lockPoll(ctx, arg.poll_id);
    if (!poll) return;
    const before = await readContributions(ctx, poll.id, [userId]);
    await run(ctx.tx, sql`update public.arguments set deleted_at = ${env.now.toISOString()} where id = ${arg.id}`);
    await run(ctx.tx, sql`update public.polls set argument_count = greatest(argument_count - 1, 0) where id = ${poll.id}`);
    const after = await readContributions(ctx, poll.id, [userId]);
    if (!isFrozen(poll, env.now)) {
      await applyContributionDiff(ctx, poll, before, after, poll.voterCount, poll.voterCount);
      await refreshBoard(ctx, poll);
    }
  });
  return { kind: "ok" };
}

export async function secondArgument(
  env: Env,
  userId: string,
  argumentId: string,
  signals?: RequestSignals,
): Promise<SecondResult> {
  const user = await checkVoter(env, userId);
  if ("kind" in user) return user;
  if (!isUuid(argumentId)) return { kind: "not_found" };
  const arg = await one<{ id: string; poll_id: string; user_id: string; kind: string; status: string }>(
    env.deps.db,
    sql`select a.id, a.poll_id, a.user_id, a.kind, p.status from public.arguments a
        join public.polls p on p.id = a.poll_id
        where a.id = ${argumentId} and a.deleted_at is null and a.removed_at is null`,
  );
  if (!arg) return { kind: "not_found" };
  if (arg.status !== "live") return blocked("poll_not_live");
  if (arg.user_id === userId) return { kind: "own_argument" };

  return inTx(env, async (ctx) => {
    const poll = await lockPoll(ctx, arg.poll_id);
    if (!poll) return { kind: "not_found" } as const;
    const author = [arg.user_id];
    const before = await readContributions(ctx, poll.id, author);
    const removed = await rows<{ argument_id: string }>(
      ctx.tx,
      sql`delete from public.argument_upvotes where argument_id = ${arg.id} and user_id = ${userId} returning argument_id`,
    );
    const secondedByMe = removed.length === 0;
    if (secondedByMe) {
      await run(
        ctx.tx,
        sql`insert into public.argument_upvotes (argument_id, user_id, created_at)
            values (${arg.id}, ${userId}, ${env.now.toISOString()}) on conflict do nothing`,
      );
    }
    await refreshArgumentCounters(ctx, [arg.id]);
    const after = await readContributions(ctx, poll.id, author);
    const frozen = isFrozen(poll, env.now);
    if (!frozen) {
      await applyContributionDiff(ctx, poll, before, after, poll.voterCount, poll.voterCount);
      await refreshBoard(ctx, poll);
    }
    await logSignals(ctx, userId, "second", signals);

    const facts = await one<{ voted: boolean; seconds_count: number }>(
      ctx.tx,
      sql`select exists (select 1 from public.votes where poll_id = ${poll.id} and user_id = ${userId}) as voted,
            (select seconds_count from public.arguments where id = ${arg.id}) as seconds_count`,
    );
    const counted =
      secondedByMe &&
      !frozen &&
      arg.kind === "case" &&
      secondCounts(
        {
          votedInPoll: Boolean(facts?.voted),
          accountCreatedAt: new Date(user.created_at),
          emailVerified: Boolean(user.email_verified_at),
          banned: user.is_banned,
          isAuthor: false,
        },
        env.now,
        env.settings.secondsEligibility,
      );
    return { kind: "ok", seconds: Number(facts?.seconds_count ?? 0), counted, secondedByMe } as const;
  });
}

// ---------------------------------------------------------------------------
// Replies, flags, reports, follows, notifications
// ---------------------------------------------------------------------------

export async function postReply(
  env: Env,
  userId: string,
  input: { argumentId: string; body: string },
): Promise<PostReplyResult> {
  const user = await checkPoster(env, userId);
  if ("kind" in user) return user;
  if (!isUuid(input.argumentId)) return { kind: "not_found" };
  const arg = await one<{ id: string; poll_id: string; question: string; status: string }>(
    env.deps.db,
    sql`select a.id, a.poll_id, p.question, p.status from public.arguments a join public.polls p on p.id = a.poll_id
        where a.id = ${input.argumentId} and a.deleted_at is null and a.removed_at is null`,
  );
  if (!arg) return { kind: "not_found" };
  if (arg.status !== "live") return blocked("poll_not_live");
  const body = (input.body ?? "").trim().slice(0, 1000);
  if (!body) return blocked("moderation", "Write something first.");
  const verdict = await moderate(env.deps, body, "reply", { pollQuestion: arg.question });
  if (verdict.decision === "block") return blocked("moderation");
  const id = await inTx(env, async (ctx, events) => {
    const inserted = await one<{ id: string }>(
      ctx.tx,
      sql`insert into public.replies (argument_id, poll_id, user_id, body, created_at)
          values (${arg.id}, ${arg.poll_id}, ${userId}, ${body}, ${env.now.toISOString()}) returning id`,
    );
    if (!inserted) throw new Error("reply insert returned nothing");
    await run(ctx.tx, sql`update public.arguments set reply_count = reply_count + 1 where id = ${arg.id}`);
    events.push({ name: "reply/posted", data: { replyId: inserted.id, pollId: arg.poll_id } });
    return inserted.id;
  });
  const [reply] = await replyViews({ tx: env.deps.db, now: env.now, settings: env.settings }, [id], userId);
  return { kind: "posted", reply };
}

export async function likeReply(env: Env, userId: string, replyId: string): Promise<SimpleResult> {
  const user = await checkVoter(env, userId);
  if ("kind" in user) return user;
  if (!isUuid(replyId)) return { kind: "not_found" };
  const reply = await one<{ id: string }>(
    env.deps.db,
    sql`select id from public.replies where id = ${replyId} and deleted_at is null and removed_at is null`,
  );
  if (!reply) return { kind: "not_found" };
  await inTx(env, async (ctx) => {
    const removed = await rows<{ reply_id: string }>(
      ctx.tx,
      sql`delete from public.reply_likes where reply_id = ${replyId} and user_id = ${userId} returning reply_id`,
    );
    if (removed.length === 0) {
      await run(ctx.tx, sql`insert into public.reply_likes (reply_id, user_id) values (${replyId}, ${userId}) on conflict do nothing`);
    }
    await run(
      ctx.tx,
      sql`update public.replies set likes_count = (select count(*)::int from public.reply_likes where reply_id = ${replyId})
          where id = ${replyId}`,
    );
  });
  return { kind: "ok" };
}

export const SAME_AS_FLAGS_TO_QUEUE = 3;

export async function flagSameAs(
  env: Env,
  userId: string,
  input: { answerId: string; sameAsAnswerId: string },
): Promise<SimpleResult> {
  const user = await checkVoter(env, userId);
  if ("kind" in user) return user;
  if (!isUuid(input.answerId) || !isUuid(input.sameAsAnswerId) || input.answerId === input.sameAsAnswerId) {
    return { kind: "not_found" };
  }
  const pair = await one<{ poll_id: string }>(
    env.deps.db,
    sql`select a.poll_id from public.answers a join public.answers b on b.poll_id = a.poll_id
        where a.id = ${input.answerId} and b.id = ${input.sameAsAnswerId}
          and a.status = 'pending' and b.status in ('pending', 'listed')`,
  );
  if (!pair) return { kind: "not_found" };
  const count = await inTx(env, async (ctx, events) => {
    await run(
      ctx.tx,
      sql`insert into public.answer_flags (answer_id, same_as_answer_id, user_id)
          values (${input.answerId}, ${input.sameAsAnswerId}, ${userId})
          on conflict (answer_id, user_id) do update set same_as_answer_id = excluded.same_as_answer_id`,
    );
    const n = await one<{ n: number }>(
      ctx.tx,
      sql`select count(*)::int as n from public.answer_flags
          where answer_id = ${input.answerId} and same_as_answer_id = ${input.sameAsAnswerId}`,
    );
    if (n?.n === SAME_AS_FLAGS_TO_QUEUE) {
      events.push({
        name: "answer/flagged",
        data: { answerId: input.answerId, sameAsAnswerId: input.sameAsAnswerId, pollId: pair.poll_id },
      });
    }
    return n?.n ?? 0;
  });
  void count;
  return { kind: "ok" };
}

const REPORT_TABLES: Record<ReportTarget, string> = {
  poll: "polls",
  answer: "answers",
  argument: "arguments",
  reply: "replies",
  user: "users",
};

export async function report(
  env: Env,
  userId: string,
  input: { target: ReportTarget; targetId: string; reason: string },
): Promise<SimpleResult> {
  const user = await actorRow(env.deps.db, userId);
  if (!user) return blocked("signed_out");
  const table = REPORT_TABLES[input.target];
  if (!table || !isUuid(input.targetId)) return { kind: "not_found" };
  const exists = await one<{ id: string }>(
    env.deps.db,
    sql`select id from ${sql.identifier("public")}.${sql.identifier(table)} where id = ${input.targetId}`,
  );
  if (!exists) return { kind: "not_found" };
  const reason = (input.reason ?? "").trim().slice(0, 500) || "No reason given";
  await run(
    env.deps.db,
    sql`insert into public.reports (reporter_id, target_type, target_id, reason)
        values (${userId}, ${input.target}, ${input.targetId}, ${reason})
        on conflict do nothing`,
  );
  return { kind: "ok" };
}

export async function setFollow(
  env: Env,
  userId: string,
  input: { categorySlug: string; following: boolean },
): Promise<SimpleResult> {
  const user = await actorRow(env.deps.db, userId);
  if (!user) return blocked("signed_out");
  const category = await one<{ id: string }>(
    env.deps.db,
    sql`select id from public.categories where slug = ${input.categorySlug} and is_active`,
  );
  if (!category) return { kind: "not_found" };
  if (input.following) {
    await run(
      env.deps.db,
      sql`insert into public.follows (user_id, category_id) values (${userId}, ${category.id}) on conflict do nothing`,
    );
  } else {
    await run(env.deps.db, sql`delete from public.follows where user_id = ${userId} and category_id = ${category.id}`);
  }
  return { kind: "ok" };
}

export async function markNotificationsRead(env: Env, userId: string, ids: string[] | "all"): Promise<SimpleResult> {
  const user = await actorRow(env.deps.db, userId);
  if (!user) return blocked("signed_out");
  const now = env.now.toISOString();
  if (ids === "all") {
    await run(env.deps.db, sql`update public.notifications set read_at = ${now} where user_id = ${userId} and read_at is null`);
  } else {
    const valid = ids.filter(isUuid);
    if (valid.length > 0) {
      await run(
        env.deps.db,
        sql`update public.notifications set read_at = ${now}
            where user_id = ${userId} and read_at is null
              and id = any(${uuidArray(valid)})`,
      );
    }
  }
  return { kind: "ok" };
}
