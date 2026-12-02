/**
 * sitemap.xml: home, methodology, every state (category) and every live poll, with lastmod from
 * the poll's last change. Refreshed hourly. Owner: Discovery.
 */
import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { engine } from "@/server";
import { METHODOLOGY_PATH, absoluteUrl } from "@/server/seo/site";

/** Sitemaps cap at 50,000 URLs. Past that, split with generateSitemaps. */
const MAX_POLLS = 49_000;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");

  const [navigation, polls] = await Promise.all([engine.getNavigation(), allPolls()]);
  const newest = polls.reduce((max, p) => (p.updatedAt > max ? p.updatedAt : max), "1970-01-01T00:00:00.000Z");
  const lastByCategory = new Map<string, string>();
  for (const p of polls) {
    const prev = lastByCategory.get(p.category.slug);
    if (!prev || p.updatedAt > prev) lastByCategory.set(p.category.slug, p.updatedAt);
  }

  return [
    { url: absoluteUrl("/"), lastModified: newest, changeFrequency: "hourly", priority: 1 },
    { url: absoluteUrl(METHODOLOGY_PATH), changeFrequency: "monthly", priority: 0.6 },
    ...navigation.flatMap((g) =>
      g.categories.map((c) => ({
        url: absoluteUrl(`/${c.slug}`),
        lastModified: lastByCategory.get(c.slug),
        changeFrequency: "daily" as const,
        priority: 0.7,
      })),
    ),
    ...polls.map((p) => ({
      url: absoluteUrl(p.path),
      lastModified: p.updatedAt,
      changeFrequency: "hourly" as const,
      priority: p.tier === "star" ? 0.9 : 0.8,
    })),
  ];
}

async function allPolls() {
  const out = [];
  let cursor: string | undefined;
  do {
    const page = await engine.listPollCards({ cursor, limit: 1000 });
    out.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor && out.length < MAX_POLLS);
  return out;
}
