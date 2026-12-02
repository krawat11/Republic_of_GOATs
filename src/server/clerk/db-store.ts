/**
 * The real ClerkStore: SQL against Supabase Postgres through the service-role connection.
 * Raw SQL (with Drizzle's tagged template, so every value is a bound parameter) keeps the
 * vector, trigram and date maths readable.
 */
import "server-only";
import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import type { Id, IsoDate } from "@/contracts/domain";
import type { ClerkStore, SlotSpec } from "./store";

const vectorLiteral = (v: number[]) => `[${v.map((n) => (Number.isFinite(n) ? n : 0)).join(",")}]`;

export function drizzleClerkStore(db: Db): ClerkStore {
  async function rows<T>(query: ReturnType<typeof sql>): Promise<T[]> {
    return (await db.execute(query)) as unknown as T[];
  }

  async function moderationText(query: ReturnType<typeof sql>) {
    const [row] = await rows<{ text: string; poll_id: Id; question: string }>(query);
    return row ? { text: row.text, pollId: row.poll_id, pollQuestion: row.question } : null;
  }

  return {
    async getSetting(key) {
      const [row] = await rows<{ value: unknown }>(sql`select value from public.app_settings where key = ${key}`);
      return row?.value ?? null;
    },

    async spendSince(since) {
      const [row] = await rows<{ total: string | null }>(
        sql`select coalesce(sum(cost_usd), 0)::text as total from public.ai_runs where created_at >= ${since.toISOString()}`,
      );
      return Number(row?.total ?? 0);
    },

    async insertAiRun(r) {
      const [row] = await rows<{ id: Id }>(sql`
        insert into public.ai_runs
          (task, model, subject_type, subject_id, input, output, verdict, status, input_tokens, output_tokens, cost_usd, latency_ms)
        values
          (${r.task}::public.ai_task, ${r.model}, ${r.subjectType ?? null}, ${r.subjectId ?? null},
           ${JSON.stringify(r.input ?? {})}::jsonb, ${r.output == null ? null : JSON.stringify(r.output)}::jsonb,
           ${r.verdict ?? null}, ${r.status}::public.ai_run_status, ${r.inputTokens}, ${r.outputTokens},
           ${r.costUsd}, ${r.latencyMs})
        returning id`);
      return row.id;
    },

    async listCategories() {
      const list = await rows<{ id: Id; slug: string; name: string; group_slug: string; subtopics: { id: Id; slug: string; name: string }[] | null }>(sql`
        select c.id, c.slug, c.name, g.slug as group_slug,
               coalesce(json_agg(json_build_object('id', s.id, 'slug', s.slug, 'name', s.name) order by s.sort_order)
                        filter (where s.id is not null), '[]') as subtopics
        from public.categories c
        join public.groups g on g.id = c.group_id
        left join public.subtopics s on s.category_id = c.id
        where c.is_active
        group by c.id, g.slug, g.sort_order
        order by g.sort_order, c.sort_order`);
      return list.map((c) => ({ id: c.id, slug: c.slug, name: c.name, groupSlug: c.group_slug, subtopics: c.subtopics ?? [] }));
    },

    async listTemplates() {
      const list = await rows<{ id: Id; key: string; pattern: string; slot_specs: SlotSpec[]; is_active: boolean }>(
        sql`select id, key, pattern, slot_specs, is_active from public.templates order by sort_order`,
      );
      return list.map((t) => ({ id: t.id, key: t.key, pattern: t.pattern, slotSpecs: t.slot_specs ?? [], isActive: t.is_active }));
    },

    async getPollForReview(pollId) {
      const [p] = await rows<{
        id: Id; question: string; template_key: string | null; slot_values: string[]; category_slug: string;
        subtopic_slug: string | null; status: "live" | "under_review" | "rejected" | "hidden"; has_embedding: boolean;
      }>(sql`
        select p.id, p.question, t.key as template_key, p.slot_values, c.slug as category_slug, s.slug as subtopic_slug,
               p.status, p.embedding is not null as has_embedding
        from public.polls p
        join public.categories c on c.id = p.category_id
        left join public.templates t on t.id = p.template_id
        left join public.subtopics s on s.id = p.subtopic_id
        where p.id = ${pollId}`);
      return p
        ? {
            id: p.id, question: p.question, templateKey: p.template_key, slotValues: p.slot_values, categorySlug: p.category_slug,
            subtopicSlug: p.subtopic_slug, status: p.status, hasEmbedding: p.has_embedding,
          }
        : null;
    },

    async findSimilarLivePolls(embedding, limit, excludePollId) {
      return rows(sql`
        select slug, question, voter_count as voters
        from public.polls
        where status = 'live' and embedding is not null and id is distinct from ${excludePollId ?? null}::uuid
        order by embedding operator(extensions.<=>) ${vectorLiteral(embedding)}::extensions.vector
        limit ${limit}`);
    },

    async findLivePollsByText(question, limit) {
      return rows(sql`
        select slug, question, voter_count as voters
        from public.polls
        where status = 'live' and extensions.similarity(question, ${question}) > 0.45
        order by extensions.similarity(question, ${question}) desc
        limit ${limit}`);
    },

    async setPollEmbedding(pollId, embedding) {
      await db.execute(sql`update public.polls set embedding = ${vectorLiteral(embedding)}::extensions.vector where id = ${pollId}`);
    },

    async applyPollReview(pollId, review) {
      const moved = await rows<{ id: Id }>(sql`
        with target as (
          select c.id as category_id, s.id as subtopic_id
          from public.categories c
          left join public.subtopics s on s.category_id = c.id and s.slug = ${review.subtopicSlug}
          where c.slug = ${review.categorySlug}
        )
        update public.polls p set
          status = ${review.status}::public.poll_status,
          review_reason = ${review.reason},
          question = ${review.question},
          category_id = coalesce((select category_id from target), p.category_id),
          subtopic_id = (select subtopic_id from target),
          published_at = case when ${review.status} = 'live' then now() else p.published_at end
        where p.id = ${pollId} and p.status = 'under_review'
        returning p.id`);
      if (moved.length && review.status !== "under_review") {
        await db.execute(sql`
          insert into public.mod_actions (actor_kind, action, target_type, target_id, poll_id, reason, meta)
          values ('clerk', ${review.status === "live" ? "approve_poll" : "reject_poll"}, 'poll', ${pollId}, ${pollId},
                  ${review.reason}, ${JSON.stringify({ aiRunId: review.aiRunId })}::jsonb)`);
      }
      return moved.length > 0;
    },

    getArgumentForModeration: (argumentId) =>
      moderationText(sql`
        select a.body as text, a.poll_id, p.question from public.arguments a join public.polls p on p.id = a.poll_id
        where a.id = ${argumentId} and a.removed_at is null and a.deleted_at is null`),

    getReplyForModeration: (replyId) =>
      moderationText(sql`
        select r.body as text, r.poll_id, p.question from public.replies r join public.polls p on p.id = r.poll_id
        where r.id = ${replyId} and r.removed_at is null and r.deleted_at is null`),

    getAnswerForModeration: (answerId) =>
      moderationText(sql`
        select a.display_name as text, a.poll_id, p.question from public.answers a join public.polls p on p.id = a.poll_id
        where a.id = ${answerId} and a.status in ('pending', 'listed')`),

    async openClerkReport(report) {
      const inserted = await rows<{ id: Id }>(sql`
        insert into public.reports (reporter_id, target_type, target_id, reason, source)
        select null, ${report.targetType}::public.report_target, ${report.targetId}, ${report.reason.slice(0, 500)}, 'clerk'
        where not exists (
          select 1 from public.reports
          where source = 'clerk' and status = 'open'
            and target_type = ${report.targetType}::public.report_target and target_id = ${report.targetId}
            and reason = ${report.reason.slice(0, 500)})
        returning id`);
      return inserted.length ? "opened" : "exists";
    },

    async getMergeContext(pollId) {
      const [poll] = await rows<{ category_id: Id | null; question: string }>(
        sql`select category_id, question from public.polls where id = ${pollId}`,
      );
      if (!poll) return null;
      const answers = await rows<{ id: Id; display_name: string; normalised: string; status: "pending" | "listed"; entity_id: Id | null; people: number }>(sql`
        select a.id, a.display_name, a.normalised, a.status, a.entity_id, coalesce(t.people, 0) as people
        from public.answers a
        left join public.poll_tallies t on t.poll_id = a.poll_id and t.answer_id = a.id
        where a.poll_id = ${pollId} and a.status in ('pending', 'listed')
        order by coalesce(t.people, 0) desc
        limit 300`);
      const normalisedList = answers.map((a) => a.normalised);
      const aliases = normalisedList.length
        ? await rows<{ entity_id: Id; alias_normalised: string; is_ambiguous: boolean }>(sql`
            select entity_id, alias_normalised, is_ambiguous
            from public.entity_aliases
            where (category_id = ${poll.category_id} or category_id is null)
              and alias_normalised = any(${normalisedList}::text[])`)
        : [];
      return {
        categoryId: poll.category_id,
        pollQuestion: poll.question,
        answers: answers.map((a) => ({
          id: a.id, displayName: a.display_name, normalised: a.normalised, status: a.status, entityId: a.entity_id, people: Number(a.people),
        })),
        aliases: aliases.map((a) => ({ entityId: a.entity_id, aliasNormalised: a.alias_normalised, isAmbiguous: a.is_ambiguous })),
      };
    },

    async pollsWithNewAnswersSince(since) {
      const list = await rows<{ poll_id: Id }>(sql`
        select distinct a.poll_id from public.answers a join public.polls p on p.id = a.poll_id
        where a.created_at >= ${since.toISOString()} and a.status in ('pending', 'listed') and p.status = 'live'`);
      return list.map((r) => r.poll_id);
    },

    async housePollStats(date) {
      const list = await rows<{
        poll_id: Id; question: string; category_slug: string; card_views: number; page_views: number; votes: number;
        arguments: number; shares: number; answers: number; top1: string | null; top2: string | null;
      }>(sql`
        select p.id as poll_id, p.question, c.slug as category_slug,
               coalesce(sum(d.card_views), 0)::int as card_views, coalesce(sum(d.page_views), 0)::int as page_views,
               coalesce(sum(d.votes), 0)::int as votes, coalesce(sum(d.arguments), 0)::int as arguments,
               coalesce(sum(d.shares), 0)::int as shares,
               (select count(*)::int from public.answers a where a.poll_id = p.id and a.status in ('pending', 'listed')) as answers,
               (select share::text from public.poll_tallies t where t.poll_id = p.id order by weighted desc offset 0 limit 1) as top1,
               (select share::text from public.poll_tallies t where t.poll_id = p.id order by weighted desc offset 1 limit 1) as top2
        from public.polls p
        join public.categories c on c.id = p.category_id
        left join public.poll_daily_stats d on d.poll_id = p.id and d.stat_date between ${date}::date and ${date}::date + 1
        where p.is_house and (p.published_at at time zone 'utc')::date = ${date}::date
        group by p.id, c.slug`);
      return list.map((r) => ({
        pollId: r.poll_id, question: r.question, categorySlug: r.category_slug, cardViews: r.card_views, pageViews: r.page_views,
        votes: r.votes, arguments: r.arguments, shares: r.shares, answers: r.answers,
        topTwo: r.top1 != null && r.top2 != null ? [Number(r.top1), Number(r.top2)] : null,
      }));
    },

    async upsertBallotScore(r) {
      await db.execute(sql`
        insert into public.ballot_scores (poll_id, score_date, debate_score, components)
        values (${r.pollId}, ${r.scoreDate}::date, ${r.debateScore}, ${JSON.stringify(r.components)}::jsonb)
        on conflict (poll_id, score_date) do update set debate_score = excluded.debate_score, components = excluded.components`);
    },

    async recentScores(days) {
      const list = await rows<{ question: string; category_slug: string; score_date: string; debate_score: string }>(sql`
        select p.question, c.slug as category_slug, b.score_date::text, b.debate_score::text
        from public.ballot_scores b
        join public.polls p on p.id = b.poll_id
        join public.categories c on c.id = p.category_id
        where b.score_date >= current_date - ${days}::int
        order by b.score_date desc`);
      return list.map((r) => ({ question: r.question, categorySlug: r.category_slug, scoreDate: r.score_date as IsoDate, debateScore: Number(r.debate_score) }));
    },

    async recentLiveQuestions(limit) {
      const list = await rows<{ question: string }>(sql`
        select question from public.polls where status in ('live', 'under_review') order by created_at desc limit ${limit}`);
      return list.map((r) => r.question);
    },

    async latestPlaybook() {
      const [row] = await rows<{ body: string }>(sql`select body from public.editor_playbook order by created_at desc limit 1`);
      return row?.body ?? null;
    },

    async insertPlaybook(body) {
      await db.execute(sql`insert into public.editor_playbook (body) values (${body})`);
    },

    async replaceBallotCandidates(date, list) {
      return db.transaction(async (tx) => {
        await tx.execute(sql`delete from public.ballot_candidates where ballot_date = ${date}::date and status = 'proposed'`);
        const ids: Id[] = [];
        for (const c of list) {
          const [row] = (await tx.execute(sql`
            insert into public.ballot_candidates (ballot_date, question, template_id, slot_values, category_id, predicted_score, reason, picked)
            values (${c.ballotDate}::date, ${c.question}, ${c.templateId}, ${c.slotValues}::text[], ${c.categoryId}, ${c.predictedScore}, ${c.reason}, ${c.picked})
            returning id`)) as unknown as { id: Id }[];
          ids.push(row.id);
        }
        return ids;
      });
    },

    async ballotCandidatesFor(date) {
      return rows(sql`
        select id, status, picked from public.ballot_candidates where ballot_date = ${date}::date order by predicted_score desc nulls last`);
    },
  };
}
