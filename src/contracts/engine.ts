/**
 * Contract 2: engine functions.
 *
 * Owner: Lead (shape). Built by: Engine in src/server/engine/. Called by: Interface pages,
 * server actions and Discovery's API routes.
 *
 * Rules every implementation follows:
 * - Server only. Never import an Engine implementation into a client component.
 * - Reads take an optional `viewer` (null/undefined = guest). Writes take an `actor` that the
 *   caller got from `getViewer()` in src/lib/auth. The engine trusts the actor id; it does NOT
 *   read cookies itself, so it can be tested without a request.
 * - A write never throws for a rule the voter can hit (too soon, too short, blocked). It returns
 *   a result union instead, so the UI can show the right copy. Throw only for bugs and outages.
 * - Every vote, switch, second, deletion and merge updates poll_tallies in the SAME transaction
 *   as the raw write. Pages never compute a ranking.
 * - Tunable numbers come from app_settings (see the reference-data migration), not literals.
 *
 * Until Gate C, Interface and Discovery use `fakeEngine` from fixtures/fake-engine.ts, which
 * implements this same interface. Swapping is one line in src/server/index.ts.
 */
import type {
  AnswerOption,
  ArgumentSort,
  ArgumentView,
  AskEligibility,
  CategoryPage,
  Id,
  IsoTime,
  LandingRows,
  MyVote,
  NavGroup,
  NotificationView,
  Page,
  PollCard,
  PollView,
  ProfileView,
  RankHistory,
  ReplyView,
  SearchResults,
  TemplateView,
  Viewer,
} from "./domain";

/** Who is acting. Always derived from the session on the server, never from client input. */
export type Actor = Pick<Viewer, "userId">;

/** Optional per-request signals the engine logs for abuse checks. Hashed by the caller. */
export type RequestSignals = { ipHash?: string; deviceHash?: string; turnstileToken?: string };

/** Why a write was refused. `message` is ready-to-show copy from src/copy. */
export type BlockReason =
  | "signed_out"
  | "poll_not_live"
  | "voting_suspended" // proven fake account
  | "posting_banned" // 3 strikes in 90 days
  | "moderation" // the Clerk or a marshal blocked the text
  | "rate_limited"
  | "bot_check"; // Turnstile failed
export type Blocked = { kind: "blocked"; reason: BlockReason; message: string };

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

export type CastVoteInput = {
  pollSlug: string;
  /** What the person typed. Ignored when `answerId` or `entityId` is given. */
  text: string;
  /** Set after the person picks from "Did you mean" or "Which Ronaldo?". */
  answerId?: Id;
  entityId?: Id;
  /** "Make your case". 80+ characters posts a case, shorter posts a comment. */
  argument?: string;
  /** The voter saw "Did you mean ...?" and chose "No, add mine": create `text` as a new answer
   *  instead of suggesting again. Never skips the ambiguous-alias ("which_one") question. */
  confirmNew?: boolean;
};

export type CastVoteResult =
  | {
      kind: "counted";
      vote: MyVote;
      /** True when this switched an earlier vote. */
      switched: boolean;
      /** Set when `argument` was given and posted. */
      argumentId: Id | null;
    }
  | { kind: "did_you_mean"; options: AnswerOption[] } // near match: "Did you mean Cristiano Ronaldo?"
  | { kind: "which_one"; options: AnswerOption[] } // ambiguous alias, e.g. "Ronaldo"
  | { kind: "too_soon"; retryAt: IsoTime } // one change per poll per 24 hours
  | { kind: "same_answer"; vote: MyVote } // already backing it; nothing changed
  | Blocked;

export type PostArgumentInput = { pollSlug: string; body: string };
export type PostArgumentResult =
  | { kind: "posted"; argument: ArgumentView }
  | { kind: "must_vote_first" } // arguments are for the answer you back
  | { kind: "already_made"; argumentId: Id } // one case per answer per poll
  | Blocked;

export type EditArgumentResult =
  | { kind: "edited"; argument: ArgumentView }
  | { kind: "locked"; lockedAt: IsoTime } // after 15 minutes: add an update note instead
  | { kind: "too_short"; minLength: number } // a case can't be edited below 80 characters
  | { kind: "not_found" }
  | Blocked;

export type SecondResult =
  | {
      kind: "ok";
      /** Visible count after the change. */
      seconds: number;
      /** Whether this viewer's second counts toward voice right now (3-day-old verified voter in the poll). */
      counted: boolean;
      secondedByMe: boolean;
    }
  | { kind: "own_argument" }
  | { kind: "not_found" }
  | Blocked;

export type PostReplyResult = { kind: "posted"; reply: ReplyView } | { kind: "not_found" } | Blocked;

export type SubmitQuestionInput = {
  templateKey: string;
  slotValues: string[];
  categorySlug: string;
  subtopicSlug?: string;
};
export type SubmitQuestionResult =
  | { kind: "live"; poll: PollCard } // approved: it is live now
  | { kind: "duplicate"; existing: PollCard } // "This one already exists, with 3,214 votes"
  | { kind: "under_review"; reason: string } // borderline: a marshal will look
  | { kind: "rejected"; reason: string }
  | { kind: "not_delegate"; votesNeeded: number }
  | { kind: "limit_reached"; retryAt: IsoTime }
  | Blocked;

export type ReportTarget = "poll" | "answer" | "argument" | "reply" | "user";
export type SimpleResult = { kind: "ok" } | { kind: "not_found" } | Blocked;

// ---------------------------------------------------------------------------
// The engine
// ---------------------------------------------------------------------------

export interface Engine {
  // ----- Reads (guests allowed) -----

  /** Null when no live poll has this slug. Check `resolveSlug` first for old slugs. */
  getPollView(slug: string, viewer?: Actor | null): Promise<PollView | null>;
  /** Old slug -> current slug for 301s. Null when unknown. */
  resolveSlug(slug: string): Promise<{ slug: string; path: string } | null>;
  getLandingRows(viewer?: Actor | null): Promise<LandingRows>;
  getNavigation(): Promise<NavGroup[]>;
  getCategoryPage(categorySlug: string, viewer?: Actor | null): Promise<CategoryPage | null>;
  getRankHistory(pollSlug: string): Promise<RankHistory | null>;
  /** Typeahead: up to 5, ranked by text match, NEVER by popularity. */
  suggestAnswers(pollSlug: string, prefix: string): Promise<AnswerOption[]>;
  listArguments(
    pollSlug: string,
    options: { sort: ArgumentSort; answerId?: Id; cursor?: string; limit?: number },
    viewer?: Actor | null,
  ): Promise<Page<ArgumentView>>;
  listReplies(argumentId: Id, options: { cursor?: string }, viewer?: Actor | null): Promise<Page<ReplyView>>;
  getProfile(username: string): Promise<ProfileView | null>;
  /** Questions, answers ("messi" finds polls where Messi is listed) and categories. */
  search(query: string): Promise<SearchResults>;
  listTemplates(): Promise<TemplateView[]>;
  /** Live poll cards for sitemaps and the API, newest change first. */
  listPollCards(options: { cursor?: string; limit?: number; categorySlug?: string }): Promise<Page<PollCard>>;

  // ----- Reads for a signed-in voter -----

  getMyVote(pollSlug: string, actor: Actor): Promise<MyVote | null>;
  getAskEligibility(actor: Actor): Promise<AskEligibility>;
  listNotifications(actor: Actor, options: { cursor?: string }): Promise<Page<NotificationView>>;

  // ----- Writes (signed-in only) -----

  castVote(actor: Actor, input: CastVoteInput, signals?: RequestSignals): Promise<CastVoteResult>;
  postArgument(actor: Actor, input: PostArgumentInput, signals?: RequestSignals): Promise<PostArgumentResult>;
  /** Only within 15 minutes of posting. */
  editArgument(actor: Actor, input: { argumentId: Id; body: string }): Promise<EditArgumentResult>;
  /** After the lock: a dated "Update:" note under the case. Replaces any earlier note. */
  addArgumentUpdate(actor: Actor, input: { argumentId: Id; note: string }): Promise<SimpleResult>;
  /** Its seconds and voice disappear; the vote stays at 1. */
  deleteArgument(actor: Actor, argumentId: Id): Promise<SimpleResult>;
  /** Toggle. Seconding again removes it. */
  secondArgument(actor: Actor, argumentId: Id, signals?: RequestSignals): Promise<SecondResult>;
  postReply(actor: Actor, input: { argumentId: Id; body: string }): Promise<PostReplyResult>;
  likeReply(actor: Actor, replyId: Id): Promise<SimpleResult>;
  /** Community "Same as..." flag on a below-the-line answer. */
  flagSameAs(actor: Actor, input: { answerId: Id; sameAsAnswerId: Id }): Promise<SimpleResult>;
  report(actor: Actor, input: { target: ReportTarget; targetId: Id; reason: string }): Promise<SimpleResult>;
  submitQuestion(actor: Actor, input: SubmitQuestionInput): Promise<SubmitQuestionResult>;
  setFollow(actor: Actor, input: { categorySlug: string; following: boolean }): Promise<SimpleResult>;
  markNotificationsRead(actor: Actor, ids: Id[] | "all"): Promise<SimpleResult>;

  // ----- Pure rules -----

  /** voice = 1 + min(u ^ exponent, cap * N). With the launch settings: 1 + min(sqrt(u), 0.1 * N).
   *  u = eligible seconds on the voter's case for the answer they currently back, N = poll voters.
   *  Must give 2, 6 and 11 for u = 1, 25, 100 when N is large. */
  voice(u: number, N: number): number;
}

/**
 * Jobs the engine exposes for the Clerk's crons (src/inngest). Not called by pages.
 */
export interface EngineJobs {
  /** Rebuild every tally from raw votes and seconds, fix and log any drift. Returns drift found. */
  recomputeTallies(options?: { pollId?: Id }): Promise<{ pollsChecked: number; driftFixed: number }>;
  /** Daily poll_snapshots copy (rank history, biggest movers). */
  writeSnapshots(date: string): Promise<{ polls: number }>;
  /** Apply a merge the Clerk or a marshal approved. Votes, cases and voice move to `intoAnswerId`. */
  mergeAnswers(input: {
    fromAnswerId: Id;
    intoAnswerId: Id;
    actor: { kind: "human"; userId: Id } | { kind: "clerk"; aiRunId: Id };
    reason: string;
  }): Promise<SimpleResult>;
  unmergeAnswer(input: { answerId: Id; actorUserId: Id; reason: string }): Promise<SimpleResult>;
  /** Publish an approved Daily Ballot candidate as a live house poll. */
  publishBallotCandidate(candidateId: Id): Promise<{ kind: "published"; poll: PollCard } | { kind: "not_found" }>;
}
