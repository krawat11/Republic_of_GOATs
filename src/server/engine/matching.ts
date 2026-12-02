/**
 * Turning what a voter typed into an answer, in the order the plan sets out:
 *   answerId / entityId picked from a prompt -> exact normalised match in this poll ->
 *   alias or library match ("CR7"; ambiguous ones like "Ronaldo" ask "Which Ronaldo?") ->
 *   near match ("Did you mean Cristiano Ronaldo?") -> a new answer below the line.
 */
import { sql } from "drizzle-orm";
import type { AnswerOption } from "@/contracts/domain";
import { normalise } from "@/lib/normalise";
import { tidyAnswer } from "./rules";
import { isUuid, one, rows } from "./sql";
import type { Ctx } from "./tally";

/** Similarity at or above this offers "Did you mean". */
export const NEAR_MATCH = 0.45;
/** word_similarity for "messi" inside "lionel messi". */
export const NEAR_WORD_MATCH = 0.8;

export type Resolution =
  | { kind: "answer"; answerId: string; name: string; created: boolean }
  | { kind: "did_you_mean"; options: AnswerOption[] }
  | { kind: "which_one"; options: AnswerOption[] }
  | { kind: "empty" }
  | { kind: "new"; name: string; normalised: string };

type PollRef = { id: string; categoryId: string };

/** Follow merged_into_id to the surviving answer. */
export async function liveAnswer(ctx: Ctx, pollId: string, answerId: string) {
  let id = answerId;
  for (let hop = 0; hop < 10; hop++) {
    const a = await one<{ id: string; display_name: string; status: string; merged_into_id: string | null }>(
      ctx.tx,
      sql`select id, display_name, status, merged_into_id from public.answers where id = ${id} and poll_id = ${pollId}`,
    );
    if (!a) return undefined;
    if (a.status === "merged" && a.merged_into_id) {
      id = a.merged_into_id;
      continue;
    }
    return a.status === "pending" || a.status === "listed" ? { id: a.id, name: a.display_name } : undefined;
  }
  return undefined;
}

async function answerForEntity(ctx: Ctx, poll: PollRef, entityId: string): Promise<Resolution | undefined> {
  const entity = await one<{ id: string; canonical_name: string; normalised: string }>(
    ctx.tx,
    sql`select id, canonical_name, normalised from public.entities where id = ${entityId}`,
  );
  if (!entity) return undefined;
  const existing = await one<{ id: string; display_name: string; entity_id: string | null }>(
    ctx.tx,
    sql`select id, display_name, entity_id from public.answers
        where poll_id = ${poll.id} and status in ('pending', 'listed')
          and (entity_id = ${entity.id} or normalised = ${entity.normalised})
        order by (entity_id = ${entity.id}) desc nulls last limit 1`,
  );
  if (existing) {
    if (!existing.entity_id) {
      await ctx.tx.execute(sql`update public.answers set entity_id = ${entity.id} where id = ${existing.id}`);
    }
    return { kind: "answer", answerId: existing.id, name: existing.display_name, created: false };
  }
  const created = await one<{ id: string }>(
    ctx.tx,
    sql`insert into public.answers (poll_id, entity_id, display_name, normalised)
        values (${poll.id}, ${entity.id}, ${entity.canonical_name.slice(0, 80)}, ${entity.normalised})
        on conflict do nothing returning id`,
  );
  if (created) return { kind: "answer", answerId: created.id, name: entity.canonical_name, created: true };
  // Lost a race with another voter creating the same answer.
  return answerForEntity(ctx, poll, entityId);
}

async function entityOptions(ctx: Ctx, poll: PollRef, entityIds: string[]): Promise<AnswerOption[]> {
  const options: AnswerOption[] = [];
  for (const entityId of entityIds) {
    const row = await one<{ canonical_name: string; hint: string | null; answer_id: string | null; answer_name: string | null }>(
      ctx.tx,
      sql`select e.canonical_name, e.hint, a.id as answer_id, a.display_name as answer_name
          from public.entities e
          left join public.answers a on a.poll_id = ${poll.id} and a.entity_id = e.id and a.status in ('pending', 'listed')
          where e.id = ${entityId} limit 1`,
    );
    if (!row) continue;
    options.push({
      answerId: row.answer_id,
      entityId,
      name: row.answer_name ?? row.canonical_name,
      hint: row.hint,
      source: row.answer_id ? "poll" : "library",
    });
  }
  return options;
}

export async function resolveAnswer(
  ctx: Ctx,
  poll: PollRef,
  input: { text: string; answerId?: string; entityId?: string; confirmNew?: boolean },
): Promise<Resolution> {
  if (input.answerId && isUuid(input.answerId)) {
    const a = await liveAnswer(ctx, poll.id, input.answerId);
    if (a) return { kind: "answer", answerId: a.id, name: a.name, created: false };
  }
  if (input.entityId && isUuid(input.entityId)) {
    const r = await answerForEntity(ctx, poll, input.entityId);
    if (r) return r;
  }

  const n = normalise(input.text ?? "");
  if (!n) return { kind: "empty" };

  // Exact match in this poll.
  const exact = await one<{ id: string; display_name: string }>(
    ctx.tx,
    sql`select id, display_name from public.answers
        where poll_id = ${poll.id} and normalised = ${n} and status in ('pending', 'listed') limit 1`,
  );
  if (exact) return { kind: "answer", answerId: exact.id, name: exact.display_name, created: false };

  // Alias or canonical name in the answer library, scoped to this poll's category.
  const library = await rows<{ entity_id: string; ambiguous: boolean }>(
    ctx.tx,
    sql`select ea.entity_id, bool_or(ea.is_ambiguous) as ambiguous
        from public.entity_aliases ea
        where ea.alias_normalised = ${n} and (ea.category_id = ${poll.categoryId} or ea.category_id is null)
        group by ea.entity_id
        union
        select e.id, false from public.entities e
        where e.normalised = ${n} and (e.category_id = ${poll.categoryId} or e.category_id is null)`,
  );
  const entityIds = [...new Set(library.map((l) => l.entity_id))];
  if (entityIds.length > 1 || library.some((l) => l.ambiguous)) {
    const options = await entityOptions(ctx, poll, entityIds);
    if (options.length > 0) return { kind: "which_one", options };
  }
  if (entityIds.length === 1) {
    const r = await answerForEntity(ctx, poll, entityIds[0]);
    if (r) return r;
  }

  // Near match: "Christiano Ronaldo" -> "Did you mean Cristiano Ronaldo?"
  if (!input.confirmNew) {
    const near = await rows<{ answer_id: string | null; entity_id: string | null; name: string; hint: string | null; source: "poll" | "library" }>(
      ctx.tx,
      sql`(select a.id as answer_id, a.entity_id, a.display_name as name,
                (select e.hint from public.entities e where e.id = a.entity_id) as hint, 'poll' as source,
                greatest(extensions.similarity(a.normalised, ${n}), extensions.word_similarity(${n}, a.normalised)) as score
           from public.answers a
           where a.poll_id = ${poll.id} and a.status in ('pending', 'listed')
             and (extensions.similarity(a.normalised, ${n}) >= ${NEAR_MATCH}
                  or extensions.word_similarity(${n}, a.normalised) >= ${NEAR_WORD_MATCH})
           order by score desc limit 3)
          union all
          (select null, e.id, e.canonical_name, e.hint, 'library',
                max(greatest(extensions.similarity(ea.alias_normalised, ${n}), extensions.word_similarity(${n}, ea.alias_normalised))) as score
           from public.entity_aliases ea join public.entities e on e.id = ea.entity_id
           where (ea.category_id = ${poll.categoryId} or ea.category_id is null)
             and not ea.is_ambiguous
             and (extensions.similarity(ea.alias_normalised, ${n}) >= ${NEAR_MATCH}
                  or extensions.word_similarity(${n}, ea.alias_normalised) >= ${NEAR_WORD_MATCH})
           group by e.id, e.canonical_name, e.hint
           order by score desc limit 3)`,
    );
    const seen = new Set<string>();
    const options: AnswerOption[] = [];
    for (const r of near) {
      const key = r.entity_id ?? r.answer_id ?? r.name;
      if (seen.has(key)) continue;
      seen.add(key);
      options.push({ answerId: r.answer_id, entityId: r.entity_id, name: r.name, hint: r.hint, source: r.source });
    }
    if (options.length > 0) return { kind: "did_you_mean", options: options.slice(0, 3) };
  }

  return { kind: "new", name: tidyAnswer(input.text), normalised: n };
}

export async function createAnswer(
  ctx: Ctx,
  pollId: string,
  name: string,
  normalised: string,
  createdBy: string,
): Promise<{ id: string; name: string; created: boolean }> {
  const created = await one<{ id: string }>(
    ctx.tx,
    sql`insert into public.answers (poll_id, display_name, normalised, created_by)
        values (${pollId}, ${name}, ${normalised}, ${createdBy})
        on conflict do nothing returning id`,
  );
  if (created) return { id: created.id, name, created: true };
  const existing = await one<{ id: string; display_name: string }>(
    ctx.tx,
    sql`select id, display_name from public.answers
        where poll_id = ${pollId} and normalised = ${normalised} and status in ('pending', 'listed')`,
  );
  if (!existing) throw new Error("answer insert conflicted but no active answer found");
  return { id: existing.id, name: existing.display_name, created: false };
}
