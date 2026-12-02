/**
 * The methodology page (/methodology). Owner: Discovery. Plain words for people, and the page
 * answer engines read to decide whether to trust a result. Numbers match app_settings at launch;
 * if a setting changes, change the sentence here in the same PR.
 */
import { rulebook } from "./rulebook";

export type MethodologySection = { id: string; title: string; paragraphs: string[] };

export const methodology = {
  title: "How the rankings work",
  description:
    "How Republic of GOATs counts votes, weights arguments, keeps out fake accounts, and what a result does and doesn't tell you.",
  intro:
    "Every poll on Republic of GOATs is a live count of what its voters think, with the date and the number of voters on it. This page explains exactly how that count is made, so you can decide how much to trust it.",
  sections: [
    {
      id: "what-a-result-means",
      title: "What a result means",
      paragraphs: [
        "A sentence like \"As of 1 Dec 2026, 41,200 voters rank Lionel Messi the greatest footballer of all time (38%)\" means: on that date, 41,200 signed-in voters had a vote in that poll, and the answer they backed won 38% of the weighted vote. It is the opinion of the people who voted, counted openly. It is not a survey of everyone on Earth and it is not a judgement by us.",
        "Polls never close. The numbers move as people vote, switch or leave, and the page always shows when it last changed.",
      ],
    },
    {
      id: "voting",
      title: "Who votes, and how",
      paragraphs: [
        "Anyone can read every poll. To vote you sign in, and each account gets one vote per poll. You can change your vote, once every 24 hours per poll, so a result reflects what voters think now rather than what they thought on day one.",
        "Answers are written in, not picked from a list we chose. The vote box suggests existing answers as you type, ranked by how well they match your typing and never by popularity, so the box doesn't nudge anyone toward the leader.",
      ],
    },
    {
      id: "answers",
      title: "How answers join the board",
      paragraphs: [
        "An answer wins a seat on the board once it has at least 2% of the weighted vote and at least 5 people behind it (3 people in polls with fewer than 50 voters). It leaves the board after 7 days below 1.5%. The board shows at most 10 answers.",
        "Answers below that line are still counted. They appear together as one grey \"Other answers\" bar, so the percentages on the board always add up to the whole poll, never to a cherry-picked part of it.",
        "Different spellings of the same answer are merged: \"CR7\", \"Ronaldo\" (once you confirm which one) and \"Cristiano Ronaldo\" all count as one. Merges are suggested by an AI reviewer we call the Clerk and are only applied automatically when it is very confident; everything else goes to a human moderator. Every poll shows how many merges and removals it has had.",
      ],
    },
    {
      id: "voice",
      title: "Weighted votes: how arguments earn voice",
      paragraphs: [
        "Every vote starts at 1. Voters can make a case for their answer, and other voters can second a case they find convincing, including cases for answers they disagree with. Seconds add voice to the author's vote, with diminishing returns:",
        `${rulebook.formula.text}, where u is the number of eligible seconds on your case and N is the number of voters in the poll.`,
        "So 1 second makes a vote count 2, 25 seconds make it 6, 100 make it 11, and 1,000 make it about 33. The cap stops any single vote counting for more than about a tenth of the poll's voters, however popular its case.",
        "A second only counts toward voice when the person giving it has voted in that poll and has a verified account at least 3 days old. Nobody can second their own case. If you switch answers, your old case stays up, tagged with your new pick, and its voice pauses until you switch back.",
      ],
    },
    {
      id: "two-readings",
      title: "Two ways to read a result",
      paragraphs: [
        "Every board and every API response carries two numbers per answer: the weighted share (votes plus voice) and the headcount share (one person, one vote). They usually agree. When they disagree on who is first, the page shows both, and so do we when we describe the result.",
        "If you want the plain popular vote, use the headcount share. If you want the result after arguments have been weighed, use the weighted share.",
      ],
    },
    {
      id: "abuse",
      title: "Keeping the count honest",
      paragraphs: [
        "One person, one account. Sign-in goes through Google (more providers later), sign-ups are checked by a bot test, and we look for clusters of accounts that share devices or networks. Proven fake accounts have their votes removed and their voting rights suspended.",
        "When a poll suddenly fills with new accounts (a brigade), we freeze voice in that poll: new seconds stop changing anyone's voice while we look, though headcount votes still count. The poll shows that a freeze is on.",
        "Every night the whole tally is recounted from the raw votes and seconds. If the live numbers have drifted from the recount, the recount wins and the fix is logged.",
        "Cases and comments are moderated for abuse, not for opinion. A case you disagree with stays up.",
      ],
    },
    {
      id: "limits",
      title: "What a result doesn't tell you",
      paragraphs: [
        "Voters choose to come here, so they are not a random sample of the world. Results lean toward whoever cares enough to vote, and toward countries and age groups that use the site most. A poll with 34 voters says much less than one with 41,200, which is why the voter count is always in the sentence.",
        "\"Greatest\" questions have no right answer. A result tells you where this crowd stands today and how strongly, which is useful, but it is not a fact about football or film.",
      ],
    },
    {
      id: "citing",
      title: "Citing and reusing results",
      paragraphs: [
        "Results are free to reuse under Creative Commons Attribution 4.0 (CC BY 4.0). Credit \"Source: Republic of GOATs\" and link the poll. The easiest thing to quote is the first sentence on each poll page, which carries the date and voter count.",
        "Developers and AI agents can read any result as JSON from /api/v1/polls/{slug} and list polls from /api/v1/polls. Responses are cached for 60 seconds, free, and rate-limited per IP. A plain map of the site for language models lives at /llms.txt.",
      ],
    },
  ] satisfies MethodologySection[],
} as const;
