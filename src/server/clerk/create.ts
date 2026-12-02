/**
 * Builds a Clerk from its dependencies. Tests pass fakes; index.ts passes the real ones.
 */
import type { Clerk } from "@/contracts/clerk";
import { draftDailyBallot, scoreBallot, writePlaybook } from "./ballot";
import { proposeMerges } from "./merges";
import { moderate } from "./moderate";
import { reviewQuestion } from "./review";
import { Runner, type ClerkDeps } from "./runner";

export function createClerk(deps: ClerkDeps): Clerk & { runner: Runner } {
  const runner = new Runner(deps);
  return {
    runner,
    reviewQuestion: (input) => reviewQuestion(runner, input),
    moderate: (text, kind, context) => moderate(runner, text, kind, context),
    proposeMerges: (pollId) => proposeMerges(runner, pollId),
    embedQuestion: (question) => runner.embed(question, { type: "question" }),
    scoreBallot: (date) => scoreBallot(runner, date),
    draftDailyBallot: (date) => draftDailyBallot(runner, date),
    writePlaybook: () => writePlaybook(runner),
  };
}
