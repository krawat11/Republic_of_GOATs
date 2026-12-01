/**
 * Contract 3b: background events and crons (Inngest).
 *
 * Owner: Lead (shape). Engine SENDS events after its transaction commits; Clerk HANDLES them in
 * src/inngest/. Payloads carry ids only; handlers re-read the database, so a retry is safe.
 */
import type { Id, IsoDate } from "./domain";

export type GoatsEvents = {
  /** A delegate submitted a motion; the engine stored it as under_review. Clerk reviews it. */
  "question/submitted": { data: { pollId: Id; authorId: Id } };
  /** A case or comment went up (already passed the inline moderation check). Async second look. */
  "argument/posted": { data: { argumentId: Id; pollId: Id } };
  "reply/posted": { data: { replyId: Id; pollId: Id } };
  /** A new write-in answer was created below the line. */
  "answer/created": { data: { answerId: Id; pollId: Id } };
  /** An answer is about to cross the join threshold: run merge review on it first. */
  "answer/near-threshold": { data: { answerId: Id; pollId: Id } };
  /** Three matching "Same as..." flags. */
  "answer/flagged": { data: { answerId: Id; sameAsAnswerId: Id; pollId: Id } };
  /** Velocity alert: an answer gained 5x its normal hourly rate. */
  "poll/surge": { data: { pollId: Id; answerId: Id; ratio: number } };
  /** A voter deleted their account: their votes and seconds are gone, recompute the polls. */
  "user/deleted": { data: { userId: Id; pollIds: Id[] } };
  /** Owner approved a Daily Ballot candidate in the admin panel. */
  "ballot/approved": { data: { candidateId: Id; date: IsoDate } };
};

export type GoatsEventName = keyof GoatsEvents;

/** Scheduled jobs. Times are UTC. */
export const CRONS = {
  /** recompute tallies, snapshots, merge review, editor scoring */
  nightly: { id: "cron/nightly", schedule: "30 0 * * *" },
  /** draft tomorrow's Daily Ballot for the owner's morning approval */
  draftBallot: { id: "cron/draft-ballot", schedule: "0 3 * * *" },
  /** publish the two approved house questions */
  dailyBallot: { id: "cron/daily-ballot", schedule: "0 12 * * *" },
  /** rewrite the editor playbook */
  weeklyPlaybook: { id: "cron/weekly-playbook", schedule: "0 4 * * 1" },
  /** one notification email a day at most */
  digest: { id: "cron/digest", schedule: "0 17 * * *" },
} as const;
