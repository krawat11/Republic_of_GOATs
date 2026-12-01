/**
 * The Clerk's background functions: one per event in GoatsEvents, one per cron in CRONS (except
 * the email digest, which belongs with notifications). Each step is retried by Inngest, and the
 * handlers re-read the database, so a retry is safe.
 *
 * Built from a factory so the wiring (which needs the real engine jobs) stays in one place.
 */
import type { EngineJobs } from "@/contracts/engine";
import { CRONS, type GoatsEventName, type GoatsEvents } from "@/contracts/events";
import type { createClerk } from "@/server/clerk/create";
import {
  isoDate,
  nightly,
  onBallotApproved,
  publishDailyBallot,
  reportSurge,
  reviewMerges,
  reviewSubmittedMotion,
  secondLook,
} from "@/server/clerk/background";
import { inngest } from "./client";

type Deps = {
  clerk: () => ReturnType<typeof createClerk>;
  jobs: () => EngineJobs;
};

const on = <K extends GoatsEventName>(name: K) => [{ event: name }];
const data = <K extends GoatsEventName>(_name: K, event: { data: unknown }) => event.data as GoatsEvents[K]["data"];

export function createFunctions({ clerk, jobs }: Deps) {
  return [
    inngest.createFunction(
      { id: "clerk-review-motion", triggers: on("question/submitted"), concurrency: { limit: 5 } },
      async ({ event, step }) => {
        const { pollId } = data("question/submitted", event);
        return step.run("review", () => reviewSubmittedMotion(clerk(), pollId));
      },
    ),

    inngest.createFunction({ id: "clerk-second-look-argument", triggers: on("argument/posted") }, async ({ event, step }) => {
      const { argumentId } = data("argument/posted", event);
      return step.run("moderate", () => secondLook(clerk(), "argument", argumentId));
    }),

    inngest.createFunction({ id: "clerk-second-look-reply", triggers: on("reply/posted") }, async ({ event, step }) => {
      const { replyId } = data("reply/posted", event);
      return step.run("moderate", () => secondLook(clerk(), "reply", replyId));
    }),

    inngest.createFunction({ id: "clerk-check-new-answer", triggers: on("answer/created") }, async ({ event, step }) => {
      const { answerId } = data("answer/created", event);
      return step.run("moderate", () => secondLook(clerk(), "answer", answerId));
    }),

    inngest.createFunction(
      // One merge review per poll at a time, so two passes can't fold the same answer twice.
      { id: "clerk-merge-before-threshold", triggers: on("answer/near-threshold"), concurrency: { limit: 1, key: "event.data.pollId" } },
      async ({ event, step }) => {
        const { pollId } = data("answer/near-threshold", event);
        return step.run("merge-review", () => reviewMerges(clerk(), jobs(), pollId));
      },
    ),

    inngest.createFunction(
      { id: "clerk-merge-flagged", triggers: on("answer/flagged"), concurrency: { limit: 1, key: "event.data.pollId" } },
      async ({ event, step }) => {
        const { pollId, answerId, sameAsAnswerId } = data("answer/flagged", event);
        return step.run("merge-review", () => reviewMerges(clerk(), jobs(), pollId, { answerId, sameAsAnswerId }));
      },
    ),

    inngest.createFunction({ id: "clerk-surge", triggers: on("poll/surge") }, async ({ event, step }) => {
      const input = data("poll/surge", event);
      return step.run("report", () => reportSurge(clerk(), input));
    }),

    inngest.createFunction({ id: "clerk-user-deleted", triggers: on("user/deleted") }, async ({ event, step }) => {
      const { pollIds } = data("user/deleted", event);
      for (const pollId of pollIds) {
        await step.run(`recompute-${pollId}`, () => jobs().recomputeTallies({ pollId }));
      }
      return { polls: pollIds.length };
    }),

    inngest.createFunction({ id: "clerk-ballot-approved", triggers: on("ballot/approved") }, async ({ event, step }) => {
      const input = data("ballot/approved", event);
      return step.run("publish-if-due", () => onBallotApproved(clerk(), jobs(), input));
    }),

    // ----- Crons (UTC) -----

    inngest.createFunction({ id: CRONS.nightly.id, triggers: [{ cron: CRONS.nightly.schedule }] }, async ({ step }) =>
      step.run("nightly", () => nightly(clerk(), jobs())),
    ),

    inngest.createFunction({ id: CRONS.draftBallot.id, triggers: [{ cron: CRONS.draftBallot.schedule }] }, async ({ step }) =>
      step.run("draft", async () => {
        // Runs at 03:00 UTC and drafts for the same day, for the Speaker's morning approval.
        const result = await clerk().draftDailyBallot(isoDate(clerk().runner.now()));
        return { drafted: result.candidates.length, picked: result.picked, fallback: result.fallback };
      }),
    ),

    inngest.createFunction({ id: CRONS.dailyBallot.id, triggers: [{ cron: CRONS.dailyBallot.schedule }] }, async ({ step }) =>
      step.run("publish", () => publishDailyBallot(clerk(), jobs(), isoDate(clerk().runner.now()))),
    ),

    inngest.createFunction({ id: CRONS.weeklyPlaybook.id, triggers: [{ cron: CRONS.weeklyPlaybook.schedule }] }, async ({ step }) =>
      step.run("playbook", async () => {
        const result = await clerk().writePlaybook();
        return { words: result.body.split(/\s+/).filter(Boolean).length, fallback: result.fallback };
      }),
    ),
  ];
}
