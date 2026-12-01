/**
 * Database rows -> the shapes in src/contracts/domain.ts. Every read goes through here so the
 * board, cards and cases look the same wherever they appear.
 */
import { sql } from "drizzle-orm";
import type {
  ArgumentView,
  BoardRow,
  MyVote,
  PollBadge,
  PollCard,
  PollView,
  ReplyView,
} from "@/contracts/domain";
import { answerSentence, nextChangeAt, toUnits, voice, votesToBoard } from "./rules";
import { one, rows, toIso, toIsoOrNull, toNum, uuidArray } from "./sql";
import { readContributions, type Ctx } from "./tally";

export const pollPath = (categorySlug: string, pollSlug: string) => `/${categorySlug}/${pollSlug}`;
export const todayUtc = (now: Date) => now.toISOString().slice(0, 10);

type TallyRow = {
  poll_id: string;
  answer_id: string;
  display_name: string;
  rank: number;
  people: number;
  weighted: string;
  share: string;
  headcount_share: string;
};

function boardRow(r: TallyRow): BoardRow {
  return {
    answerId: r.answer_id,
    name: r.display_name,
    rank: toNum(r.rank),
    people: toNum(r.people),
    weighted: toNum(r.weighted),
    share: Math.min(1, toNum(r.share)),
    headcountShare: Math.min(1, toNum(r.headcount_share)),
  };
}

async function boardRows(ctx: Ctx, pollIds: string[], maxRank: number): Promise<Map<string, BoardRow[]>> {
  const out = new Map<string, BoardRow[]>();
  if (pollIds.length === 0) return out;
  const found = await rows<TallyRow>(
    ctx.tx,
    sql`select t.poll_id, t.answer_id, a.display_name, t.rank, t.people, t.weighted, t.share, t.headcount_share
        from public.poll_tallies t join public.answers a on a.id = t.answer_id
        where t.poll_id = any(${uuidArray(pollIds)}) and t.listed and t.rank <= ${maxRank}
        order by t.poll_id, t.rank`,
  );
  for (const r of found) {
    const list = out.get(r.poll_id) ?? [];
    list.push(boardRow(r));
    out.set(r.poll_id, list);
  }
  return out;
}

export function badgeFor(
  top: BoardRow[],
  isDaily: boolean,
  previousLeader: string | null,
  maxGapShare: number,
): PollBadge | null {
  if (isDaily) return "daily";
  if (top.length >= 2 && top[0].share - top[1].share <= maxGapShare + 1e-9) return "neck_and_neck";
  if (top[0] && previousLeader && previousLeader !== top[0].answerId) return "new_number_one";
  return null;
}

/** Cards for these polls, in the same order. Polls that are not live are left out. */
export async function pollCards(ctx: Ctx, pollIds: string[]): Promise<PollCard[]> {
  if (pollIds.length === 0) return [];
  const today = todayUtc(ctx.now);
  const polls = await rows<{
    id: string;
    slug: string;
    question: string;
    tier: "star" | "niche";
    voter_count: number;
    argument_count: number;
    updated_at: Date;
    cslug: string;
    cname: string;
    gslug: string;
    is_daily: boolean;
    in_running: number;
    previous_leader: string | null;
  }>(
    ctx.tx,
    sql`select p.id, p.slug, p.question, p.tier, p.voter_count, p.argument_count, p.updated_at,
          c.slug as cslug, c.name as cname, g.slug as gslug,
          exists (select 1 from public.ballot_candidates b
                  where b.poll_id = p.id and b.ballot_date = ${today}::date and b.status = 'published') as is_daily,
          (select count(*)::int from public.poll_tallies t where t.poll_id = p.id and t.people > 0) as in_running,
          (select s.answer_id from public.poll_snapshots s
            where s.poll_id = p.id and s.rank = 1 and s.snapshot_date < ${today}::date
            order by s.snapshot_date desc limit 1) as previous_leader
        from public.polls p
        join public.categories c on c.id = p.category_id
        join public.groups g on g.id = c.group_id
        where p.id = any(${uuidArray(pollIds)}) and p.status = 'live'`,
  );
  const tops = await boardRows(ctx, polls.map((p) => p.id), 3);
  const byId = new Map(
    polls.map((p) => {
      const top = tops.get(p.id) ?? [];
      const card: PollCard = {
        slug: p.slug,
        path: pollPath(p.cslug, p.slug),
        question: p.question,
        category: { slug: p.cslug, name: p.cname, groupSlug: p.gslug },
        tier: p.tier,
        isDaily: p.is_daily,
        top,
        answersInRunning: toNum(p.in_running),
        voters: toNum(p.voter_count),
        arguments: toNum(p.argument_count),
        badge: badgeFor(top, p.is_daily, p.previous_leader, ctx.settings.neckAndNeck.maxGapShare),
        updatedAt: toIso(p.updated_at),
      };
      return [p.id, card] as const;
    }),
  );
  return pollIds.map((id) => byId.get(id)).filter((c): c is PollCard => Boolean(c));
}

export async function pollView(ctx: Ctx, slug: string): Promise<PollView | null> {
  const p = await one<{
    id: string;
    slug: string;
    question: string;
    tier: "star" | "niche";
    voter_count: number;
    weighted_total: string;
    argument_count: number;
    power_frozen_until: Date | null;
    published_at: Date | null;
    created_at: Date;
    updated_at: Date;
    cslug: string;
    cname: string;
    gslug: string;
    sslug: string | null;
    sname: string | null;
    c2slug: string | null;
    c2name: string | null;
    g2slug: string | null;
    asked_by: string | null;
    is_daily: boolean;
    merged: number;
    removed: number;
  }>(
    ctx.tx,
    sql`select p.id, p.slug, p.question, p.tier, p.voter_count, p.weighted_total, p.argument_count,
          p.power_frozen_until, p.published_at, p.created_at, p.updated_at,
          c.slug as cslug, c.name as cname, g.slug as gslug,
          s.slug as sslug, s.name as sname,
          c2.slug as c2slug, c2.name as c2name, g2.slug as g2slug,
          u.username::text as asked_by,
          exists (select 1 from public.ballot_candidates b
                  where b.poll_id = p.id and b.ballot_date = ${todayUtc(ctx.now)}::date and b.status = 'published') as is_daily,
          (select count(*)::int from public.answers a where a.poll_id = p.id and a.status = 'merged') as merged,
          (select count(*)::int from public.answers a where a.poll_id = p.id and a.status = 'removed') as removed
        from public.polls p
        join public.categories c on c.id = p.category_id
        join public.groups g on g.id = c.group_id
        left join public.subtopics s on s.id = p.subtopic_id
        left join public.categories c2 on c2.id = p.secondary_category_id
        left join public.groups g2 on g2.id = c2.group_id
        left join public.users u on u.id = p.author_id and not p.is_house
        where p.slug = ${slug} and p.status = 'live'`,
  );
  if (!p) return null;
  const boardLength = ctx.settings.board.boardLength;
  const board = (await boardRows(ctx, [p.id], boardLength)).get(p.id) ?? [];
  const sizes = await one<{ listed: number; listed_weighted: string; below: number }>(
    ctx.tx,
    sql`select count(*) filter (where t.listed)::int as listed,
          coalesce(sum(t.weighted) filter (where t.listed), 0) as listed_weighted,
          count(*) filter (where not t.listed and t.people > 0)::int as below
        from public.poll_tallies t where t.poll_id = ${p.id}`,
  );
  const lobby = await rows<{ display_name: string }>(
    ctx.tx,
    sql`select a.display_name from public.poll_tallies t join public.answers a on a.id = t.answer_id
        where t.poll_id = ${p.id} and not t.listed and t.people > 0
        order by t.people desc, t.weighted desc, a.display_name limit 50`,
  );
  const totalUnits = toUnits(toNum(p.weighted_total));
  const listedUnits = toUnits(toNum(sizes?.listed_weighted));
  const belowShare = totalUnits > 0 ? Math.max(0, Math.min(1, (totalUnits - listedUnits) / totalUnits)) : 0;
  const voters = toNum(p.voter_count);
  return {
    id: p.id,
    slug: p.slug,
    path: pollPath(p.cslug, p.slug),
    question: p.question,
    category: { slug: p.cslug, name: p.cname, groupSlug: p.gslug },
    subtopic: p.sslug && p.sname ? { slug: p.sslug, name: p.sname } : null,
    secondaryCategory: p.c2slug && p.c2name && p.g2slug ? { slug: p.c2slug, name: p.c2name, groupSlug: p.g2slug } : null,
    tier: p.tier,
    askedBy: p.asked_by,
    isDaily: p.is_daily,
    totals: { voters, weighted: toNum(p.weighted_total), arguments: toNum(p.argument_count) },
    board,
    boardSize: toNum(sizes?.listed),
    belowLine: {
      answers: toNum(sizes?.below),
      share: Math.round(belowShare * 1e6) / 1e6,
      names: lobby.map((l) => l.display_name),
    },
    record: { merged: toNum(p.merged), removed: toNum(p.removed) },
    powerFrozenUntil: toIsoOrNull(p.power_frozen_until),
    publishedAt: toIso(p.published_at ?? p.created_at),
    updatedAt: toIso(p.updated_at),
    answerSentence: answerSentence({
      question: p.question,
      voters,
      board,
      inRunning: toNum(sizes?.below) + toNum(sizes?.listed),
      asOf: ctx.now,
    }),
  };
}

export async function myVote(ctx: Ctx, pollId: string, userId: string): Promise<MyVote | null> {
  const v = await one<{
    answer_id: string;
    display_name: string;
    created_at: Date;
    changed_at: Date | null;
    people: number | null;
    weighted: string | null;
    listed: boolean | null;
    voter_count: number;
    weighted_total: string;
  }>(
    ctx.tx,
    sql`select v.answer_id, a.display_name, v.created_at, v.changed_at, t.people, t.weighted, t.listed,
          p.voter_count, p.weighted_total
        from public.votes v
        join public.answers a on a.id = v.answer_id
        join public.polls p on p.id = v.poll_id
        left join public.poll_tallies t on t.poll_id = v.poll_id and t.answer_id = v.answer_id
        where v.poll_id = ${pollId} and v.user_id = ${userId}`,
  );
  if (!v) return null;
  const contribution = (await readContributions(ctx, pollId, [userId])).get(userId);
  const voters = toNum(v.voter_count);
  const listed = Boolean(v.listed);
  const canChange = nextChangeAt(new Date(v.changed_at ?? v.created_at), ctx.now, ctx.settings.votes);
  return {
    answerId: v.answer_id,
    name: v.display_name,
    voice: voice(contribution?.u ?? 0, voters, ctx.settings.voice),
    listed,
    votesToBoard: listed
      ? null
      : votesToBoard(
          {
            people: toNum(v.people),
            weightedUnits: toUnits(toNum(v.weighted)),
            totalUnits: toUnits(toNum(v.weighted_total)),
            voters,
          },
          ctx.settings.board,
        ),
    canChangeAt: canChange ? canChange.toISOString() : null,
    castAt: toIso(v.created_at),
  };
}

type ArgumentRow = {
  id: string;
  poll_slug: string;
  username: string;
  voter_number: string | number;
  user_id: string;
  answer_id: string;
  answer_name: string;
  kind: "case" | "comment";
  body: string;
  update_note: string | null;
  update_note_at: Date | null;
  seconds_count: number;
  reply_count: number;
  created_at: Date;
  edit_until: Date;
  current_answer_id: string | null;
  current_answer_name: string | null;
  author_u: number | null;
  voter_count: number;
  seconded_by_me: boolean;
};

/** Argument views for these ids, in the same order. Deleted and removed ones are left out. */
export async function argumentViews(ctx: Ctx, ids: string[], viewerId: string | null): Promise<ArgumentView[]> {
  if (ids.length === 0) return [];
  const found = await rows<ArgumentRow>(
    ctx.tx,
    sql`select a.id, p.slug as poll_slug, u.username::text as username, u.voter_number, a.user_id,
          a.answer_id, ans.display_name as answer_name, a.kind, a.body, a.update_note, a.update_note_at,
          a.seconds_count, a.reply_count, a.created_at, a.edit_until,
          v.answer_id as current_answer_id, cur.display_name as current_answer_name,
          (select ca.eligible_seconds from public.arguments ca
            where ca.poll_id = a.poll_id and ca.user_id = a.user_id and ca.answer_id = v.answer_id
              and ca.kind = 'case' and ca.deleted_at is null and ca.removed_at is null limit 1) as author_u,
          p.voter_count,
          ${
            viewerId
              ? sql`exists (select 1 from public.argument_upvotes up where up.argument_id = a.id and up.user_id = ${viewerId})`
              : sql`false`
          } as seconded_by_me
        from public.arguments a
        join public.polls p on p.id = a.poll_id
        join public.users u on u.id = a.user_id
        join public.answers ans on ans.id = a.answer_id
        left join public.votes v on v.poll_id = a.poll_id and v.user_id = a.user_id
        left join public.answers cur on cur.id = v.answer_id
        where a.id = any(${uuidArray(ids)}) and a.deleted_at is null and a.removed_at is null`,
  );
  const byId = new Map(
    found.map((r) => {
      const view: ArgumentView = {
        id: r.id,
        pollSlug: r.poll_slug,
        author: { username: r.username, voterNumber: toNum(r.voter_number) },
        answer: { answerId: r.answer_id, name: r.answer_name },
        switchedTo:
          r.current_answer_id && r.current_answer_id !== r.answer_id
            ? { answerId: r.current_answer_id, name: r.current_answer_name ?? "" }
            : null,
        kind: r.kind,
        body: r.body,
        updateNote: r.update_note,
        updateNoteAt: toIsoOrNull(r.update_note_at),
        seconds: toNum(r.seconds_count),
        authorVoice: voice(toNum(r.author_u), toNum(r.voter_count), ctx.settings.voice),
        replyCount: toNum(r.reply_count),
        createdAt: toIso(r.created_at),
        editableUntil: toIso(r.edit_until),
        secondedByMe: Boolean(r.seconded_by_me),
        isMine: viewerId !== null && r.user_id === viewerId,
      };
      return [r.id, view] as const;
    }),
  );
  return ids.map((id) => byId.get(id)).filter((a): a is ArgumentView => Boolean(a));
}

export async function replyViews(ctx: Ctx, ids: string[], viewerId: string | null): Promise<ReplyView[]> {
  if (ids.length === 0) return [];
  const found = await rows<{
    id: string;
    argument_id: string;
    username: string;
    voter_number: string | number;
    body: string;
    likes_count: number;
    created_at: Date;
    liked_by_me: boolean;
  }>(
    ctx.tx,
    sql`select r.id, r.argument_id, u.username::text as username, u.voter_number, r.body, r.likes_count, r.created_at,
          ${
            viewerId
              ? sql`exists (select 1 from public.reply_likes l where l.reply_id = r.id and l.user_id = ${viewerId})`
              : sql`false`
          } as liked_by_me
        from public.replies r join public.users u on u.id = r.user_id
        where r.id = any(${uuidArray(ids)}) and r.deleted_at is null and r.removed_at is null`,
  );
  const byId = new Map(
    found.map((r) => [
      r.id,
      {
        id: r.id,
        argumentId: r.argument_id,
        author: { username: r.username, voterNumber: toNum(r.voter_number) },
        body: r.body,
        likes: toNum(r.likes_count),
        likedByMe: Boolean(r.liked_by_me),
        createdAt: toIso(r.created_at),
      } satisfies ReplyView,
    ]),
  );
  return ids.map((id) => byId.get(id)).filter((r): r is ReplyView => Boolean(r));
}
