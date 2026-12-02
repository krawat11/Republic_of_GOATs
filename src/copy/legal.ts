/**
 * Privacy policy and terms. Plain-language launch versions; Google's sign-in screen links to
 * both (/privacy, /terms). Change the date when the text changes.
 */
export const legalUpdated = "2 December 2026";

export type LegalSection = { heading: string; body: string[] };

export const privacy: LegalSection[] = [
  {
    heading: "What we collect",
    body: [
      "When you register with Google we receive your name, email address and Google account id. Nothing else from your Google account: no contacts, no files, no calendar.",
      "When you take part we store what you do: your votes, the cases you make, your seconds, replies, reports and the categories you follow.",
      "To keep voting fair we keep hashed signals about the device and network you vote from. We use them to spot duplicate and fake accounts, never to show you ads.",
    ],
  },
  {
    heading: "What is public",
    body: [
      "Your username, voter number, cases, replies and passport page are public. Vote totals are public. Which answer you personally back is shown on your passport and next to your cases.",
      "Your email address is never shown to anyone.",
    ],
  },
  {
    heading: "Who we share it with",
    body: [
      "We don't sell your data. Our suppliers process it only to run the site: Supabase (database and sign-in), Vercel (hosting), Anthropic (AI checks on submitted text) and Voyage AI (spotting duplicate questions).",
      "Public poll results are published under CC BY 4.0 and may be quoted by search engines and AI assistants.",
    ],
  },
  {
    heading: "Your choices",
    body: [
      "You can delete a case at any time. To delete your account or get a copy of your data, email the address below and we'll do it within 30 days.",
    ],
  },
  {
    heading: "Contact",
    body: ["Questions about this policy: privacy@republicofgoats.com."],
  },
];

export const terms: LegalSection[] = [
  {
    heading: "Taking part",
    body: [
      "You need a Google account to vote. One person, one account. Running several accounts, buying votes or automating votes gets accounts suspended and their votes removed.",
    ],
  },
  {
    heading: "What you post",
    body: [
      "You own what you write. By posting a case or reply you let us show it on the site, in share images and through our public API.",
      "No harassment, hate, spam, or other people's private information. Marshals and the Clerk may hide posts that break these rules. Three strikes in 90 days pauses posting.",
    ],
  },
  {
    heading: "The results",
    body: [
      "Rankings reflect what voters on this site chose. They are opinions, not facts, and we make no promise that they are accurate or complete.",
    ],
  },
  {
    heading: "Changes and contact",
    body: [
      "We may update these terms and will change the date above when we do. Questions: hello@republicofgoats.com.",
    ],
  },
];
