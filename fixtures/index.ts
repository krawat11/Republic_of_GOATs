/**
 * Contract 6: fixtures. Fake data typed against src/contracts, so Interface and Discovery can
 * build every page before the engine exists. Owner: Lead.
 *
 * Each file is parsed with the contract's zod schema when imported, so a fixture that drifts from
 * the contract fails loudly (and `npm test` fails in CI).
 *
 * The cast of characters:
 *   pollBig    "Who is the greatest footballer of all time?"  41,200 voters, 6 on the board, 14 below the line
 *   pollSmall  "Who is the greatest centre-back of all time?"    34 voters (the under-50 rule), viewer's pick in the lobby
 *   pollEmpty  "What is the best football kit design of all time?" 0 voters
 *   landing, categoryFootball, profile (a passport), viewer (signed in / first sign-up / owner),
 *   navigation (10 groups, 20 states), templates (the 11 question templates), searchMessi
 */
import { z } from "zod";
import {
  AnswerOption,
  ArgumentView,
  CategoryPage,
  LandingRows,
  MyVote,
  NavGroup,
  PollView,
  ProfileView,
  RankHistory,
  ReplyView,
  SearchResults,
  TemplateView,
  Viewer,
} from "@/contracts/domain";

import landingJson from "./landing.json";
import pollBigJson from "./poll-big.json";
import pollSmallJson from "./poll-small.json";
import pollEmptyJson from "./poll-empty.json";
import categoryFootballJson from "./category-football.json";
import profileJson from "./profile.json";
import viewerJson from "./viewer.json";
import navigationJson from "./navigation.json";
import templatesJson from "./templates.json";
import searchMessiJson from "./search-messi.json";

export const PollFixture = z.object({
  view: PollView,
  arguments: z.array(ArgumentView),
  replies: z.array(ReplyView).optional(),
  history: RankHistory.optional(),
  /** The signed-in viewer's vote in this poll, for "Your vote" states. */
  myVote: MyVote.optional(),
  options: z.object({ typeahead: z.array(AnswerOption), whichOne: z.array(AnswerOption) }).optional(),
});
export type PollFixture = z.infer<typeof PollFixture>;

export const fixtures = {
  landing: LandingRows.parse(landingJson),
  pollBig: PollFixture.parse(pollBigJson),
  pollSmall: PollFixture.parse(pollSmallJson),
  pollEmpty: PollFixture.parse(pollEmptyJson),
  categoryFootball: CategoryPage.parse(categoryFootballJson),
  profile: ProfileView.parse(profileJson),
  viewer: z.object({ signedIn: Viewer, firstSignUp: Viewer, owner: Viewer }).parse(viewerJson),
  navigation: z.array(NavGroup).parse(navigationJson),
  templates: z.array(TemplateView).parse(templatesJson),
  searchMessi: SearchResults.parse(searchMessiJson),
};

export const pollFixtures: PollFixture[] = [fixtures.pollBig, fixtures.pollSmall, fixtures.pollEmpty];
