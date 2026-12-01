/**
 * Public read API v1: maps engine shapes onto the frozen contract in src/contracts/api-v1.ts.
 * Owner: Discovery. Routes live in src/app/api/v1/. Never query the database from here.
 */
import { LICENCE, PublicPoll, PublicPollList } from "@/contracts/api-v1";
import type { Page, PollCard, PollView } from "@/contracts/domain";
import { METHODOLOGY_PATH, absoluteUrl } from "./site";

export function toPublicPoll(view: PollView): PublicPoll {
  return PublicPoll.parse({
    slug: view.slug,
    question: view.question,
    url: absoluteUrl(view.path),
    category: { slug: view.category.slug, name: view.category.name },
    updatedAt: view.updatedAt,
    voters: view.totals.voters,
    results: view.board.map((row) => ({
      rank: row.rank,
      name: row.name,
      share: row.share,
      headcountShare: row.headcountShare,
      people: row.people,
    })),
    otherAnswers: { count: view.belowLine.answers, share: view.belowLine.share },
    summary: view.answerSentence,
    methodology: absoluteUrl(METHODOLOGY_PATH),
    licence: LICENCE.name,
    licenceUrl: LICENCE.url,
    attribution: LICENCE.attribution,
  });
}

export function toPublicPollList(page: Page<PollCard>): PublicPollList {
  return PublicPollList.parse({
    polls: page.items.map((card) => ({
      slug: card.slug,
      question: card.question,
      url: absoluteUrl(card.path),
      voters: card.voters,
      leader: card.top[0]?.name ?? null,
      updatedAt: card.updatedAt,
    })),
    nextCursor: page.nextCursor,
    licence: LICENCE.name,
    attribution: LICENCE.attribution,
  });
}

/** Edge cache for 60 seconds, then serve stale for 5 minutes while refreshing. */
export const API_CACHE_CONTROL = "public, max-age=60, s-maxage=60, stale-while-revalidate=300";

export const API_HEADERS: Record<string, string> = {
  "Cache-Control": API_CACHE_CONTROL,
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "X-Robots-Tag": "noindex",
  Link: `<${LICENCE.url}>; rel="license"`,
};

export const API_LIMIT_PER_MINUTE = 120;

/**
 * Per-IP limit, per server instance. Good enough to stop one script hammering a single function;
 * the real wall is Vercel's firewall rate-limit rule on /api/v1 (see docs in the PR). Returns
 * seconds to wait, or 0 when the request may go ahead.
 */
const hits = new Map<string, { windowStart: number; n: number }>();
export function rateLimit(ip: string, now = Date.now(), limit = API_LIMIT_PER_MINUTE): number {
  const windowStart = now - (now % 60_000);
  const entry = hits.get(ip);
  if (!entry || entry.windowStart !== windowStart) {
    if (hits.size > 10_000) hits.clear();
    hits.set(ip, { windowStart, n: 1 });
    return 0;
  }
  entry.n += 1;
  return entry.n > limit ? Math.ceil((windowStart + 60_000 - now) / 1000) : 0;
}

export function clientIp(request: Request): string {
  return (
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}
