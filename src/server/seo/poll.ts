/**
 * Everything a poll page puts in its <head> and JSON-LD so search and answer engines can cite it.
 * Owner: Discovery. Used by Interface's poll page:
 *
 *   export async function generateMetadata({ params }) { ... return pollMetadata(view) }
 *   <JsonLd data={pollJsonLd(view)} />            // in the page body, server-rendered
 *
 * Every value comes from PollView, so the page, the JSON-LD and the API say the same thing.
 */
import type { Metadata } from "next";
import type { PollView } from "@/contracts/domain";
import { LICENCE } from "@/contracts/api-v1";
import { count, percent } from "./format";
import { METHODOLOGY_PATH, SITE_NAME, absoluteUrl, siteUrl } from "./site";

/** Title for <title> and social cards: the question itself, which is what people search for. */
export function pollTitle(view: PollView): string {
  return view.question;
}

/** Meta description: the answer-first sentence, cut to ~200 characters at a word boundary. */
export function pollDescription(view: PollView): string {
  const s = view.answerSentence;
  if (s.length <= 200) return s;
  return s.slice(0, 197).replace(/\s+\S*$/, "") + "…";
}

export function pollMetadata(view: PollView): Metadata {
  const url = absoluteUrl(view.path);
  const description = pollDescription(view);
  return {
    title: pollTitle(view),
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      url,
      siteName: SITE_NAME,
      title: view.question,
      description,
      publishedTime: view.publishedAt,
      modifiedTime: view.updatedAt,
      section: view.category.name,
    },
    twitter: { card: "summary_large_image", title: view.question, description },
    robots: { index: true, follow: true, "max-snippet": -1, "max-image-preview": "large" },
    other: {
      // Read by some answer engines as the "as of" for the numbers on the page.
      "article:modified_time": view.updatedAt,
    },
  };
}

type Json = Record<string, unknown>;

const publisher = (): Json => ({
  "@type": "Organization",
  "@id": `${siteUrl()}/#organization`,
  name: SITE_NAME,
  url: siteUrl(),
  logo: absoluteUrl("/brand/goat.svg"),
});

/** The voters as the collective author of each answer's tally. */
const voters = (view: PollView): Json => ({
  "@type": "Organization",
  name: `${SITE_NAME} voters`,
  url: absoluteUrl(view.path),
});

/**
 * schema.org graph for a poll page: QAPage (each listed answer with its vote count), ItemList
 * (the ranking), BreadcrumbList (region > state > poll), plus dates, licence and publisher.
 */
export function pollJsonLd(view: PollView): Json {
  const url = absoluteUrl(view.path);
  const categoryUrl = absoluteUrl(`/${view.category.slug}`);
  const answers = view.board.map((row) => ({
    "@type": "Answer",
    text: row.name,
    upvoteCount: row.people,
    position: row.rank,
    url: `${url}#answer-${row.rank}`,
    dateModified: view.updatedAt,
    author: voters(view),
    description: `${percent(row.share)} of the weighted vote, ${percent(row.headcountShare)} of voters (${count(row.people)} people).`,
  }));

  const question: Json = {
    "@type": "Question",
    "@id": `${url}#question`,
    name: view.question,
    text: view.question,
    answerCount: view.boardSize + view.belowLine.answers,
    datePublished: view.publishedAt,
    dateModified: view.updatedAt,
    author: view.askedBy
      ? { "@type": "Person", name: `@${view.askedBy}` }
      : publisher(),
    abstract: view.answerSentence,
    interactionStatistic: {
      "@type": "InteractionCounter",
      interactionType: "https://schema.org/VoteAction",
      userInteractionCount: view.totals.voters,
    },
  };
  // The leader is the community's current answer, not a final one: polls never close.
  if (answers.length) {
    question.acceptedAnswer = answers[0];
    if (answers.length > 1) question.suggestedAnswer = answers.slice(1);
  }

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "QAPage",
        "@id": `${url}#page`,
        url,
        name: view.question,
        description: view.answerSentence,
        inLanguage: "en",
        datePublished: view.publishedAt,
        dateModified: view.updatedAt,
        isPartOf: { "@type": "WebSite", "@id": `${siteUrl()}/#website`, name: SITE_NAME, url: siteUrl() },
        publisher: publisher(),
        license: LICENCE.url,
        creditText: LICENCE.attribution,
        about: { "@type": "Thing", name: view.category.name, url: categoryUrl },
        citation: absoluteUrl(METHODOLOGY_PATH),
        mainEntity: question,
        breadcrumb: { "@id": `${url}#breadcrumb` },
      },
      {
        "@type": "ItemList",
        "@id": `${url}#ranking`,
        name: `${view.question} Ranked by ${count(view.totals.voters)} voters`,
        itemListOrder: "https://schema.org/ItemListOrderDescending",
        numberOfItems: view.board.length,
        itemListElement: view.board.map((row) => ({
          "@type": "ListItem",
          position: row.rank,
          name: row.name,
          description: `${percent(row.share)} (${count(row.people)} voters)`,
          url: `${url}#answer-${row.rank}`,
        })),
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: SITE_NAME, item: siteUrl() },
          { "@type": "ListItem", position: 2, name: view.category.name, item: categoryUrl },
          { "@type": "ListItem", position: 3, name: view.question, item: url },
        ],
      },
    ],
  };
}

/** Site-wide graph for the root layout: who we are and how to search us. */
export function siteJsonLd(): Json {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteUrl()}/#website`,
        url: siteUrl(),
        name: SITE_NAME,
        description: "Live, crowd-voted rankings for 'greatest of all time' questions, with every vote counted.",
        publisher: { "@id": `${siteUrl()}/#organization` },
        potentialAction: {
          "@type": "SearchAction",
          target: { "@type": "EntryPoint", urlTemplate: `${siteUrl()}/search?q={query}` },
          "query-input": "required name=query",
        },
      },
      publisher(),
    ],
  };
}

/** JSON for a <script type="application/ld+json">, with "<" escaped so text can't close the tag. */
export function serializeJsonLd(data: Json): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
