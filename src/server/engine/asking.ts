/**
 * Tabling a motion: who may ask, how often, and turning a filled template into a poll.
 * The Clerk reviews every question; anything other than a clean approve waits for a human.
 */
import { sql } from "drizzle-orm";
import type { AskEligibility, PollCard } from "@/contracts/domain";
import type { SubmitQuestionInput, SubmitQuestionResult } from "@/contracts/engine";
import { normalise } from "@/lib/normalise";
import { slugFromQuestion } from "./rules";
import { one, rows, run, type Executor } from "./sql";
import type { Ctx } from "./tally";
import { pollCards } from "./views";
import { actorRow, blocked, inTx, type Env } from "./writes";

const startOfUtcDay = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

export async function askEligibility(env: Env, userId: string): Promise<AskEligibility> {
  const rule = env.settings.asking;
  const facts = await one<{
    verified: boolean;
    posting_banned_until: Date | null;
    is_banned: boolean;
    polls_voted: number;
    proven: boolean;
    asked_today: number;
  }>(
    env.deps.db,
    sql`select u.email_verified_at is not null as verified, u.posting_banned_until, u.is_banned,
          (select count(*)::int from public.votes v where v.user_id = u.id) as polls_voted,
          exists (select 1 from public.polls p where p.author_id = u.id and p.status = 'live'
                  and p.voter_count >= ${rule.provenPollVoters}) as proven,
          (select count(*)::int from public.polls p where p.author_id = u.id
             and p.created_at >= ${startOfUtcDay(env.now).toISOString()}) as asked_today
        from public.users u where u.id = ${userId}`,
  );
  if (!facts) return { isDelegate: false, votesNeeded: rule.delegateMinVotes, dailyLimit: 0, remainingToday: 0 };
  const votesNeeded = Math.max(0, rule.delegateMinVotes - facts.polls_voted);
  const isDelegate = facts.verified && votesNeeded === 0;
  const abusive =
    facts.is_banned ||
    (facts.posting_banned_until !== null && new Date(facts.posting_banned_until).getTime() > env.now.getTime());
  const dailyLimit = !isDelegate || abusive ? 0 : facts.proven ? rule.dailyLimitProven : rule.dailyLimitNew;
  return { isDelegate, votesNeeded, dailyLimit, remainingToday: Math.max(0, dailyLimit - facts.asked_today) };
}

/** A slug nobody has used, live or as a redirect. */
export async function freeSlug(db: Executor, question: string): Promise<string> {
  const base = slugFromQuestion(question);
  const taken = new Set(
    (
      await rows<{ slug: string }>(
        db,
        sql`select slug from public.polls where slug = ${base} or slug like ${`${base}-%`}
            union select old_slug from public.slug_redirects where old_slug = ${base} or old_slug like ${`${base}-%`}`,
      )
    ).map((r) => r.slug),
  );
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

type Template = { id: string; key: string; pattern: string; slot_specs: { label: string; min?: number; max?: number }[] };

export function fillTemplate(template: Template, slotValues: string[]): { question: string } | { error: string } {
  const specs = template.slot_specs ?? [];
  if (slotValues.length !== specs.length) return { error: `This template needs ${specs.length} blanks filled.` };
  const values = slotValues.map((v) => v.replace(/\s+/g, " ").trim());
  for (let i = 0; i < specs.length; i++) {
    const min = specs[i].min ?? 2;
    const max = specs[i].max ?? 40;
    if (values[i].length < min || values[i].length > max) {
      return { error: `"${specs[i].label}" must be ${min} to ${max} characters.` };
    }
    if (/[{}<>]/.test(values[i])) return { error: `"${specs[i].label}" has characters we can't use.` };
  }
  const question = template.pattern.replace(/\{(\d+)\}/g, (_, i: string) => values[Number(i)] ?? "");
  return { question };
}

async function cardFor(env: Env, pollId: string): Promise<PollCard | undefined> {
  const [card] = await pollCards({ tx: env.deps.db, now: env.now, settings: env.settings }, [pollId]);
  return card;
}

export async function submitQuestion(env: Env, userId: string, input: SubmitQuestionInput): Promise<SubmitQuestionResult> {
  const user = await actorRow(env.deps.db, userId);
  if (!user) return blocked("signed_out");
  if (user.is_banned) return blocked("voting_suspended");
  if (user.posting_banned_until && new Date(user.posting_banned_until).getTime() > env.now.getTime()) {
    return blocked("posting_banned");
  }
  const eligibility = await askEligibility(env, userId);
  if (!eligibility.isDelegate) return { kind: "not_delegate", votesNeeded: eligibility.votesNeeded };
  if (eligibility.remainingToday <= 0) {
    return { kind: "limit_reached", retryAt: new Date(startOfUtcDay(env.now).getTime() + 86_400_000).toISOString() };
  }

  const template = await one<Template>(
    env.deps.db,
    sql`select id, key, pattern, slot_specs from public.templates where key = ${input.templateKey} and is_active`,
  );
  if (!template) return { kind: "rejected", reason: "That question template isn't available." };
  const filled = fillTemplate(template, input.slotValues ?? []);
  if ("error" in filled) return { kind: "rejected", reason: filled.error };

  const place = await one<{ category_id: string; subtopic_id: string | null }>(
    env.deps.db,
    sql`select c.id as category_id, s.id as subtopic_id from public.categories c
        left join public.subtopics s on s.category_id = c.id and s.slug = ${input.subtopicSlug ?? ""}
        where c.slug = ${input.categorySlug} and c.is_active`,
  );
  if (!place) return { kind: "rejected", reason: "Pick a category for your question." };

  // Exact duplicates never reach the Clerk.
  const exact = await one<{ id: string }>(
    env.deps.db,
    sql`select id from public.polls where status = 'live' and public.normalise(question) = ${normalise(filled.question)} limit 1`,
  );
  if (exact) {
    const card = await cardFor(env, exact.id);
    if (card) return { kind: "duplicate", existing: card };
  }

  const similar = await rows<{ slug: string; question: string; voters: number }>(
    env.deps.db,
    sql`select slug, question, voter_count as voters from public.polls
        where status = 'live' order by extensions.similarity(question, ${filled.question}) desc limit 20`,
  );

  let review: Awaited<ReturnType<Env["deps"]["clerk"]["reviewQuestion"]>> | null = null;
  try {
    review = await env.deps.clerk.reviewQuestion({
      question: filled.question,
      templateKey: template.key,
      slotValues: input.slotValues,
      categorySlug: input.categorySlug,
      subtopicSlug: input.subtopicSlug,
      similar,
    });
  } catch (error) {
    console.warn("[engine] question review unavailable, holding for a marshal:", (error as Error).message);
  }

  if (review?.verdict === "duplicate" && review.duplicateOf) {
    const dup = await one<{ id: string }>(
      env.deps.db,
      sql`select id from public.polls where slug = ${review.duplicateOf} and status = 'live'`,
    );
    const card = dup ? await cardFor(env, dup.id) : undefined;
    if (card) return { kind: "duplicate", existing: card };
  }
  if (review?.verdict === "reject") return { kind: "rejected", reason: review.reason };

  const approved = review?.verdict === "approve" && !review.fallback;
  const question = approved && review ? review.question : filled.question;
  const categorySlug = approved && review ? review.categorySlug : input.categorySlug;
  const subtopicSlug = approved && review ? review.subtopicSlug : (input.subtopicSlug ?? null);

  const pollId = await inTx(env, async (ctx, events) => {
    const placed = await one<{ category_id: string; subtopic_id: string | null }>(
      ctx.tx,
      sql`select c.id as category_id, s.id as subtopic_id from public.categories c
          left join public.subtopics s on s.category_id = c.id and s.slug = ${subtopicSlug ?? ""}
          where c.slug = ${categorySlug}`,
    );
    const slug = await freeSlug(ctx.tx, question);
    const created = await one<{ id: string }>(
      ctx.tx,
      sql`insert into public.polls (slug, question, template_id, slot_values, category_id, subtopic_id, author_id,
                                    status, review_reason, published_at, created_at)
          values (${slug}, ${question}, ${template.id},
                  ${`{${input.slotValues.map((v) => `"${v.replace(/["\\]/g, "\\$&")}"`).join(",")}}`}::text[],
                  ${placed?.category_id ?? place.category_id}, ${placed?.subtopic_id ?? place.subtopic_id}, ${userId},
                  ${approved ? "live" : "under_review"}, ${review?.reason ?? null},
                  ${approved ? env.now.toISOString() : null}, ${env.now.toISOString()})
          returning id`,
    );
    if (!created) throw new Error("poll insert returned nothing");
    if (!approved) events.push({ name: "question/submitted", data: { pollId: created.id, authorId: userId } });
    return created.id;
  });

  if (approved) {
    const card = await cardFor(env, pollId);
    if (card) return { kind: "live", poll: card };
  }
  return { kind: "under_review", reason: review?.reason ?? "A marshal will look at it shortly." };
}

/** Publish an approved Daily Ballot candidate as a live house poll. Idempotent. */
export async function publishBallotCandidate(
  env: Env,
  candidateId: string,
): Promise<{ kind: "published"; poll: PollCard } | { kind: "not_found" }> {
  const pollId = await inTx(env, async (ctx: Ctx) => {
    const c = await one<{
      id: string;
      question: string;
      template_id: string | null;
      slot_values: string[];
      category_id: string;
      status: string;
      poll_id: string | null;
    }>(
      ctx.tx,
      sql`select id, question, template_id, slot_values, category_id, status, poll_id
          from public.ballot_candidates where id = ${candidateId} for update`,
    );
    if (!c) return null;
    if (c.status === "published" && c.poll_id) return c.poll_id;
    if (c.status !== "approved") return null;
    const slug = await freeSlug(ctx.tx, c.question);
    const created = await one<{ id: string }>(
      ctx.tx,
      sql`insert into public.polls (slug, question, template_id, slot_values, category_id, is_house, status, published_at)
          select ${slug}, question, template_id, slot_values, category_id, true, 'live', ${env.now.toISOString()}
          from public.ballot_candidates where id = ${c.id}
          returning id`,
    );
    if (!created) throw new Error("ballot poll insert returned nothing");
    await run(
      ctx.tx,
      sql`update public.ballot_candidates set status = 'published', poll_id = ${created.id} where id = ${c.id}`,
    );
    return created.id;
  });
  if (!pollId) return { kind: "not_found" };
  const card = await cardFor(env, pollId);
  return card ? { kind: "published", poll: card } : { kind: "not_found" };
}
