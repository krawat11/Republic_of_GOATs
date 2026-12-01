"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import type { AskEligibility, NavGroup, PollCard as PollCardData, TemplateView } from "@/contracts/domain";
import type { SubmitQuestionResult } from "@/contracts/engine";
import { getAskEligibilityAction, submitQuestionAction } from "@/app/(site)/actions";
import { askMessages } from "@/copy";
import { PollCard } from "../poll/PollCard";
import { button, input } from "../ui/styles";
import { count } from "../format";
import { cx } from "../cx";
import { useSignInSheet } from "./SignInSheet";
import { useViewer } from "./ViewerContext";

/**
 * The question maker: pick a template, fill the blanks, pick a state, see the card, table it.
 * The Clerk checks every motion; the result union says what happened.
 */
export function AskForm({
  templates,
  nav,
  initialCategory,
  initialTemplate,
  initialSlots,
}: {
  templates: TemplateView[];
  nav: NavGroup[];
  initialCategory?: string;
  initialTemplate?: string;
  initialSlots?: string[];
}) {
  const viewer = useViewer();
  const openSheet = useSignInSheet();
  const [eligibility, setEligibility] = useState<AskEligibility | null>(null);
  const [key, setKey] = useState(initialTemplate && templates.some((t) => t.key === initialTemplate) ? initialTemplate : templates[0]?.key);
  const [slots, setSlots] = useState<string[]>(initialSlots ?? []);
  const [categorySlug, setCategorySlug] = useState(initialCategory ?? "");
  const [result, setResult] = useState<SubmitQuestionResult | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!viewer) return;
    let live = true;
    getAskEligibilityAction().then((e) => live && setEligibility(e));
    return () => {
      live = false;
    };
  }, [viewer]);

  const template = templates.find((t) => t.key === key);
  const categories = nav.flatMap((g) => g.categories);
  const category = categories.find((c) => c.slug === categorySlug);
  const filled = (template?.slots ?? []).map((s, i) => (slots[i] ?? "").trim());
  const valid = !!template && !!category && template.slots.every((s, i) => filled[i].length >= s.min && filled[i].length <= s.max);
  const question = useMemo(
    () => (template ? template.slots.reduce((q, s, i) => q.replace(`{${i}}`, filled[i] || "___"), template.pattern) : ""),
    [template, filled],
  );

  const preview: PollCardData | null = template
    ? {
        slug: "preview",
        path: "/",
        question,
        category: category ?? { slug: "state", name: "Pick a state", groupSlug: "x" },
        tier: "niche",
        isDaily: false,
        top: [],
        answersInRunning: 0,
        voters: 0,
        arguments: 0,
        badge: null,
        updatedAt: "2026-12-01T00:00:00.000Z",
      }
    : null;

  const canSubmit = viewer && eligibility?.isDelegate && eligibility.remainingToday > 0;

  return (
    <div className="grid items-start gap-[clamp(24px,4vw,48px)] min-[961px]:grid-cols-[minmax(0,1.2fr)_minmax(300px,.8fr)]">
      <form
        className="grid gap-8"
        onSubmit={(e) => {
          e.preventDefault();
          if (!viewer) return openSheet({ reason: "Sign in to table a motion. Delegates (voters with 5 votes) can ask." });
          if (!valid || !template || !category) return;
          startTransition(async () => {
            setResult(await submitQuestionAction({ templateKey: template.key, slotValues: filled, categorySlug: category.slug }));
          });
        }}
      >
        <Gate viewer={viewer} eligibility={eligibility} />

        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-3 font-display text-[clamp(24px,2.6vw,32px)] leading-none">1. Pick a template</legend>
          <div className="grid gap-2 min-[600px]:grid-cols-2">
            {templates.map((t) => (
              <label
                key={t.key}
                className={cx(
                  "flex cursor-pointer items-start gap-3 rounded-row border-[1.5px] px-4 py-3",
                  key === t.key ? "border-ink bg-lilac" : "border-line bg-paper hover:border-ink",
                )}
              >
                <input
                  type="radio"
                  name="template"
                  value={t.key}
                  checked={key === t.key}
                  onChange={() => {
                    setKey(t.key);
                    setSlots([]);
                    setResult(null);
                  }}
                  className="mt-1.5 accent-[var(--goats-ink)]"
                />
                <span className="font-display text-[20px] leading-[1.15]">{t.pattern.replace(/\{\d\}/g, "___")}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {template && (
          <fieldset className="m-0 grid gap-4 border-0 p-0">
            <legend className="mb-3 font-display text-[clamp(24px,2.6vw,32px)] leading-none">2. Fill the blanks</legend>
            {template.slots.map((s, i) => (
              <label key={i} className="grid gap-1.5">
                <span className="text-sm font-semibold capitalize">{s.label}</span>
                <input
                  className={input}
                  value={slots[i] ?? ""}
                  maxLength={s.max}
                  placeholder={`e.g. ${s.example}`}
                  onChange={(e) => {
                    const next = [...slots];
                    next[i] = e.target.value;
                    setSlots(next);
                    setResult(null);
                  }}
                />
              </label>
            ))}
            <label className="grid gap-1.5">
              <span className="text-sm font-semibold">State</span>
              <select className={input} value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)}>
                <option value="">Pick a state…</option>
                {nav.map((g) => (
                  <optgroup key={g.slug} label={g.name}>
                    {g.categories.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          </fieldset>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button className={button("ink", "md", "py-3")} disabled={pending || !valid || (viewer !== null && !canSubmit)}>
            {pending ? "The Clerk is checking…" : "Table this motion"}
          </button>
          <span className="text-sm text-muted">The Clerk checks every question before it goes live. The wording can&apos;t change after.</span>
        </div>

        <Outcome result={result} />
      </form>

      <aside className="min-[961px]:sticky min-[961px]:top-4" aria-label="Preview">
        <p className="mb-3 text-sm font-semibold tracking-wide text-muted uppercase">Preview</p>
        {preview && <PollCard poll={preview} size="lg" className="pointer-events-none" />}
      </aside>
    </div>
  );
}

function Gate({ viewer, eligibility }: { viewer: ReturnType<typeof useViewer>; eligibility: AskEligibility | null }) {
  let text: string | null = null;
  if (viewer === null) text = "Any voter can become a delegate: register, vote in 5 polls, and you can table motions here.";
  else if (eligibility && !eligibility.isDelegate) text = askMessages.unlock(eligibility.votesNeeded);
  else if (eligibility && eligibility.remainingToday === 0) text = "You've tabled today's motion. Come back tomorrow.";
  else if (eligibility) text = `You're a delegate. ${eligibility.remainingToday} of ${eligibility.dailyLimit} motions left today.`;
  if (!text) return null;
  return <p className={cx("m-0 rounded-row px-4 py-3 text-[15px]", eligibility?.isDelegate ? "bg-sage" : "bg-lilac")}>{text}</p>;
}

function Outcome({ result }: { result: SubmitQuestionResult | null }) {
  if (!result) return null;
  const box = "m-0 rounded-row border-[1.5px] border-ink bg-paper px-4 py-3";
  switch (result.kind) {
    case "live":
      return (
        <div role="status" className={cx(box, "bg-sage")}>
          <p className="m-0 font-semibold">Motion carried. It&apos;s live.</p>
          <Link href={result.poll.path} className={button("ink", "sm", "mt-3")}>
            Cast the first vote
          </Link>
        </div>
      );
    case "duplicate":
      return (
        <div role="status" className="grid gap-3">
          <p className={box}>{askMessages.duplicate(count(result.existing.voters))} Your vote is welcome there.</p>
          <PollCard poll={result.existing} />
        </div>
      );
    case "under_review":
      return <p role="status" className={box}>A marshal will take a look: {result.reason}</p>;
    case "rejected":
      return <p role="status" className={box}>The Clerk sent it back: {result.reason}</p>;
    case "not_delegate":
      return <p role="status" className={box}>{askMessages.unlock(result.votesNeeded)}</p>;
    case "limit_reached":
      return <p role="status" className={box}>You&apos;ve hit today&apos;s limit. Try again tomorrow.</p>;
    case "blocked":
      return <p role="status" className={box}>{result.message}</p>;
  }
}
