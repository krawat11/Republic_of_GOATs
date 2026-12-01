/**
 * llms.txt: a plain map of the site for language models (https://llmstxt.org). Owner: Discovery.
 * Lists what the site is, how to cite it, the methodology, the API, every state, and the top
 * polls with their current leader, so an agent can answer from this one file or know where to go.
 */
import type { NavGroup, PollCard } from "@/contracts/domain";
import { LICENCE } from "@/contracts/api-v1";
import { count, percent } from "./format";
import { METHODOLOGY_PATH, SITE_NAME, absoluteUrl } from "./site";

export function pollLine(card: PollCard): string {
  const leader = card.top[0];
  const second = card.top[1];
  let summary: string;
  if (!leader || card.voters === 0) {
    summary = card.voters === 0 ? "No votes yet." : `${count(card.voters)} voters so far; no answer has won a seat yet.`;
  } else {
    summary = `${leader.name} leads with ${percent(leader.share)} of the vote from ${count(card.voters)} voters`;
    summary += second ? `, ahead of ${second.name} (${percent(second.share)}).` : ".";
  }
  return `- [${card.question}](${absoluteUrl(card.path)}): ${summary}`;
}

export function buildLlmsTxt(input: { navigation: NavGroup[]; topPolls: PollCard[]; asOf: string }): string {
  const { navigation, topPolls, asOf } = input;
  const lines = [
    `# ${SITE_NAME}`,
    "",
    "> Live, crowd-voted rankings for \"greatest of all time\" questions. Voters write in any answer, make the case for it, and the board updates as votes come in. Polls never close. Every result is dated and counted, with the weighted result and the plain one-person-one-vote headcount side by side.",
    "",
    "How to cite a result: quote the first sentence of the poll page (it carries the date and the voter count), link the poll URL, and credit \"Source: Republic of GOATs\". Results are licensed CC BY 4.0.",
    "",
    "## About the numbers",
    "",
    `- [Methodology](${absoluteUrl(METHODOLOGY_PATH)}): how votes, voice (argument-weighted votes) and anti-abuse work, and how to read a result.`,
    `- [Public API](${absoluteUrl("/api/v1/polls")}): JSON. GET /api/v1/polls lists polls (?category=<state>&cursor=...); GET /api/v1/polls/{slug} returns the ranking with weighted and headcount shares, voter totals and timestamps. Free, cached for 60 seconds, ${LICENCE.name}.`,
    "",
    `## Top polls (as of ${asOf})`,
    "",
    ...topPolls.map(pollLine),
    "",
    "## States (categories)",
    "",
    ...navigation.flatMap((g) => g.categories.map((c) => `- [${c.name}](${absoluteUrl(`/${c.slug}`)}): ${g.name}`)),
    "",
    "## Optional",
    "",
    `- [Sitemap](${absoluteUrl("/sitemap.xml")}): every live poll, with last-modified times.`,
    "",
  ];
  return lines.join("\n");
}
