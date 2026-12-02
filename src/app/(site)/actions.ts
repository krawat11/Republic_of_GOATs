"use server";

/**
 * Server actions for the site. The only place Interface writes: each one gets the actor from the
 * session (never from the client) and calls the engine contract. Rule refusals come back as the
 * engine's result unions so the UI can show the right copy.
 */
import { cookies } from "next/headers";
import type { ArgumentSort, Id } from "@/contracts/domain";
import type {
  Blocked,
  CastVoteInput,
  CastVoteResult,
  PostReplyResult,
  ReportTarget,
  SecondResult,
  SimpleResult,
  SubmitQuestionInput,
  SubmitQuestionResult,
} from "@/contracts/engine";
import { blockMessages } from "@/copy";
import { engine } from "@/server";
import { markRulebookSeen } from "@/lib/auth-actions";
import { getSiteViewer, PREVIEW_RULEBOOK_COOKIE, previewAuth } from "./_lib/viewer";

const signedOut: Blocked = { kind: "blocked", reason: "signed_out", message: blockMessages.signed_out };

async function actor() {
  const viewer = await getSiteViewer();
  return viewer ? { userId: viewer.userId } : null;
}

export async function castVoteAction(input: CastVoteInput): Promise<CastVoteResult> {
  const a = await actor();
  if (!a) return signedOut;
  return engine.castVote(a, input);
}

export async function getMyVoteAction(pollSlug: string) {
  const a = await actor();
  return a ? engine.getMyVote(pollSlug, a) : null;
}

export async function suggestAnswersAction(pollSlug: string, prefix: string) {
  if (prefix.trim().length < 2) return [];
  return engine.suggestAnswers(pollSlug, prefix.slice(0, 80));
}

export async function listArgumentsAction(
  pollSlug: string,
  options: { sort: ArgumentSort; answerId?: Id; cursor?: string },
) {
  const a = await actor();
  return engine.listArguments(pollSlug, { ...options, limit: 10 }, a);
}

export async function secondAction(argumentId: Id): Promise<SecondResult> {
  const a = await actor();
  if (!a) return signedOut;
  return engine.secondArgument(a, argumentId);
}

export async function listRepliesAction(argumentId: Id) {
  const a = await actor();
  return engine.listReplies(argumentId, {}, a);
}

export async function postReplyAction(argumentId: Id, body: string): Promise<PostReplyResult> {
  const a = await actor();
  if (!a) return signedOut;
  return engine.postReply(a, { argumentId, body: body.trim().slice(0, 1000) });
}

export async function likeReplyAction(replyId: Id): Promise<SimpleResult> {
  const a = await actor();
  if (!a) return signedOut;
  return engine.likeReply(a, replyId);
}

export async function reportAction(target: ReportTarget, targetId: Id, reason: string): Promise<SimpleResult> {
  const a = await actor();
  if (!a) return signedOut;
  return engine.report(a, { target, targetId, reason: reason.slice(0, 500) });
}

export async function setFollowAction(categorySlug: string, following: boolean): Promise<SimpleResult> {
  const a = await actor();
  if (!a) return signedOut;
  return engine.setFollow(a, { categorySlug, following });
}

export async function getAskEligibilityAction() {
  const a = await actor();
  return a ? engine.getAskEligibility(a) : null;
}

export async function submitQuestionAction(input: SubmitQuestionInput): Promise<SubmitQuestionResult> {
  const a = await actor();
  if (!a) return signedOut;
  return engine.submitQuestion(a, input);
}

/** Closing the first-sign-up Rulebook. */
export async function markRulebookSeenAction(): Promise<void> {
  if (previewAuth) {
    (await cookies()).set(PREVIEW_RULEBOOK_COOKIE, new Date().toISOString(), { path: "/", httpOnly: true, sameSite: "lax" });
    return;
  }
  await markRulebookSeen();
}

/** "For you" row on the landing page; signed-in only. */
export async function getForYouAction() {
  const a = await actor();
  if (!a) return null;
  return (await engine.getLandingRows(a)).forYou ?? [];
}
