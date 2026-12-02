/**
 * Contract 7: the Rulebook text. Discovery owns src/copy/ and writes the final words; this first
 * draft comes from the approved Almanac render. The Rulebook pop-up AND the crawlable HTML both
 * read this file, so they can never drift apart. Keep it to about two minutes of reading.
 */
export type RulebookArticle = {
  title: string;
  body: string;
  /** Show the voice formula and table under this article. */
  showFormula?: boolean;
};

export const rulebook = {
  title: "The Rulebook",
  subtitle: "Everything about voting, in about two minutes.",
  firstSignUpBanner: (voterNumber: string) =>
    `Welcome, Voter #${voterNumber}. Here's how the game works. This shows once; the Rulebook link at the top keeps it handy.`,
  closeButton: "Got it",
  closeButtonFirstSignUp: "Got it, take me to my vote",
  footer: "Questions? Read the full methodology.",
  articles: [
    {
      title: "One voter, one vote",
      body: "You get one vote in every poll. Change it whenever you like. Polls never close, so the result keeps moving with the people.",
    },
    {
      title: "Write in any answer",
      body: "Type your pick. It joins the board once it has 2% of the weighted vote and 5 people behind it (3 people in polls under 50 voters). It drops off after 7 days below 1.5%.",
    },
    {
      title: "Make your case",
      body: "Add an argument of 80+ characters. One argument per answer, per poll. You can edit it for 15 minutes, then it locks.",
    },
    {
      title: "Second the best arguments",
      body: "Seconds are free and unlimited, and you can second an argument for any side. You can't second yourself. A second counts once the person has voted in that poll and their account is verified and 3+ days old.",
    },
    {
      title: "Good arguments earn voice",
      body: "Every vote starts at 1. Seconds on your argument add voice to your vote, with diminishing returns:",
      showFormula: true,
    },
    {
      title: "Switching sides",
      body: "Switch answers and your old argument stays up, tagged with your new pick. Its voice pauses until you switch back. Nothing is lost. You can switch once every 24 hours.",
    },
    {
      title: "Two ways to read a result",
      body: "Every board shows the weighted result and the plain headcount, one person one vote. If they disagree on first place, both are shown.",
    },
    {
      title: "Asking questions",
      body: "After 5 votes you become a delegate and can table motions from the question templates. The Clerk checks each one before it goes live.",
    },
    {
      title: "House rules",
      body: "No real-world politics, no abuse, no fake or duplicate accounts. Breaking them earns strikes, then voting rights suspended. The Speaker and marshals have the final word.",
    },
  ] satisfies RulebookArticle[],
  formula: {
    text: "voice = 1 + min(√u, 0.1 × N)",
    legend:
      "u = eligible seconds on your argument · N = voters in the poll. The cap means nobody's vote is ever worth more than a tenth of the poll.",
    table: [
      { seconds: 1, voice: 2 },
      { seconds: 25, voice: 6 },
      { seconds: 100, voice: 11 },
      { seconds: 1000, voice: 33 },
    ],
  },
} as const;
