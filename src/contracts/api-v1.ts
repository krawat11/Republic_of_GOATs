/**
 * Contract 4: the public read API, version 1.
 *
 * Owner: Lead (shape). Built by: Discovery in src/app/api/v1/.
 * FROZEN ONCE SHIPPED: outside sites and AI agents will depend on it. Additive changes only
 * (new optional fields). Anything else is /api/v2.
 *
 *   GET /api/v1/polls/{slug}   -> PublicPoll
 *   GET /api/v1/polls          -> PublicPollList  (?category=football&cursor=...)
 *
 * Cached at the edge for 60 seconds, rate-limited per IP, free, CC BY 4.0.
 * Errors: 404 { error: "not_found" }, 301 to the current slug for an old one, 429 when limited.
 */
import { z } from "zod";
import { IsoTime, Share, Slug } from "./domain";

export const LICENCE = {
  name: "CC BY 4.0",
  url: "https://creativecommons.org/licenses/by/4.0/",
  attribution: "Source: Republic of GOATs",
} as const;

export const PublicResult = z.object({
  rank: z.number().int().min(1),
  name: z.string(),
  /** Weighted share, 0..1. */
  share: Share,
  /** One person, one vote share, 0..1. */
  headcountShare: Share,
  people: z.number().int().min(0),
});
export type PublicResult = z.infer<typeof PublicResult>;

export const PublicPoll = z.object({
  slug: Slug,
  question: z.string(),
  /** Absolute canonical URL of the poll page. */
  url: z.string().url(),
  category: z.object({ slug: Slug, name: z.string() }),
  updatedAt: IsoTime,
  voters: z.number().int().min(0),
  /** Listed answers, ranked by weighted share. */
  results: z.array(PublicResult),
  /** Answers below the board's threshold, combined. */
  otherAnswers: z.object({ count: z.number().int().min(0), share: Share }),
  /** The quotable answer-first sentence, same as on the page. */
  summary: z.string(),
  methodology: z.string().url(),
  licence: z.literal(LICENCE.name),
  licenceUrl: z.literal(LICENCE.url),
  attribution: z.literal(LICENCE.attribution),
});
export type PublicPoll = z.infer<typeof PublicPoll>;

export const PublicPollList = z.object({
  polls: z.array(
    z.object({
      slug: Slug,
      question: z.string(),
      url: z.string().url(),
      voters: z.number().int().min(0),
      leader: z.string().nullable(),
      updatedAt: IsoTime,
    }),
  ),
  nextCursor: z.string().nullable(),
  licence: z.literal(LICENCE.name),
  attribution: z.literal(LICENCE.attribution),
});
export type PublicPollList = z.infer<typeof PublicPollList>;
