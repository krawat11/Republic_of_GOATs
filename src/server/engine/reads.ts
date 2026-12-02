/**
 * Reads. Guests are welcome everywhere; a viewer only adds "mine" flags and "For you".
 * Nothing here computes a ranking: boards come from poll_tallies.
 */
import { sql } from "drizzle-orm";
import type {
  AnswerOption,
  ArgumentSort,
  ArgumentView,
  CategoryPage,
  CategoryRef,
  LandingRows,
  NavGroup,
  NotificationView,
  Page,
  PollCard,
  ProfileView,
  RankHistory,
  ReplyView,
  SearchResults,
  TemplateView,
} from "@/contracts/domain";
import { normalise } from "@/lib/normalise";
import { matchScore } from "./rules";
import { decodeCursor, encodeCursor, isUuid, one, rows, toIso, toIsoOrNull, toNum } from "./sql";
import type { Ctx } from "./tally";
import { argumentViews, pollCards, pollPath, replyViews, todayUtc } from "./views";

const ROW = 12;

async function cardsWhere(ctx: Ctx, query: ReturnType<typeof sql>): Promise<PollCard[]> {
  const ids = await rows<{ id: string }>(ctx.tx, query);
  return pollCards(ctx, ids.map((r) => r.id));
}

export async function landingRows(ctx: Ctx, viewerId: string | null): Promise<LandingRows> {
  const today = todayUtc(ctx.now);
  const dayAgo = new Date(ctx.now.getTime() - 86_400_000).toISOString();
  const weekAgo = new Date(ctx.now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
  const gap = ctx.settings.neckAndNeck.maxGapShare;

  const [daily, neckAndNeck, trending, movers, mostVoted] = await Promise.all([
    cardsWhere(
      ctx,
      sql`select b.poll_id as id from public.ballot_candidates b join public.polls p on p.id = b.poll_id
          where b.ballot_date = ${today}::date and b.status = 'published' and p.status = 'live'
          order by p.published_at limit 2`,
    ),
    cardsWhere(
      ctx,
      sql`select p.id from public.polls p
          join public.poll_tallies t1 on t1.poll_id = p.id and t1.rank = 1
          join public.poll_tallies t2 on t2.poll_id = p.id and t2.rank = 2
          where p.status = 'live' and t1.share - t2.share <= ${gap}
          order by p.voter_count desc, p.id limit ${ROW}`,
    ),
    cardsWhere(
      ctx,
      sql`select v.poll_id as id from public.votes v join public.polls p on p.id = v.poll_id
          where p.status = 'live' and (v.created_at >= ${dayAgo} or v.changed_at >= ${dayAgo})
          group by v.poll_id order by count(*) desc, v.poll_id limit ${ROW}`,
    ),
    // Biggest share swing on the board against the snapshot from about a week ago.
    cardsWhere(
      ctx,
      sql`select t.poll_id as id from public.poll_tallies t
          join public.polls p on p.id = t.poll_id
          join lateral (
            select s.share from public.poll_snapshots s
            where s.poll_id = t.poll_id and s.answer_id = t.answer_id and s.snapshot_date >= ${weekAgo}::date
            order by s.snapshot_date limit 1
          ) old on true
          where p.status = 'live' and t.listed
          group by t.poll_id having max(abs(t.share - old.share)) > 0
          order by max(abs(t.share - old.share)) desc, t.poll_id limit ${ROW}`,
    ),
    cardsWhere(
      ctx,
      sql`select id from public.polls where status = 'live' order by voter_count desc, id limit ${ROW}`,
    ),
  ]);
  const result: LandingRows = { daily, neckAndNeck, trending, movers, mostVoted };
  if (viewerId) {
    result.forYou = await cardsWhere(
      ctx,
      sql`select p.id from public.polls p
          where p.status = 'live'
            and not exists (select 1 from public.votes v where v.poll_id = p.id and v.user_id = ${viewerId})
            and (p.category_id in (select category_id from public.follows where user_id = ${viewerId})
                 or p.category_id in (select vp.category_id from public.votes v
                                      join public.polls vp on vp.id = v.poll_id where v.user_id = ${viewerId}))
          order by p.voter_count desc, p.id limit ${ROW}`,
    );
  }
  return result;
}

export async function navigation(ctx: Ctx): Promise<NavGroup[]> {
  const found = await rows<{ gslug: string; gname: string; cslug: string; cname: string }>(
    ctx.tx,
    sql`select g.slug as gslug, g.name as gname, c.slug as cslug, c.name as cname
        from public.groups g join public.categories c on c.group_id = g.id and c.is_active
        order by g.sort_order, g.name, c.sort_order, c.name`,
  );
  const groups = new Map<string, NavGroup>();
  for (const r of found) {
    const g = groups.get(r.gslug) ?? { slug: r.gslug, name: r.gname, categories: [] };
    g.categories.push({ slug: r.cslug, name: r.cname, groupSlug: r.gslug });
    groups.set(r.gslug, g);
  }
  return [...groups.values()];
}

export async function categoryPage(ctx: Ctx, slug: string, viewerId: string | null): Promise<CategoryPage | null> {
  const c = await one<{ id: string; slug: string; name: string; description: string | null; gslug: string; gname: string }>(
    ctx.tx,
    sql`select c.id, c.slug, c.name, c.description, g.slug as gslug, g.name as gname
        from public.categories c join public.groups g on g.id = c.group_id
        where c.slug = ${slug} and c.is_active`,
  );
  if (!c) return null;
  const totals = await one<{ voters: number; polls: number }>(
    ctx.tx,
    sql`select (select count(distinct v.user_id)::int from public.votes v join public.polls p on p.id = v.poll_id
                where p.category_id = ${c.id} and p.status = 'live') as voters,
               (select count(*)::int from public.polls p where p.category_id = ${c.id} and p.status = 'live') as polls`,
  );
  const stars = await cardsWhere(
    ctx,
    sql`select id from public.polls where category_id = ${c.id} and status = 'live' and tier = 'star'
        order by star_since nulls last, voter_count desc limit ${ctx.settings.stars.maxPerCategory}`,
  );
  const shelfPolls = await rows<{ id: string; sslug: string; sname: string; last: Date }>(
    ctx.tx,
    sql`select id, sslug, sname, last from (
          select p.id, s.slug as sslug, s.name as sname, max(p.updated_at) over (partition by s.id) as last,
                 row_number() over (partition by s.id order by p.updated_at desc, p.id) as n
          from public.polls p join public.subtopics s on s.id = p.subtopic_id
          where p.category_id = ${c.id} and p.status = 'live' and p.tier = 'niche'
        ) x where n <= ${ROW} order by last desc, sslug, n`,
  );
  const shelves: CategoryPage["shelves"] = [];
  const cardList = await pollCards(ctx, shelfPolls.map((p) => p.id));
  // pollCards keeps order and drops nothing here (all live), so zip by index.
  for (let i = 0; i < shelfPolls.length; i++) {
    const p = shelfPolls[i];
    const card = cardList[i];
    if (!card) continue;
    const last = shelves[shelves.length - 1];
    if (last && last.subtopic.slug === p.sslug) last.polls.push(card);
    else shelves.push({ subtopic: { slug: p.sslug, name: p.sname }, polls: [card] });
  }
  const following = viewerId
    ? Boolean(
        await one(ctx.tx, sql`select 1 from public.follows where user_id = ${viewerId} and category_id = ${c.id}`),
      )
    : false;
  return {
    category: { slug: c.slug, name: c.name, groupSlug: c.gslug, description: c.description, groupName: c.gname },
    totals: { voters: toNum(totals?.voters), polls: toNum(totals?.polls) },
    stars,
    shelves,
    following,
  };
}

export async function rankHistory(ctx: Ctx, pollSlug: string): Promise<RankHistory | null> {
  const poll = await one<{ id: string }>(ctx.tx, sql`select id from public.polls where slug = ${pollSlug} and status = 'live'`);
  if (!poll) return null;
  const top = await rows<{ answer_id: string; display_name: string }>(
    ctx.tx,
    sql`select t.answer_id, a.display_name from public.poll_tallies t join public.answers a on a.id = t.answer_id
        where t.poll_id = ${poll.id} and t.listed order by t.rank limit 5`,
  );
  const points = await rows<{ answer_id: string; snapshot_date: string | Date; share: string; rank: number | null }>(
    ctx.tx,
    sql`select answer_id, to_char(snapshot_date, 'YYYY-MM-DD') as snapshot_date, share, rank
        from public.poll_snapshots where poll_id = ${poll.id}
          and answer_id in (select t.answer_id from public.poll_tallies t where t.poll_id = ${poll.id} and t.listed
                            order by t.rank limit 5)
        order by snapshot_date`,
  );
  return {
    pollSlug,
    series: top.map((t) => ({
      answerId: t.answer_id,
      name: t.display_name,
      points: points
        .filter((p) => p.answer_id === t.answer_id)
        .map((p) => ({
          date: String(p.snapshot_date).slice(0, 10),
          share: Math.min(1, toNum(p.share)),
          rank: p.rank === null ? null : toNum(p.rank),
        })),
    })),
  };
}

/** Typeahead: up to 5, ranked by how well the letters match. Never by popularity. */
export async function suggest(ctx: Ctx, pollSlug: string, prefix: string): Promise<AnswerOption[]> {
  const q = normalise(prefix ?? "");
  if (!q) return [];
  const poll = await one<{ id: string; category_id: string }>(
    ctx.tx,
    sql`select id, category_id from public.polls where slug = ${pollSlug} and status = 'live'`,
  );
  if (!poll) return [];
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const answers = await rows<{ id: string; entity_id: string | null; display_name: string; normalised: string; hint: string | null }>(
    ctx.tx,
    sql`select id, entity_id, display_name, normalised,
          (select e.hint from public.entities e where e.id = answers.entity_id) as hint
        from public.answers
        where poll_id = ${poll.id} and status in ('pending', 'listed')
          and (normalised like ${like} or extensions.similarity(normalised, ${q}) >= 0.3)
        limit 50`,
  );
  const library = await rows<{ entity_id: string; canonical_name: string; alias: string; hint: string | null }>(
    ctx.tx,
    sql`select e.id as entity_id, e.canonical_name, ea.alias_normalised as alias, e.hint
        from public.entity_aliases ea join public.entities e on e.id = ea.entity_id
        where (ea.category_id = ${poll.category_id} or ea.category_id is null)
          and (ea.alias_normalised like ${like} or extensions.similarity(ea.alias_normalised, ${q}) >= 0.3)
        union all
        select e.id, e.canonical_name, e.normalised, e.hint from public.entities e
        where (e.category_id = ${poll.category_id} or e.category_id is null)
          and (e.normalised like ${like} or extensions.similarity(e.normalised, ${q}) >= 0.3)
        limit 100`,
  );
  type Scored = AnswerOption & { score: number };
  const best = new Map<string, Scored>();
  const offer = (key: string, option: Scored) => {
    const current = best.get(key);
    if (!current || option.score > current.score) best.set(key, option);
  };
  const answeredEntities = new Map(answers.filter((a) => a.entity_id).map((a) => [a.entity_id as string, a]));
  for (const a of answers) {
    offer(a.entity_id ?? a.id, {
      answerId: a.id,
      entityId: a.entity_id,
      name: a.display_name,
      hint: a.hint,
      source: "poll",
      score: matchScore(q, a.normalised),
    });
  }
  for (const l of library) {
    const answered = answeredEntities.get(l.entity_id);
    offer(l.entity_id, {
      answerId: answered?.id ?? null,
      entityId: l.entity_id,
      name: answered?.display_name ?? l.canonical_name,
      hint: l.hint,
      source: answered ? "poll" : "library",
      score: Math.max(matchScore(q, l.alias), matchScore(q, normalise(l.canonical_name))),
    });
  }
  return [...best.values()]
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, 5)
    .map(({ score, ...option }) => {
      void score;
      return option;
    });
}

export async function listArguments(
  ctx: Ctx,
  pollSlug: string,
  options: { sort: ArgumentSort; answerId?: string; cursor?: string; limit?: number },
  viewerId: string | null,
): Promise<Page<ArgumentView>> {
  const poll = await one<{ id: string }>(ctx.tx, sql`select id from public.polls where slug = ${pollSlug} and status = 'live'`);
  if (!poll) return { items: [], nextCursor: null };
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
  const offset = decodeCursor(options.cursor);
  const mine = viewerId
    ? await one<{ answer_id: string }>(
        ctx.tx,
        sql`select answer_id from public.votes where poll_id = ${poll.id} and user_id = ${viewerId}`,
      )
    : undefined;
  const filters = [sql`a.poll_id = ${poll.id}`, sql`a.deleted_at is null`, sql`a.removed_at is null`];
  if (options.answerId && isUuid(options.answerId)) filters.push(sql`a.answer_id = ${options.answerId}`);
  if (options.sort === "other_side" && mine) filters.push(sql`a.answer_id <> ${mine.answer_id}`);
  const order =
    options.sort === "new"
      ? sql`a.created_at desc, a.id`
      : sql`(a.kind = 'case') desc, a.seconds_count desc, a.created_at desc, a.id`;
  const ids = await rows<{ id: string }>(
    ctx.tx,
    sql`select a.id from public.arguments a where ${sql.join(filters, sql` and `)}
        order by ${order} limit ${limit + 1} offset ${offset}`,
  );
  const more = ids.length > limit;
  const items = await argumentViews(ctx, ids.slice(0, limit).map((r) => r.id), viewerId);
  return { items, nextCursor: more ? encodeCursor(offset + limit) : null };
}

export async function listReplies(
  ctx: Ctx,
  argumentId: string,
  options: { cursor?: string },
  viewerId: string | null,
): Promise<Page<ReplyView>> {
  if (!isUuid(argumentId)) return { items: [], nextCursor: null };
  const limit = 30;
  const offset = decodeCursor(options.cursor);
  const ids = await rows<{ id: string }>(
    ctx.tx,
    sql`select id from public.replies where argument_id = ${argumentId} and deleted_at is null and removed_at is null
        order by created_at, id limit ${limit + 1} offset ${offset}`,
  );
  const items = await replyViews(ctx, ids.slice(0, limit).map((r) => r.id), viewerId);
  return { items, nextCursor: ids.length > limit ? encodeCursor(offset + limit) : null };
}

export async function profile(ctx: Ctx, username: string): Promise<ProfileView | null> {
  const u = await one<{
    id: string;
    username: string;
    display_name: string | null;
    voter_number: string | number;
    created_at: Date;
    role: "voter" | "moderator" | "owner";
    posting_banned_until: Date | null;
    votes: number;
    polls_asked: number;
    seconds_received: number;
    voters_on_my_polls: number;
  }>(
    ctx.tx,
    sql`select u.id, u.username::text as username, u.display_name, u.voter_number, u.created_at, u.role,
          u.posting_banned_until,
          (select count(*)::int from public.votes v where v.user_id = u.id) as votes,
          (select count(*)::int from public.polls p where p.author_id = u.id and p.status = 'live') as polls_asked,
          (select coalesce(sum(a.seconds_count), 0)::int from public.arguments a
            where a.user_id = u.id and a.deleted_at is null and a.removed_at is null) as seconds_received,
          (select coalesce(sum(p.voter_count), 0)::int from public.polls p
            where p.author_id = u.id and p.status = 'live') as voters_on_my_polls
        from public.users u where u.username = ${username}::extensions.citext`,
  );
  if (!u) return null;
  const best = await one<{ id: string; question: string; cslug: string; pslug: string }>(
    ctx.tx,
    sql`select a.id, p.question, c.slug as cslug, p.slug as pslug from public.arguments a
        join public.polls p on p.id = a.poll_id join public.categories c on c.id = p.category_id
        where a.user_id = ${u.id} and a.kind = 'case' and a.deleted_at is null and a.removed_at is null
          and p.status = 'live'
        order by a.seconds_count desc, a.created_at limit 1`,
  );
  const bestView = best ? (await argumentViews(ctx, [best.id], null))[0] : undefined;
  const stamps = await rows<{ slug: string; name: string; first: Date }>(
    ctx.tx,
    sql`select c.slug, c.name, min(v.created_at) as first from public.votes v
        join public.polls p on p.id = v.poll_id join public.categories c on c.id = p.category_id
        where v.user_id = ${u.id} group by c.slug, c.name order by first`,
  );
  const suspended =
    u.posting_banned_until && new Date(u.posting_banned_until).getTime() > ctx.now.getTime()
      ? toIsoOrNull(u.posting_banned_until)
      : null;
  return {
    username: u.username,
    displayName: u.display_name,
    voterNumber: toNum(u.voter_number),
    joinedAt: toIso(u.created_at),
    role: u.role,
    isFoundingVoter: toNum(u.voter_number) <= ctx.settings.founding.badgeVoters,
    stats: {
      votes: toNum(u.votes),
      pollsAsked: toNum(u.polls_asked),
      secondsReceived: toNum(u.seconds_received),
      votersOnMyPolls: toNum(u.voters_on_my_polls),
    },
    bestArgument:
      best && bestView ? { ...bestView, pollQuestion: best.question, pollPath: pollPath(best.cslug, best.pslug) } : null,
    stamps: stamps.map((s) => ({ categorySlug: s.slug, categoryName: s.name, firstVoteAt: toIso(s.first) })),
    suspendedUntil: suspended,
  };
}

export async function search(ctx: Ctx, query: string): Promise<SearchResults> {
  const raw = (query ?? "").trim().slice(0, 100);
  const q = normalise(raw);
  if (!q) return { query: raw, polls: [], categories: [], askSuggestion: null };
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const pollIds = await rows<{ id: string }>(
    ctx.tx,
    sql`select id from (
          select p.id, greatest(extensions.word_similarity(${q}, public.normalise(p.question)), 0) * 2 as score, p.voter_count
          from public.polls p
          where p.status = 'live'
            and (public.normalise(p.question) like ${like} or extensions.word_similarity(${q}, public.normalise(p.question)) >= 0.5)
          union all
          select p.id, 1.5 + extensions.similarity(a.normalised, ${q}), p.voter_count
          from public.answers a join public.polls p on p.id = a.poll_id
          where p.status = 'live' and a.status = 'listed'
            and (a.normalised = ${q} or extensions.word_similarity(${q}, a.normalised) >= 0.8)
        ) hits group by id order by max(score) desc, max(voter_count) desc limit 24`,
  );
  const polls = await pollCards(ctx, pollIds.map((p) => p.id));
  const categories = await rows<{ slug: string; name: string; gslug: string }>(
    ctx.tx,
    sql`select c.slug, c.name, g.slug as gslug from public.categories c join public.groups g on g.id = c.group_id
        where c.is_active and (public.normalise(c.name) like ${like} or extensions.similarity(public.normalise(c.name), ${q}) >= 0.4)
        order by extensions.similarity(public.normalise(c.name), ${q}) desc limit 6`,
  );
  let askSuggestion: SearchResults["askSuggestion"] = null;
  if (polls.length === 0) {
    const thing = raw
      .replace(/\?+$/, "")
      .replace(/^(who|what)\s+(is|are)\s+the\s+/i, "")
      .replace(/^(greatest|best|goat)\s+/i, "")
      .replace(/\s+(of all time|ever|goat)$/i, "")
      .trim()
      .slice(0, 40);
    if (thing.length >= 2) {
      askSuggestion = {
        templateKey: "greatest-of-all-time",
        slotValues: [thing],
        question: `Who is the greatest ${thing} of all time?`,
      };
    }
  }
  return {
    query: raw,
    polls,
    categories: categories.map((c): CategoryRef => ({ slug: c.slug, name: c.name, groupSlug: c.gslug })),
    askSuggestion,
  };
}

export async function templates(ctx: Ctx): Promise<TemplateView[]> {
  const found = await rows<{ key: string; pattern: string; slot_specs: { label: string; min?: number; max?: number; example?: string }[]; example: string | null }>(
    ctx.tx,
    sql`select key, pattern, slot_specs, example from public.templates where is_active order by sort_order, key`,
  );
  return found.map((t) => ({
    key: t.key,
    pattern: t.pattern,
    slots: (t.slot_specs ?? []).map((s) => ({ label: s.label, min: s.min ?? 2, max: s.max ?? 40, example: s.example ?? "" })),
    example: t.example,
  }));
}

export async function listPollCards(
  ctx: Ctx,
  options: { cursor?: string; limit?: number; categorySlug?: string },
): Promise<Page<PollCard>> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
  const offset = decodeCursor(options.cursor);
  const ids = await rows<{ id: string }>(
    ctx.tx,
    sql`select p.id from public.polls p
        ${options.categorySlug ? sql`join public.categories c on c.id = p.category_id and c.slug = ${options.categorySlug}` : sql``}
        where p.status = 'live' order by p.updated_at desc, p.id limit ${limit + 1} offset ${offset}`,
  );
  const items = await pollCards(ctx, ids.slice(0, limit).map((r) => r.id));
  return { items, nextCursor: ids.length > limit ? encodeCursor(offset + limit) : null };
}

export async function resolveSlug(ctx: Ctx, slug: string): Promise<{ slug: string; path: string } | null> {
  const found = await one<{ slug: string; cslug: string }>(
    ctx.tx,
    sql`select p.slug, c.slug as cslug from public.slug_redirects r
        join public.polls p on p.id = r.poll_id join public.categories c on c.id = p.category_id
        where r.old_slug = ${slug} and p.status = 'live'`,
  );
  return found ? { slug: found.slug, path: pollPath(found.cslug, found.slug) } : null;
}

function notificationText(kind: string, payload: Record<string, unknown>): string {
  if (typeof payload.text === "string") return payload.text;
  const answer = String(payload.answer ?? "Your pick");
  switch (kind) {
    case "answer_won_seat":
      return `${answer} has won a seat in "${String(payload.question ?? "your poll")}".`;
    case "seconds_received":
      return `Your case got ${String(payload.seconds ?? "new")} seconds.`;
    case "answer_overtaken":
      return `${answer} was just overtaken.`;
    case "poll_milestone":
      return `Your motion passed ${String(payload.voters ?? "a milestone of")} voters.`;
    case "question_reviewed":
      return `Your motion was reviewed.`;
    case "strike":
      return `One of your cases was removed.`;
    default:
      return "Something happened on the record.";
  }
}

export async function notifications(ctx: Ctx, userId: string, options: { cursor?: string }): Promise<Page<NotificationView>> {
  const limit = 30;
  const offset = decodeCursor(options.cursor);
  const found = await rows<{ id: string; kind: NotificationView["kind"]; payload: Record<string, unknown>; read_at: Date | null; created_at: Date }>(
    ctx.tx,
    sql`select id, kind, payload, read_at, created_at from public.notifications where user_id = ${userId}
        order by created_at desc, id limit ${limit + 1} offset ${offset}`,
  );
  return {
    items: found.slice(0, limit).map((n) => ({
      id: n.id,
      kind: n.kind,
      text: notificationText(n.kind, n.payload ?? {}),
      path: typeof n.payload?.path === "string" ? n.payload.path : null,
      readAt: toIsoOrNull(n.read_at),
      createdAt: toIso(n.created_at),
    })),
    nextCursor: found.length > limit ? encodeCursor(offset + limit) : null,
  };
}
