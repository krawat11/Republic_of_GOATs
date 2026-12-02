/**
 * EngineJobs: the work the Clerk's crons call (src/inngest). Not called by pages.
 */
import { sql } from "drizzle-orm";
import type { SimpleResult } from "@/contracts/engine";
import { recomputePoll } from "./recompute";
import { isUuid, one, rows, run, uuidArray } from "./sql";
import { lockPoll } from "./tally";
import { inTx, type Env } from "./writes";

export async function recomputeTallies(
  env: Env,
  options: { pollId?: string } = {},
): Promise<{ pollsChecked: number; driftFixed: number }> {
  const polls = options.pollId
    ? isUuid(options.pollId)
      ? [{ id: options.pollId }]
      : []
    : await rows<{ id: string }>(env.deps.db, sql`select id from public.polls where status = 'live' order by id`);
  let pollsChecked = 0;
  let driftFixed = 0;
  for (const poll of polls) {
    const result = await inTx(env, (ctx) => recomputePoll(ctx, poll.id, { exits: true }));
    if (result.skipped) continue;
    pollsChecked++;
    driftFixed += result.drift;
    if (result.drift > 0) console.warn(`[engine] recompute fixed ${result.drift} drifted rows in poll ${poll.id}`);
  }
  return { pollsChecked, driftFixed };
}

export async function writeSnapshots(env: Env, date: string): Promise<{ polls: number }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`not a date: ${date}`);
  const written = await rows<{ poll_id: string }>(
    env.deps.db,
    sql`insert into public.poll_snapshots (poll_id, snapshot_date, answer_id, people, weighted, share, rank)
        select t.poll_id, ${date}::date, t.answer_id, t.people, t.weighted, t.share, t.rank
        from public.poll_tallies t join public.polls p on p.id = t.poll_id
        where p.status = 'live' and t.people > 0
        on conflict (poll_id, snapshot_date, answer_id) do update set
          people = excluded.people, weighted = excluded.weighted, share = excluded.share, rank = excluded.rank
        returning poll_id`,
  );
  return { polls: new Set(written.map((w) => w.poll_id)).size };
}

type MergeActor = { kind: "human"; userId: string } | { kind: "clerk"; aiRunId: string };

export async function mergeAnswers(
  env: Env,
  input: { fromAnswerId: string; intoAnswerId: string; actor: MergeActor; reason: string },
): Promise<SimpleResult> {
  if (!isUuid(input.fromAnswerId) || !isUuid(input.intoAnswerId)) return { kind: "not_found" };
  return inTx(env, async (ctx) => {
    const from = await one<{ id: string; poll_id: string; status: string; entity_id: string | null }>(
      ctx.tx,
      sql`select id, poll_id, status, entity_id from public.answers where id = ${input.fromAnswerId}`,
    );
    if (!from || (from.status !== "pending" && from.status !== "listed")) return { kind: "not_found" } as const;
    // Merging into an answer that was itself merged lands on the survivor.
    let intoId = input.intoAnswerId;
    let into: { id: string; poll_id: string; status: string; merged_into_id: string | null; entity_id: string | null } | undefined;
    for (let hop = 0; hop < 10; hop++) {
      into = await one(
        ctx.tx,
        sql`select id, poll_id, status, merged_into_id, entity_id from public.answers where id = ${intoId}`,
      );
      if (into?.status === "merged" && into.merged_into_id) intoId = into.merged_into_id;
      else break;
    }
    if (!into || into.poll_id !== from.poll_id || into.id === from.id) return { kind: "not_found" } as const;
    if (into.status !== "pending" && into.status !== "listed") return { kind: "not_found" } as const;

    const poll = await lockPoll(ctx, from.poll_id);
    if (!poll) return { kind: "not_found" } as const;
    const now = env.now.toISOString();

    const moved = await rows<{ id: string; user_id: string }>(
      ctx.tx,
      sql`update public.votes set answer_id = ${into.id} where poll_id = ${poll.id} and answer_id = ${from.id}
          returning id, user_id`,
    );
    for (const v of moved) {
      await run(
        ctx.tx,
        sql`insert into public.vote_history (vote_id, poll_id, user_id, from_answer_id, to_answer_id, reason, changed_at)
            values (${v.id}, ${poll.id}, ${v.user_id}, ${from.id}, ${into.id}, 'merge', ${now})`,
      );
    }
    // Cases follow their answer, except where the author already has a live case for the survivor:
    // that one stays where it was (visible, but it no longer adds voice).
    const movedArgs = await rows<{ id: string }>(
      ctx.tx,
      sql`update public.arguments a set answer_id = ${into.id}
          where a.poll_id = ${poll.id} and a.answer_id = ${from.id}
            and not (a.kind = 'case' and a.deleted_at is null and a.removed_at is null and exists (
              select 1 from public.arguments b where b.poll_id = a.poll_id and b.user_id = a.user_id
                and b.answer_id = ${into.id} and b.kind = 'case' and b.deleted_at is null and b.removed_at is null))
          returning a.id`,
    );
    await run(
      ctx.tx,
      sql`update public.answers set status = 'merged', merged_into_id = ${into.id}, listed_at = null, below_exit_since = null
          where id = ${from.id}`,
    );
    if (from.entity_id && !into.entity_id) {
      await run(ctx.tx, sql`update public.answers set entity_id = ${from.entity_id} where id = ${into.id}`);
    }
    await run(ctx.tx, sql`delete from public.poll_tallies where poll_id = ${poll.id} and answer_id = ${from.id}`);
    await run(
      ctx.tx,
      sql`insert into public.mod_actions (actor_id, actor_kind, action, target_type, target_id, poll_id, reason, meta)
          values (${input.actor.kind === "human" ? input.actor.userId : null}, ${input.actor.kind},
                  'merge_answers', 'answer', ${from.id}, ${poll.id}, ${input.reason},
                  ${JSON.stringify({
                    intoAnswerId: into.id,
                    voteIds: moved.map((v) => v.id),
                    argumentIds: movedArgs.map((a) => a.id),
                    aiRunId: input.actor.kind === "clerk" ? input.actor.aiRunId : null,
                  })}::jsonb)`,
    );
    await recomputePoll(ctx, poll.id, { force: true, log: false });
    return { kind: "ok" } as const;
  });
}

export async function unmergeAnswer(
  env: Env,
  input: { answerId: string; actorUserId: string; reason: string },
): Promise<SimpleResult> {
  if (!isUuid(input.answerId)) return { kind: "not_found" };
  return inTx(env, async (ctx) => {
    const answer = await one<{ id: string; poll_id: string; status: string; normalised: string }>(
      ctx.tx,
      sql`select id, poll_id, status, normalised from public.answers where id = ${input.answerId}`,
    );
    if (!answer || answer.status !== "merged") return { kind: "not_found" } as const;
    const clash = await one<{ id: string }>(
      ctx.tx,
      sql`select id from public.answers where poll_id = ${answer.poll_id} and normalised = ${answer.normalised}
            and status in ('pending', 'listed')`,
    );
    if (clash) return { kind: "not_found" } as const;
    const merge = await one<{ meta: { voteIds?: string[]; argumentIds?: string[] } }>(
      ctx.tx,
      sql`select meta from public.mod_actions where action = 'merge_answers' and target_id = ${answer.id}
          order by created_at desc limit 1`,
    );
    const poll = await lockPoll(ctx, answer.poll_id);
    if (!poll) return { kind: "not_found" } as const;
    const now = env.now.toISOString();

    await run(
      ctx.tx,
      sql`update public.answers set status = 'pending', merged_into_id = null where id = ${answer.id}`,
    );
    const voteIds = (merge?.meta.voteIds ?? []).filter(isUuid);
    if (voteIds.length > 0) {
      // Only votes still where the merge put them: anyone who switched since keeps their choice.
      const back = await rows<{ id: string; user_id: string; answer_id: string }>(
        ctx.tx,
        sql`select v.id, v.user_id, v.answer_id from public.votes v
            where v.id = any(${uuidArray(voteIds)})
              and (select h.reason from public.vote_history h where h.vote_id = v.id
                   order by h.changed_at desc, h.id desc limit 1) = 'merge'`,
      );
      for (const v of back) {
        await run(ctx.tx, sql`update public.votes set answer_id = ${answer.id} where id = ${v.id}`);
        await run(
          ctx.tx,
          sql`insert into public.vote_history (vote_id, poll_id, user_id, from_answer_id, to_answer_id, reason, changed_at)
              values (${v.id}, ${poll.id}, ${v.user_id}, ${v.answer_id}, ${answer.id}, 'unmerge', ${now})`,
        );
      }
    }
    const argumentIds = (merge?.meta.argumentIds ?? []).filter(isUuid);
    if (argumentIds.length > 0) {
      await run(
        ctx.tx,
        sql`update public.arguments a set answer_id = ${answer.id}
            where a.id = any(${uuidArray(argumentIds)})
              and not (a.kind = 'case' and a.deleted_at is null and a.removed_at is null and exists (
                select 1 from public.arguments b where b.poll_id = a.poll_id and b.user_id = a.user_id
                  and b.answer_id = ${answer.id} and b.kind = 'case' and b.deleted_at is null and b.removed_at is null))`,
      );
    }
    await run(
      ctx.tx,
      sql`insert into public.mod_actions (actor_id, actor_kind, action, target_type, target_id, poll_id, reason)
          values (${input.actorUserId}, 'human', 'unmerge_answer', 'answer', ${answer.id}, ${poll.id}, ${input.reason})`,
    );
    await recomputePoll(ctx, poll.id, { force: true, log: false });
    return { kind: "ok" } as const;
  });
}
