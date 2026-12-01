/**
 * Contract: the shapes every stream passes around.
 *
 * Owner: Lead. Frozen at Gate A. Change only through a contract PR from the Lead.
 *
 * Engine returns these, Interface renders them, Discovery serialises them, fixtures/ is typed
 * against them. They are zod schemas so fixtures and API responses can be checked at runtime;
 * the TypeScript types are inferred from them.
 *
 * Vocabulary: people are "voters" (never "citizens"). In the database an upvote on an argument
 * is an `argument_upvote`; everywhere a person can see it, it is a "second".
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

export const Id = z.string().uuid();
export type Id = z.infer<typeof Id>;

/** ISO 8601 timestamp, always UTC, e.g. "2026-12-01T12:00:00.000Z". */
export const IsoTime = z.string().datetime({ offset: true });
export type IsoTime = z.infer<typeof IsoTime>;

/** Calendar date, e.g. "2026-12-01". */
export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export type IsoDate = z.infer<typeof IsoDate>;

export const Slug = z.string().regex(/^[a-z0-9-]+$/);
export type Slug = z.infer<typeof Slug>;

/** 0..1. Render as a percentage with one decimal under 10%, none above. */
export const Share = z.number().min(0).max(1);

export const Username = z.string().regex(/^[a-z0-9_]{3,24}$/);

export const Role = z.enum(["voter", "moderator", "owner"]);
export type Role = z.infer<typeof Role>;

export const Tier = z.enum(["star", "niche"]);
export type Tier = z.infer<typeof Tier>;

/** Opaque pagination cursor. Pass back exactly what you were given. */
export const Cursor = z.string().min(1);

export const page = <T extends z.ZodTypeAny>(item: T) =>
  z.object({ items: z.array(item), nextCursor: Cursor.nullable() });
export type Page<T> = { items: T[]; nextCursor: string | null };

// ---------------------------------------------------------------------------
// Places: group (region) > category (state) > subtopic (district)
// ---------------------------------------------------------------------------

export const CategoryRef = z.object({
  slug: Slug,
  name: z.string(),
  groupSlug: Slug,
});
export type CategoryRef = z.infer<typeof CategoryRef>;

export const SubtopicRef = z.object({ slug: Slug, name: z.string() });
export type SubtopicRef = z.infer<typeof SubtopicRef>;

export const NavGroup = z.object({
  slug: Slug,
  name: z.string(),
  categories: z.array(CategoryRef),
});
export type NavGroup = z.infer<typeof NavGroup>;

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

/** One listed answer on a poll's board. Ranked by weighted share. */
export const BoardRow = z.object({
  answerId: Id,
  name: z.string(),
  rank: z.number().int().min(1),
  /** People backing this answer (headcount). */
  people: z.number().int().min(0),
  /** Sum of those people's voice. */
  weighted: z.number().min(0),
  /** weighted / poll weighted total. */
  share: Share,
  /** people / poll voters. The "one person, one vote" view. */
  headcountShare: Share,
});
export type BoardRow = z.infer<typeof BoardRow>;

/** Answers below the line ("in the lobby"): counted, but no percentage per answer. */
export const BelowLine = z.object({
  /** How many answers are in the running but not on the board. */
  answers: z.number().int().min(0),
  /** Their combined weighted share, shown as one grey "Other answers" bar. */
  share: Share,
  /** Their names, most people first, for the expandable "14 more answers in the running" row.
   *  Never with percentages. Capped at 50; `answers` is the full count. */
  names: z.array(z.string()).max(50),
});
export type BelowLine = z.infer<typeof BelowLine>;

export const PollBadge = z.enum(["neck_and_neck", "new_number_one", "daily"]);
export type PollBadge = z.infer<typeof PollBadge>;

// ---------------------------------------------------------------------------
// Polls
// ---------------------------------------------------------------------------

/** Everything a card in a grid needs. */
export const PollCard = z.object({
  slug: Slug,
  /** Canonical path, e.g. "/football/greatest-footballer-of-all-time". */
  path: z.string().startsWith("/"),
  question: z.string(),
  category: CategoryRef,
  tier: Tier,
  isDaily: z.boolean(),
  /** Up to 3 listed answers. Empty when nothing has won a seat yet. */
  top: z.array(BoardRow).max(3),
  /** Total answers in the running (listed + below the line). Used for "4 answers in the running". */
  answersInRunning: z.number().int().min(0),
  voters: z.number().int().min(0),
  arguments: z.number().int().min(0),
  badge: PollBadge.nullable(),
  updatedAt: IsoTime,
});
export type PollCard = z.infer<typeof PollCard>;

/** The poll page. No page ever computes a ranking: it reads this. */
export const PollView = z.object({
  id: Id,
  slug: Slug,
  path: z.string().startsWith("/"),
  question: z.string(),
  category: CategoryRef,
  subtopic: SubtopicRef.nullable(),
  /** "Best football film" lives in Movies and is tagged Football. */
  secondaryCategory: CategoryRef.nullable(),
  tier: Tier,
  /** Username for "Asked by @name". Null for house polls and seeds. */
  askedBy: Username.nullable(),
  isDaily: z.boolean(),
  totals: z.object({
    voters: z.number().int().min(0),
    weighted: z.number().min(0),
    arguments: z.number().int().min(0),
  }),
  /** Listed answers, ranked by weighted share. At most `boardLength` (10); `boardSize` says how many exist. */
  board: z.array(BoardRow),
  boardSize: z.number().int().min(0),
  belowLine: BelowLine,
  /** Transparency: shown as a small line on the poll ("3 merges, 1 removal"). */
  record: z.object({ merged: z.number().int().min(0), removed: z.number().int().min(0) }),
  /** Brigade freeze: voice changes are paused, headcount still counts. */
  powerFrozenUntil: IsoTime.nullable(),
  publishedAt: IsoTime,
  updatedAt: IsoTime,
  /** The quotable line: "As of 1 Dec 2026, 41,200 voters rank Lionel Messi ... (38%), ahead of ...". */
  answerSentence: z.string(),
});
export type PollView = z.infer<typeof PollView>;

/** A suggestion in the vote box typeahead, or an option in "Did you mean" / "Which Ronaldo?". */
export const AnswerOption = z.object({
  /** Null when the option is a library entity not yet answered in this poll. */
  answerId: Id.nullable(),
  entityId: Id.nullable(),
  name: z.string(),
  /** Disambiguation hint, e.g. "Portugal, b. 1985" for "Which Ronaldo?". */
  hint: z.string().nullable(),
  source: z.enum(["poll", "library"]),
});
export type AnswerOption = z.infer<typeof AnswerOption>;

/** The signed-in voter's vote in one poll. */
export const MyVote = z.object({
  answerId: Id,
  name: z.string(),
  /** This voter's voice in this poll, e.g. 4.2. Starts at 1. */
  voice: z.number().min(1),
  /** Whether the answer is on the board. */
  listed: z.boolean(),
  /** Roughly how many more people it needs to join the board. Null when listed. */
  votesToBoard: z.number().int().min(0).nullable(),
  /** Earliest time the vote can be changed again (24-hour rule). Null = can change now. */
  canChangeAt: IsoTime.nullable(),
  castAt: IsoTime,
});
export type MyVote = z.infer<typeof MyVote>;

export const RankHistory = z.object({
  pollSlug: Slug,
  /** Top 5 answers today, each with its daily share. */
  series: z.array(
    z.object({
      answerId: Id,
      name: z.string(),
      points: z.array(z.object({ date: IsoDate, share: Share, rank: z.number().int().min(1).nullable() })),
    }),
  ),
});
export type RankHistory = z.infer<typeof RankHistory>;

// ---------------------------------------------------------------------------
// Arguments ("cases"), seconds and replies
// ---------------------------------------------------------------------------

export const AuthorRef = z.object({
  username: Username,
  voterNumber: z.number().int().min(1),
});
export type AuthorRef = z.infer<typeof AuthorRef>;

export const AnswerRef = z.object({ answerId: Id, name: z.string() });
export type AnswerRef = z.infer<typeof AnswerRef>;

export const ArgumentView = z.object({
  id: Id,
  pollSlug: Slug,
  author: AuthorRef,
  /** The answer this case argues for (the coloured chip). */
  answer: AnswerRef,
  /** Set when the author now backs something else: "Later switched to Messi". Its voice is paused. */
  switchedTo: AnswerRef.nullable(),
  /** "case" earns seconds and voice; "comment" is shorter than 80 characters and never does. */
  kind: z.enum(["case", "comment"]),
  body: z.string(),
  updateNote: z.string().nullable(),
  updateNoteAt: IsoTime.nullable(),
  /** Visible count: every second, eligible or not. */
  seconds: z.number().int().min(0),
  /** The author's voice in this poll right now, e.g. 4.2 shown as "×4.2". */
  authorVoice: z.number().min(1),
  replyCount: z.number().int().min(0),
  createdAt: IsoTime,
  /** Body can be edited until this time (15 minutes). */
  editableUntil: IsoTime,
  /** Viewer-specific. False for guests. */
  secondedByMe: z.boolean(),
  isMine: z.boolean(),
});
export type ArgumentView = z.infer<typeof ArgumentView>;

export const ReplyView = z.object({
  id: Id,
  argumentId: Id,
  author: AuthorRef,
  body: z.string(),
  likes: z.number().int().min(0),
  likedByMe: z.boolean(),
  createdAt: IsoTime,
});
export type ReplyView = z.infer<typeof ReplyView>;

export const ArgumentSort = z.enum(["top", "new", "other_side"]);
export type ArgumentSort = z.infer<typeof ArgumentSort>;

// ---------------------------------------------------------------------------
// Landing, categories, search
// ---------------------------------------------------------------------------

export const LandingRows = z.object({
  /** Today's two from the Clerk (the Daily Ballot). */
  daily: z.array(PollCard).max(2),
  neckAndNeck: z.array(PollCard),
  trending: z.array(PollCard),
  movers: z.array(PollCard),
  mostVoted: z.array(PollCard),
  /** Signed-in only. Absent for guests. */
  forYou: z.array(PollCard).optional(),
});
export type LandingRows = z.infer<typeof LandingRows>;

export const CategoryPage = z.object({
  category: CategoryRef.extend({ description: z.string().nullable(), groupName: z.string() }),
  totals: z.object({ voters: z.number().int().min(0), polls: z.number().int().min(0) }),
  /** Landmark polls, 3 to 6. */
  stars: z.array(PollCard).max(6),
  /** One shelf per subtopic, sorted by recent activity. */
  shelves: z.array(z.object({ subtopic: SubtopicRef, polls: z.array(PollCard) })),
  /** Viewer-specific. False for guests. */
  following: z.boolean(),
});
export type CategoryPage = z.infer<typeof CategoryPage>;

export const SearchResults = z.object({
  query: z.string(),
  polls: z.array(PollCard),
  categories: z.array(CategoryRef),
  /** When nothing matches: "Ask this question", pre-filled into the closest template. */
  askSuggestion: z
    .object({ templateKey: Slug, slotValues: z.array(z.string()), question: z.string() })
    .nullable(),
});
export type SearchResults = z.infer<typeof SearchResults>;

// ---------------------------------------------------------------------------
// People: the viewer and passports
// ---------------------------------------------------------------------------

/** The signed-in person, as the app sees them. Null = guest ("visitor"). */
export const Viewer = z.object({
  userId: Id,
  username: Username,
  displayName: z.string().nullable(),
  voterNumber: z.number().int().min(1),
  role: Role,
  emailVerified: z.boolean(),
  /** Null = show the Rulebook pop-up once, at the end of first sign-up. */
  rulebookSeenAt: IsoTime.nullable(),
  createdAt: IsoTime,
});
export type Viewer = z.infer<typeof Viewer>;

export const Stamp = z.object({
  categorySlug: Slug,
  categoryName: z.string(),
  firstVoteAt: IsoTime,
});
export type Stamp = z.infer<typeof Stamp>;

/** The public passport (profile). Never lists which answers someone voted for. */
export const ProfileView = z.object({
  username: Username,
  displayName: z.string().nullable(),
  voterNumber: z.number().int().min(1),
  joinedAt: IsoTime,
  role: Role,
  isFoundingVoter: z.boolean(),
  stats: z.object({
    votes: z.number().int().min(0),
    pollsAsked: z.number().int().min(0),
    secondsReceived: z.number().int().min(0),
    votersOnMyPolls: z.number().int().min(0),
  }),
  bestArgument: ArgumentView.extend({ pollQuestion: z.string(), pollPath: z.string() }).nullable(),
  stamps: z.array(Stamp),
  /** "Voting rights suspended until ..." shown on the passport. */
  suspendedUntil: IsoTime.nullable(),
});
export type ProfileView = z.infer<typeof ProfileView>;

// ---------------------------------------------------------------------------
// Asking (the question maker)
// ---------------------------------------------------------------------------

export const TemplateView = z.object({
  key: Slug,
  /** "Who is the greatest {0} of all time?" */
  pattern: z.string(),
  slots: z.array(
    z.object({ label: z.string(), min: z.number().int(), max: z.number().int(), example: z.string() }),
  ),
  example: z.string().nullable(),
});
export type TemplateView = z.infer<typeof TemplateView>;

export const AskEligibility = z.object({
  /** Delegate = verified email + voted in 5 polls. */
  isDelegate: z.boolean(),
  /** "Vote in 2 more polls to unlock asking". 0 once a delegate. */
  votesNeeded: z.number().int().min(0),
  dailyLimit: z.number().int().min(0),
  remainingToday: z.number().int().min(0),
});
export type AskEligibility = z.infer<typeof AskEligibility>;

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export const NotificationKind = z.enum([
  "seconds_received", // "Your case got 12 seconds. Your voice now counts x4.5"
  "answer_won_seat", // your pick joined the board
  "answer_overtaken", // "Messi just overtook your pick" (weekly max per poll)
  "poll_milestone", // your motion passed 100 / 1,000 / 10,000 voters
  "question_reviewed", // your motion went live, was a duplicate, or was rejected
  "strike", // a case was removed
]);
export type NotificationKind = z.infer<typeof NotificationKind>;

export const NotificationView = z.object({
  id: Id,
  kind: NotificationKind,
  text: z.string(),
  path: z.string().nullable(),
  readAt: IsoTime.nullable(),
  createdAt: IsoTime,
});
export type NotificationView = z.infer<typeof NotificationView>;
