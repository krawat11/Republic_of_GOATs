/**
 * Live tallies. Every vote, switch, second and deletion runs inside one transaction that:
 *   1. locks the poll row (one writer per poll at a time),
 *   2. reads the "contribution" (answer + voice) of every voter the write can affect,
 *   3. does the raw write,
 *   4. reads those contributions again and moves poll_tallies by the difference,
 *   5. refreshes shares, seats and ranks.
 * The nightly recompute rebuilds the same numbers from the raw tables and compares.
 */
import { sql, type SQL } from "drizzle-orm";
import {
  capCanBindBelow,
  compareBoardRows,
  meetsJoin,
  meetsStay,
  votesToBoard,
  unitsToDecimal,
  voiceUnits,
  UNITS,
  toUnits,
} from "./rules";
import type { Settings } from "./settings";
import { one, rows, run, toNum, uuidArray, type Executor } from "./sql";

export type Ctx = { tx: Executor; now: Date; settings: Settings };

export type PollLock = {
  id: string;
  status: string;
  voterCount: number;
  weightedUnits: number;
  powerFrozenUntil: Date | null;
};

export async function lockPoll(ctx: Ctx, pollId: string): Promise<PollLock | undefined> {
  const row = await one<{
    id: string;
    status: string;
    voter_count: number;
    weighted_total: string;
    power_frozen_until: Date | string | null;
  }>(
    ctx.tx,
    sql`select id, status, voter_count, weighted_total, power_frozen_until
        from public.polls where id = ${pollId} for update`,
  );
  if (!row) return undefined;
  return {
    id: row.id,
    status: row.status,
    voterCount: toNum(row.voter_count),
    weightedUnits: toUnits(toNum(row.weighted_total)),
    powerFrozenUntil: row.power_frozen_until ? new Date(row.power_frozen_until) : null,
  };
}

export const isFrozen = (poll: PollLock, now: Date) =>
  poll.powerFrozenUntil !== null && poll.powerFrozenUntil.getTime() > now.getTime();

/**
 * SQL for "how many seconds on argument `a` count toward voice right now". Visible counts include
 * every second; this one applies the eligibility rules from app_settings.seconds_eligibility.
 */
export function eligibleSecondsSql(ctx: Ctx, argumentAlias: string): SQL {
  const rule = ctx.settings.secondsEligibility;
  const a = sql.raw(argumentAlias);
  const cutoff = new Date(ctx.now.getTime() - rule.minAccountAgeDays * 86_400_000).toISOString();
  return sql`(
    select count(*)::int from public.argument_upvotes up
    join public.users su on su.id = up.user_id
    where up.argument_id = ${a}.id
      and up.user_id <> ${a}.user_id
      and not su.is_banned
      and su.created_at <= ${cutoff}::timestamptz
      ${rule.requireVerifiedEmail ? sql`and su.email_verified_at is not null` : sql``}
      ${
        rule.mustHaveVotedInPoll
          ? sql`and exists (select 1 from public.votes sv where sv.poll_id = ${a}.poll_id and sv.user_id = up.user_id)`
          : sql``
      }
  )`;
}

export type Contribution = { answerId: string; u: number };

/** Each voter's current answer and the eligible seconds on their case for that answer. */
export async function readContributions(
  ctx: Ctx,
  pollId: string,
  userIds: readonly string[] | "all",
): Promise<Map<string, Contribution>> {
  const filter = userIds === "all" ? sql`` : sql`and v.user_id = any(${uuidArray(userIds)})`;
  if (userIds !== "all" && userIds.length === 0) return new Map();
  const found = await rows<{ user_id: string; answer_id: string; u: number | null }>(
    ctx.tx,
    sql`select v.user_id, v.answer_id, c.u
        from public.votes v
        left join lateral (
          select ${eligibleSecondsSql(ctx, "a")} as u
          from public.arguments a
          where a.poll_id = v.poll_id and a.user_id = v.user_id and a.answer_id = v.answer_id
            and a.kind = 'case' and a.deleted_at is null and a.removed_at is null
          limit 1
        ) c on true
        where v.poll_id = ${pollId} ${filter}`,
  );
  return new Map(found.map((r) => [r.user_id, { answerId: r.answer_id, u: toNum(r.u) }]));
}

/**
 * Voters whose voice could change when N changes: only possible while the 10% cap can bind
 * (small polls), and only for voters with a case. Cheap, because such polls are small.
 */
export async function capSensitiveVoters(ctx: Ctx, pollId: string, voters: number): Promise<string[]> {
  if (voters >= capCanBindBelow(ctx.settings.voice)) return [];
  const found = await rows<{ user_id: string }>(
    ctx.tx,
    sql`select distinct v.user_id from public.votes v
        join public.arguments a on a.poll_id = v.poll_id and a.user_id = v.user_id and a.answer_id = v.answer_id
        where v.poll_id = ${pollId} and a.kind = 'case' and a.deleted_at is null and a.removed_at is null
          and a.seconds_count > 0`,
  );
  return found.map((r) => r.user_id);
}

/** Recount seconds_count and eligible_seconds for some arguments. */
export async function refreshArgumentCounters(ctx: Ctx, argumentIds: readonly string[]): Promise<void> {
  if (argumentIds.length === 0) return;
  await run(
    ctx.tx,
    sql`update public.arguments a set
          seconds_count = (select count(*)::int from public.argument_upvotes up where up.argument_id = a.id),
          eligible_seconds = ${eligibleSecondsSql(ctx, "a")}
        where a.id = any(${uuidArray(argumentIds)})`,
  );
}

/**
 * Move poll_tallies and the poll's counters by the difference between two contribution maps.
 * `before` and `after` must cover the same voters. N is the poll's voter count after the write.
 */
export async function applyContributionDiff(
  ctx: Ctx,
  poll: PollLock,
  before: Map<string, Contribution>,
  after: Map<string, Contribution>,
  votersBefore: number,
  votersAfter: number,
): Promise<{ weightedUnits: number; voters: number; touched: Set<string> }> {
  const people = new Map<string, number>();
  const weighted = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string, d: number) => m.set(k, (m.get(k) ?? 0) + d);
  const users = new Set([...before.keys(), ...after.keys()]);
  let totalDelta = 0;
  for (const user of users) {
    const b = before.get(user);
    const a = after.get(user);
    if (b) {
      const v = voiceUnits(b.u, votersBefore, ctx.settings.voice);
      bump(people, b.answerId, -1);
      bump(weighted, b.answerId, -v);
      totalDelta -= v;
    }
    if (a) {
      const v = voiceUnits(a.u, votersAfter, ctx.settings.voice);
      bump(people, a.answerId, 1);
      bump(weighted, a.answerId, v);
      totalDelta += v;
    }
  }
  const touched = new Set<string>();
  for (const answerId of new Set([...people.keys(), ...weighted.keys()])) {
    const dp = people.get(answerId) ?? 0;
    const dw = weighted.get(answerId) ?? 0;
    if (dp === 0 && dw === 0) continue;
    touched.add(answerId);
    await run(
      ctx.tx,
      sql`insert into public.poll_tallies (poll_id, answer_id, people, weighted, updated_at)
          values (${poll.id}, ${answerId}, ${dp}, ${unitsToDecimal(dw)}::numeric, ${ctx.now.toISOString()})
          on conflict (poll_id, answer_id) do update set
            people = poll_tallies.people + excluded.people,
            weighted = poll_tallies.weighted + excluded.weighted,
            updated_at = excluded.updated_at`,
    );
  }
  const weightedUnits = poll.weightedUnits + totalDelta;
  await run(
    ctx.tx,
    sql`update public.polls set voter_count = ${votersAfter},
          weighted_total = ${unitsToDecimal(weightedUnits)}::numeric
        where id = ${poll.id}`,
  );
  poll.voterCount = votersAfter;
  poll.weightedUnits = weightedUnits;
  return { weightedUnits, voters: votersAfter, touched };
}

type BoardRowState = {
  answer_id: string;
  people: number;
  weighted: string;
  status: string;
  listed_at: Date | string | null;
  below_exit_since: Date | string | null;
  rank: number | null;
  listed: boolean;
};

/** Seats that changed hands during a refresh, for notifications and events. */
export type RefreshResult = { joined: string[]; nearThreshold: string[] };

/**
 * Shares, seats and ranks for a whole poll, from the people/weighted already in poll_tallies.
 * Used after every live write and by the recompute, so both produce the same board.
 * `exits` = also demote listed answers that have been under the exit line for exitDays (nightly).
 */
export async function refreshBoard(
  ctx: Ctx,
  poll: PollLock,
  options: { exits?: boolean } = {},
): Promise<RefreshResult & { exited: string[] }> {
  const N = poll.voterCount;
  const total = poll.weightedUnits;
  const rule = ctx.settings.board;
  const nowIso = ctx.now.toISOString();

  await run(
    ctx.tx,
    sql`update public.poll_tallies t set
          share = case when ${unitsToDecimal(total)}::numeric > 0
                    then round(t.weighted / ${unitsToDecimal(total)}::numeric, 6) else 0 end,
          headcount_share = case when ${N}::int > 0 then round(t.people::numeric / ${N}::int, 6) else 0 end
        where t.poll_id = ${poll.id}
          and (t.share is distinct from case when ${unitsToDecimal(total)}::numeric > 0
                    then round(t.weighted / ${unitsToDecimal(total)}::numeric, 6) else 0 end
            or t.headcount_share is distinct from
               case when ${N}::int > 0 then round(t.people::numeric / ${N}::int, 6) else 0 end)`,
  );

  const minPeople = Math.min(rule.joinPeople, rule.smallPollJoinPeople);
  const candidates = await rows<BoardRowState>(
    ctx.tx,
    sql`select t.answer_id, t.people, t.weighted, a.status, a.listed_at, a.below_exit_since, t.rank, t.listed
        from public.poll_tallies t join public.answers a on a.id = t.answer_id
        where t.poll_id = ${poll.id}
          and (a.status = 'listed' or t.listed or t.rank is not null
               or (a.status = 'pending' and t.people >= ${Math.max(1, minPeople - 2)}))`,
  );

  const facts = (r: BoardRowState) => ({
    people: toNum(r.people),
    weightedUnits: toUnits(toNum(r.weighted)),
    totalUnits: total,
    voters: N,
  });

  const joined: string[] = [];
  const exited: string[] = [];
  const nearThreshold: string[] = [];
  const listed: (BoardRowState & { listedAtDate: Date | null })[] = [];

  for (const r of candidates) {
    const f = facts(r);
    if (r.status === "pending") {
      if (meetsJoin(f, rule)) {
        joined.push(r.answer_id);
        await run(
          ctx.tx,
          sql`update public.answers set status = 'listed', listed_at = ${nowIso}, below_exit_since = null
              where id = ${r.answer_id}`,
        );
        listed.push({ ...r, status: "listed", listed_at: ctx.now, below_exit_since: null, listedAtDate: ctx.now });
      } else if (votesToBoard(f, rule) <= 2) {
        nearThreshold.push(r.answer_id);
      }
      continue;
    }
    if (r.status !== "listed") continue;
    const stays = meetsStay(f, rule);
    let belowSince = r.below_exit_since ? new Date(r.below_exit_since) : null;
    if (stays && belowSince) {
      belowSince = null;
      await run(ctx.tx, sql`update public.answers set below_exit_since = null where id = ${r.answer_id}`);
    } else if (!stays && !belowSince) {
      belowSince = ctx.now;
      await run(ctx.tx, sql`update public.answers set below_exit_since = ${nowIso} where id = ${r.answer_id}`);
    }
    if (
      options.exits &&
      belowSince &&
      ctx.now.getTime() - belowSince.getTime() >= rule.exitDays * 86_400_000
    ) {
      exited.push(r.answer_id);
      await run(
        ctx.tx,
        sql`update public.answers set status = 'pending', listed_at = null, below_exit_since = null
            where id = ${r.answer_id}`,
      );
      continue;
    }
    listed.push({ ...r, listedAtDate: r.listed_at ? new Date(r.listed_at) : null });
  }

  const ranked = listed
    .map((r) => ({ ...r, answerId: r.answer_id, people: toNum(r.people), weightedUnits: toUnits(toNum(r.weighted)), listedAt: r.listedAtDate }))
    .sort(compareBoardRows);
  const rankOf = new Map(ranked.map((r, i) => [r.answerId, i + 1]));

  for (const r of candidates) {
    const rank = rankOf.get(r.answer_id) ?? null;
    const isListed = rank !== null;
    const oldRank = r.rank === null ? null : toNum(r.rank);
    if (oldRank !== rank || r.listed !== isListed) {
      await run(
        ctx.tx,
        sql`update public.poll_tallies set rank = ${rank}, listed = ${isListed}
            where poll_id = ${poll.id} and answer_id = ${r.answer_id}`,
      );
    }
  }

  // Notify the backers of an answer that just won a seat.
  for (const answerId of joined) {
    await run(
      ctx.tx,
      sql`insert into public.notifications (user_id, kind, payload)
          select v.user_id, 'answer_won_seat',
                 jsonb_build_object('pollId', p.id, 'answerId', a.id, 'answer', a.display_name,
                                    'question', p.question, 'path', '/' || c.slug || '/' || p.slug)
          from public.votes v
          join public.answers a on a.id = v.answer_id
          join public.polls p on p.id = v.poll_id
          join public.categories c on c.id = p.category_id
          where v.poll_id = ${poll.id} and v.answer_id = ${answerId}`,
    );
  }

  return { joined, exited, nearThreshold };
}

export function fromWeightedText(value: unknown): number {
  return toUnits(toNum(value)) / UNITS;
}
