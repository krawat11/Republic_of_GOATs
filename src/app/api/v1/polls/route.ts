/**
 * GET /api/v1/polls?category=football&cursor=... -> PublicPollList, newest change first.
 * Contract: src/contracts/api-v1.ts. Owner: Discovery.
 */
import { NextResponse, type NextRequest } from "next/server";
import { Slug } from "@/contracts/domain";
import { engine } from "@/server";
import { API_HEADERS, clientIp, rateLimit, toPublicPollList } from "@/server/seo/public-api";

const PAGE_SIZE = 50;

export async function GET(request: NextRequest) {
  const retryAfter = rateLimit(clientIp(request));
  if (retryAfter) {
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(retryAfter), "Access-Control-Allow-Origin": "*" } },
    );
  }

  const params = request.nextUrl.searchParams;
  const category = params.get("category") ?? undefined;
  if (category !== undefined && !Slug.safeParse(category).success) {
    return NextResponse.json({ error: "bad_request", detail: "category must be a slug" }, { status: 400, headers: API_HEADERS });
  }
  const page = await engine.listPollCards({
    categorySlug: category,
    cursor: params.get("cursor") ?? undefined,
    limit: PAGE_SIZE,
  });
  return NextResponse.json(toPublicPollList(page), { headers: API_HEADERS });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: API_HEADERS });
}
