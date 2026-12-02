/**
 * Contract 7: the lexicon. Republic words go on identity moments (sign-up, passport, results,
 * share cards). Buttons and actions stay plain: Vote, Search, Ask.
 *
 * People are "voters". NEVER "citizens" (a test fails the build if the word appears in src/copy).
 */
export const lexicon = {
  person: { one: "voter", many: "voters" },
  guest: "visitor",
  signUp: "Register to vote",
  signIn: "Sign in",
  profile: "passport",
  stamp: "stamp",
  group: "region",
  category: "state",
  subtopic: "district",
  starPoll: "landmark poll",
  nichePoll: "local poll",
  listedAnswer: "won a seat",
  belowLine: "in the lobby",
  leader: "holds the chair",
  argument: "case",
  upvote: { verb: "second", noun: "second", many: "seconds" },
  power: "voice",
  verifiedAuthor: "delegate",
  question: "motion",
  ai: "the Clerk",
  dailyQuestions: "the Daily Ballot",
  owner: "the Speaker",
  moderators: "marshals",
  suspension: "voting rights suspended",
  transparency: "the public record",
  leaderboard: "Hall of GOATs",
  monthlyStats: "the Census",
} as const;

export const tagline = "The people decide who's greatest.";
export const supportingLines = ["Settle it by vote.", "Your vote is the ranking.", "One voter, one vote, every argument."];
