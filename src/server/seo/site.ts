/**
 * Site identity for crawlers, answer engines and the public API. Owner: Discovery.
 */
import { publicEnv } from "@/lib/env";

export const SITE_NAME = "Republic of GOATs";
export const METHODOLOGY_PATH = "/methodology";

/** Base URL without a trailing slash, e.g. "https://republicofgoats.com". */
export function siteUrl(): string {
  return publicEnv.siteUrl.replace(/\/+$/, "");
}

/** "/football/x" -> "https://republicofgoats.com/football/x" */
export function absoluteUrl(path: string): string {
  return siteUrl() + (path.startsWith("/") ? path : `/${path}`);
}

/** Crawlers that may read everything. Blocking them is the default on many hosts; we do the opposite. */
export const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Googlebot",
  "Bingbot",
  "Applebot",
  "Applebot-Extended",
  "DuckAssistBot",
  "Amazonbot",
  "meta-externalagent",
  "MistralAI-User",
  "CCBot",
] as const;
