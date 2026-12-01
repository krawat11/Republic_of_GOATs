/**
 * The safety net: rebuild one poll's tallies from the raw tables (votes, arguments,
 * argument_upvotes, replies) and fix anything the live path got wrong. The nightly job runs this
 * for every live poll; merges run it inside their own transaction.
 */
import { sql } from "drizzle-orm";
import { toUnits, unitsToDecimal, voiceUnits } from "./rules";
import { eligibleSecondsSql, isFrozen, lockPoll, readContributions, refreshBoard, type Ctx } from "./tally";
import { rows, run, toNum } from "./sql";

type BoardState = Map<string, string>;

async function boardState(ctx: Ctx, pollId: string): Promise<BoardState> {
  const found = await rows<{ answer_id: string; people: number; weighted: string; share: string; headcount_share: string; rank: number | null; listed: boolean }>(
    ctx.tx,
    sql`select answer_id, people, weighted, share, headcount_share, rank, listed
        from public.poll_tallies where poll_id = ${pollId}`,
  );
  return new Map(
    found.map((r) => [
      r.answer_id,
      [toNum(r.people), toNum(r.weighted).toFixed(4), toNum(r.share).toFixed(6), toNum(r.headcount_share).toFixed(6), r.rank ?? "-", r.listed].join("|"),
    ]),
  );
}

export type PollRecompute = { drift: number; exited: string[]; skipped?: "frozen" | "missing" };

export async function recomputePoll(
  ctx: Ctx,
  pollId: string,
  options: { exits?: boolean; force?: boolean; log?: boolean } = {},
): Promise<PollRecompute> {
  const poll = await lockPoll(ctx, pollId);
  if (!poll) return { drift: 0, exited: [], skipped: "missing" };
  // While a brigade freeze is on, voice changes are paused on purpose: leave the numbers alone.
  if (!options.force && isFrozen(poll, ctx.now)) return { drift: 0, exited: [], skipped: "frozen" };
  let drift = 0;

  // 1. Argument counters.
  const args = await rows<{
    id: string;
    seconds_count: number;
    eligible_seconds: number;
    reply_count: number;
    want_seconds: number;
    want_eligible: number;
    want_replies: number;
  }>(
    ctx.tx,
    sql`select a.id, a.seconds_count, a.eligible_seconds, a.reply_count,
          (select count(*)::int from public.argument_upvotes up where up.argument_id = a.id) as want_seconds,
          ${eligibleSecondsSql(ctx, "a")} as want_eligible,
          (select count(*)::int from public.replies r
            where r.argument_id = a.id and r.deleted_at is null and r.removed_at is null) as want_replies
        from public.arguments a where a.poll_id = ${pollId}`,
  );
  for (const a of args) {
    if (a.seconds_count !== a.want_seconds || a.eligible_seconds !== a.want_eligible || a.reply_count !== a.want_replies) {
      drift++;
      await run(
        ctx.tx,
        sql`update public.arguments set seconds_count = ${a.want_seconds}, eligible_seconds = ${a.want_eligible},
              reply_count = ${a.want_replies} where id = ${a.id}`,
      );
    }
  }

  // 2. People and weight per answer, from raw votes.
  const contributions = await readContributions(ctx, pollId, "all");
  const N = contributions.size;
  const people = new Map<string, number>();
  const weighted = new Map<string, number>();
  let total = 0;
  for (const c of contributions.values()) {
    const v = voiceUnits(c.u, N, ctx.settings.voice);
    people.set(c.answerId, (people.get(c.answerId) ?? 0) + 1);
    weighted.set(c.answerId, (weighted.get(c.answerId) ?? 0) + v);
    total += v;
  }

  const before = await boardState(ctx, pollId);

  const active = await rows<{ id: string; people: number | null; weighted: string | null; has_row: boolean }>(
    ctx.tx,
    sql`select a.id, t.people, t.weighted, t.answer_id is not null as has_row
        from public.answers a
        left join public.poll_tallies t on t.poll_id = a.poll_id and t.answer_id = a.id
        where a.poll_id = ${pollId} and a.status in ('pending', 'listed')`,
  );
  const activeIds = new Set(active.map((a) => a.id));
  for (const a of active) {
    const wantPeople = people.get(a.id) ?? 0;
    const wantWeighted = weighted.get(a.id) ?? 0;
    if (!a.has_row) {
      await run(
        ctx.tx,
        sql`insert into public.poll_tallies (poll_id, answer_id, people, weighted, updated_at)
            values (${pollId}, ${a.id}, ${wantPeople}, ${unitsToDecimal(wantWeighted)}::numeric, ${ctx.now.toISOString()})`,
      );
    } else if (toNum(a.people) !== wantPeople || toUnits(toNum(a.weighted)) !== wantWeighted) {
      await run(
        ctx.tx,
        sql`update public.poll_tallies set people = ${wantPeople}, weighted = ${unitsToDecimal(wantWeighted)}::numeric,
              updated_at = ${ctx.now.toISOString()}
            where poll_id = ${pollId} and answer_id = ${a.id}`,
      );
    }
  }
  // Rows for merged or removed answers do not belong on the board.
  await run(
    ctx.tx,
    sql`delete from public.poll_tallies t using public.answers a
        where t.poll_id = ${pollId} and a.id = t.answer_id and a.status not in ('pending', 'listed')`,
  );
  for (const [answerId, n] of people) {
    if (!activeIds.has(answerId) && n > 0) {
      // Votes sitting on a merged/removed answer: the merge path should have moved them.
      console.warn(`[engine] recompute: ${n} votes on inactive answer ${answerId} in poll ${pollId}`);
    }
  }

  // 3. Poll counters.
  const counters = await rows<{ voter_count: number; weighted_total: string; argument_count: number; want_args: number }>(
    ctx.tx,
    sql`select voter_count, weighted_total, argument_count,
          (select count(*)::int from public.arguments a
            where a.poll_id = p.id and a.deleted_at is null and a.removed_at is null) as want_args
        from public.polls p where p.id = ${pollId}`,
  );
  const c = counters[0];
  if (toNum(c.voter_count) !== N || toUnits(toNum(c.weighted_total)) !== total || c.argument_count !== c.want_args) {
    drift++;
    await run(
      ctx.tx,
      sql`update public.polls set voter_count = ${N}, weighted_total = ${unitsToDecimal(total)}::numeric,
            argument_count = ${c.want_args} where id = ${pollId}`,
    );
  }
  poll.voterCount = N;
  poll.weightedUnits = total;

  // 4. Shares, seats, ranks; nightly also lets long-quiet answers leave the board.
  const { exited } = await refreshBoard(ctx, poll, { exits: options.exits });
  const after = await boardState(ctx, pollId);
  const exitedSet = new Set(exited);
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    if (exitedSet.has(key)) continue;
    if (before.get(key) !== after.get(key)) drift++;
  }

  if (drift > 0 && options.log !== false) {
    await run(
      ctx.tx,
      sql`insert into public.mod_actions (actor_kind, action, target_type, target_id, poll_id, reason, meta)
          values ('system', 'recompute_drift', 'poll', ${pollId}, ${pollId}, 'Nightly recompute fixed drift',
                  ${JSON.stringify({ drift, exited })}::jsonb)`,
    );
  }
  return { drift, exited };
}
