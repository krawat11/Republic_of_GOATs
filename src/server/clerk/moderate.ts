/**
 * Moderation of cases, replies and write-in answers. Rules catch the obvious (empty text,
 * emails, phone numbers, link spam) without a model call; Claude judges the rest. Anything the
 * model cannot answer in time goes to the marshals' queue, never straight through.
 */
import { z } from "zod";
import type { ModerateResult, ModerationKind } from "@/contracts/clerk";
import { MODERATION_SYSTEM } from "./prompts";
import { quote, type Runner } from "./runner";
import { hasEmail, hasLink, hasPhoneNumber } from "./text";

export const LABELS = [
  "slur",
  "harassment",
  "personal_info",
  "spam",
  "sexual",
  "violence",
  "off_topic",
  "impersonation",
  "answer_invalid",
] as const;

export const ModerationOutput = z.object({
  decision: z.enum(["allow", "block", "queue"]),
  labels: z.array(z.enum(LABELS)),
  reason: z.string(),
});
export type ModerationOutput = z.infer<typeof ModerationOutput>;

const QUEUED_REASON = "Thanks. A marshal will check this before it shows.";

/** Rule-only decisions. Null means "ask the model". Exported for tests. */
export function moderateByRules(text: string, kind: ModerationKind): Omit<ModerateResult, "aiRunId" | "fallback"> | null {
  const trimmed = text.trim();
  if (!trimmed) return { decision: "block", reason: "There's nothing to post.", labels: ["empty"] };
  if (hasEmail(trimmed) || hasPhoneNumber(trimmed)) {
    return { decision: "block", reason: "Please remove contact details before posting.", labels: ["personal_info"] };
  }
  if (kind === "answer" && hasLink(trimmed)) {
    return { decision: "block", reason: "Answers can't contain links.", labels: ["spam"] };
  }
  // Three or more links in one case or reply is a flyer, not an argument.
  if ((trimmed.match(/https?:\/\/|www\./gi) ?? []).length >= 3) {
    return { decision: "block", reason: "That's too many links for one post.", labels: ["spam"] };
  }
  if (/(.)\1{14,}/u.test(trimmed)) {
    return { decision: "block", reason: "That looks like keyboard mashing.", labels: ["spam"] };
  }
  return null;
}

export async function moderate(
  runner: Runner,
  text: string,
  kind: ModerationKind,
  context?: { pollQuestion?: string },
): Promise<ModerateResult> {
  const payload = { text, kind, pollQuestion: context?.pollQuestion ?? null };
  const ruled = moderateByRules(text, kind);
  if (ruled) {
    const aiRunId = await runner.rules({ task: "moderate", subject: { type: kind }, payload, output: ruled, verdict: ruled.decision });
    return { ...ruled, aiRunId, fallback: false };
  }

  const kindLabel = kind === "argument" ? "a case (argument)" : kind === "reply" ? "a reply to a case" : "a write-in answer";
  const run = await runner.structured({
    task: "moderate",
    subject: { type: kind },
    payload,
    system: MODERATION_SYSTEM,
    user: [
      `This is ${kindLabel}.`,
      quote("poll_question", context?.pollQuestion ?? "(not given)"),
      quote("text", text.slice(0, 4000)),
    ].join("\n\n"),
    schema: ModerationOutput,
    maxTokens: 512,
    lane: "inline",
    effort: "low",
    verdictOf: (o) => o.decision,
  });
  if (!run.output) return { decision: "queue", reason: QUEUED_REASON, labels: [], ...run.meta };
  return { ...guardModeration(run.output, kind), ...run.meta };
}

/** Exported for tests. */
export function guardModeration(output: ModerationOutput, kind: ModerationKind): Omit<ModerateResult, "aiRunId" | "fallback"> {
  const labels = [...new Set(output.labels)].filter((l) => kind === "answer" || l !== "answer_invalid");
  if (output.decision === "allow") return { decision: "allow", reason: "", labels: [] };
  // A block with no rule named is not a block a voter can understand: let a human decide.
  if (output.decision === "block" && labels.length === 0) {
    return { decision: "queue", reason: QUEUED_REASON, labels };
  }
  const reason =
    output.decision === "queue" ? QUEUED_REASON : output.reason.trim().slice(0, 200) || "This breaks the house rules.";
  return { decision: output.decision, reason, labels };
}
