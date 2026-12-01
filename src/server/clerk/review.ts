/**
 * Question review: rules first (template, blanks, exact duplicates), then Claude, then guards on
 * what Claude said. The model can never approve something the rules refused, point at a
 * duplicate that is not in the list, invent a category, or rewrite the question.
 */
import { z } from "zod";
import type { ReviewQuestionInput, ReviewQuestionResult } from "@/contracts/clerk";
import { REVIEW_SYSTEM } from "./prompts";
import { quote, type Runner } from "./runner";
import type { CategoryRow, TemplateRow } from "./store";
import { checkSlots, fillTemplate, isCosmeticEdit, questionKey, type SlotProblem } from "./text";

export const ReviewOutput = z.object({
  verdict: z.enum(["approve", "duplicate", "reject", "review"]),
  slotValues: z.array(z.string()),
  categorySlug: z.string(),
  subtopicSlug: z.string().nullable(),
  duplicateOf: z.string().nullable(),
  reason: z.string(),
});
export type ReviewOutput = z.infer<typeof ReviewOutput>;

const FALLBACK_REASON = "Thanks. A marshal will check this motion shortly; you'll get a notification when it's decided.";

const SLOT_COPY: Record<SlotProblem["problem"], string> = {
  missing: "Fill in every blank.",
  too_short: "One of the blanks is too short.",
  too_long: "One of the blanks is too long. Keep each one under 40 characters.",
  link: "Links aren't allowed in a motion.",
  contact: "Contact details aren't allowed in a motion.",
  symbols: "Use words in the blanks.",
};

function placement(categories: CategoryRow[], categorySlug: string, subtopicSlug: string | null | undefined) {
  const category = categories.find((c) => c.slug === categorySlug);
  if (!category) return null;
  const subtopic = subtopicSlug ? category.subtopics.find((s) => s.slug === subtopicSlug) : undefined;
  return { categorySlug: category.slug, subtopicSlug: subtopic?.slug ?? null };
}

export async function reviewQuestion(runner: Runner, input: ReviewQuestionInput): Promise<ReviewQuestionResult> {
  const [templates, categories] = await Promise.all([runner.store.listTemplates(), runner.store.listCategories()]);
  const template = templates.find((t) => t.key === input.templateKey && t.isActive);
  const authorPlacement = placement(categories, input.categorySlug, input.subtopicSlug) ?? {
    categorySlug: input.categorySlug,
    subtopicSlug: input.subtopicSlug ?? null,
  };
  const base = { question: input.question, ...authorPlacement, duplicateOf: null };

  // ----- Rules -----
  const ruled = async (verdict: ReviewQuestionResult["verdict"], reason: string, extra: Partial<ReviewQuestionResult> = {}) => {
    const result = { ...base, verdict, reason, ...extra };
    const aiRunId = await runner.rules({
      task: "review_question",
      subject: { type: "question" },
      payload: input,
      output: result,
      verdict,
    });
    return { ...result, aiRunId, fallback: false };
  };

  if (!template) return ruled("reject", "That question template isn't available any more. Pick another one.");
  if (!placement(categories, input.categorySlug, null)) {
    return ruled("review", "A marshal will place this motion in the right state.");
  }
  const problems = checkSlots(template, input.slotValues);
  if (problems.length) return ruled("reject", SLOT_COPY[problems[0].problem]);

  const composed = fillTemplate(template.pattern, input.slotValues);
  const exact = input.similar.find((poll) => questionKey(poll.question) === questionKey(composed));
  if (exact) {
    return ruled("duplicate", "This one is already on the ballot. Add your vote there.", { duplicateOf: exact.slug });
  }

  // ----- Claude -----
  const run = await runner.structured({
    task: "review_question",
    subject: { type: "question" },
    payload: input,
    system: REVIEW_SYSTEM,
    user: reviewPrompt(input, template, composed, categories),
    schema: ReviewOutput,
    maxTokens: 1024,
    lane: "inline",
    effort: "low",
    verdictOf: (o) => o.verdict,
  });
  if (!run.output) return { ...base, question: composed, verdict: "review", reason: FALLBACK_REASON, ...run.meta };

  return { ...guardReview(run.output, { input, template, composed, categories, authorPlacement }), ...run.meta };
}

function reviewPrompt(input: ReviewQuestionInput, template: TemplateRow, composed: string, categories: CategoryRow[]) {
  const categoryList = categories
    .map((c) => `${c.slug} (${c.name}): ${c.subtopics.map((s) => s.slug).join(", ") || "no districts"}`)
    .join("\n");
  const similar = input.similar.length
    ? input.similar.map((p) => `${p.slug} | ${p.question} | ${p.voters} voters`).join("\n")
    : "(none)";
  return [
    `Template: ${template.pattern}`,
    quote("blanks", JSON.stringify(input.slotValues)),
    quote("question", composed),
    `Author's placement: category ${input.categorySlug}, subtopic ${input.subtopicSlug ?? "none"}`,
    quote("categories", categoryList),
    quote("similar", similar),
  ].join("\n\n");
}

/** Everything Claude said is checked against what is actually allowed. Exported for tests. */
export function guardReview(
  output: ReviewOutput,
  ctx: {
    input: ReviewQuestionInput;
    template: TemplateRow;
    composed: string;
    categories: CategoryRow[];
    authorPlacement: { categorySlug: string; subtopicSlug: string | null };
  },
): Omit<ReviewQuestionResult, "aiRunId" | "fallback"> {
  const { input, template, categories } = ctx;

  // Wording: only cosmetic edits to the blanks; the question is always rebuilt from the template.
  let slots = input.slotValues;
  if (
    output.slotValues.length === input.slotValues.length &&
    output.slotValues.every((value, i) => isCosmeticEdit(input.slotValues[i], value)) &&
    checkSlots(template, output.slotValues).length === 0
  ) {
    slots = output.slotValues.map((v) => v.trim());
  }
  const question = fillTemplate(template.pattern, slots);

  const placed = placement(categories, output.categorySlug, output.subtopicSlug) ?? ctx.authorPlacement;
  const reason = output.reason.trim().slice(0, 280) || FALLBACK_REASON;

  if (output.verdict === "duplicate") {
    const match = input.similar.find((p) => p.slug === output.duplicateOf);
    if (!match) {
      return { verdict: "review", question, ...placed, duplicateOf: null, reason: "A marshal will check whether this motion is already on the ballot." };
    }
    return { verdict: "duplicate", question, ...placed, duplicateOf: match.slug, reason };
  }
  return { verdict: output.verdict, question, ...placed, duplicateOf: null, reason };
}
