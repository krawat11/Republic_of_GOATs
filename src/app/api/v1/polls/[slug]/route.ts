/**
 * GET /api/v1/polls/{slug} -> PublicPoll. Contract: src/contracts/api-v1.ts. Owner: Discovery.
 * 404 { error: "not_found" }, 301 to the current slug for an old one, 429 when limited.
 */
import { NextResponse, type NextRequest } from "next/server";
import { engine } from "@/server";
import { API_HEADERS, clientIp, rateLimit, toPublicPoll } from "@/server/seo/public-api";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/v1/polls/[slug]">) {
  const retryAfter = rateLimit(clientIp(request));
  if (retryAfter) {
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(retryAfter), "Access-Control-Allow-Origin": "*" } },
    );
  }

  const { slug } = await ctx.params;
  const view = await engine.getPollView(slug);
  if (view) return NextResponse.json(toPublicPoll(view), { headers: API_HEADERS });

  const moved = await engine.resolveSlug(slug);
  if (moved && moved.slug !== slug) {
    const to = new URL(`/api/v1/polls/${moved.slug}`, request.url);
    return NextResponse.redirect(to, { status: 301, headers: { "Cache-Control": API_HEADERS["Cache-Control"] } });
  }
  return NextResponse.json({ error: "not_found" }, { status: 404, headers: API_HEADERS });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: API_HEADERS });
}
