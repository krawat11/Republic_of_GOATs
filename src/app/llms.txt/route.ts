/**
 * GET /llms.txt. Owner: Discovery. Content: src/server/seo/llms.ts.
 */
import { cacheLife } from "next/cache";
import { engine } from "@/server";
import { longDate } from "@/server/seo/format";
import { buildLlmsTxt } from "@/server/seo/llms";

const TOP = 50;

async function llmsTxt(): Promise<string> {
  "use cache";
  cacheLife("hours");
  const [navigation, page] = await Promise.all([engine.getNavigation(), engine.listPollCards({ limit: 1000 })]);
  const topPolls = [...page.items].sort((a, b) => b.voters - a.voters).slice(0, TOP);
  return buildLlmsTxt({ navigation, topPolls, asOf: longDate(new Date().toISOString()) });
}

export async function GET() {
  return new Response(await llmsTxt(), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
