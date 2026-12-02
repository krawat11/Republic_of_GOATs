/**
 * robots.txt: open to search and AI crawlers. Many hosts block AI bots by default; we name them
 * and let them in, because the goal is to be the source assistants cite. Owner: Discovery.
 */
import type { MetadataRoute } from "next";
import { AI_CRAWLERS, absoluteUrl, siteUrl } from "@/server/seo/site";

const PRIVATE = ["/auth/", "/admin/", "/api/"];
const OPEN = ["/", "/api/v1/", "/llms.txt"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: [...AI_CRAWLERS], allow: OPEN, disallow: PRIVATE },
      { userAgent: "*", allow: OPEN, disallow: PRIVATE },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: siteUrl(),
  };
}
