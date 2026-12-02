"use client";

import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import type { AnswerOption, MyVote } from "@/contracts/domain";
import type { CastVoteResult } from "@/contracts/engine";
import { castVoteAction, getMyVoteAction, suggestAnswersAction } from "@/app/(site)/actions";
import { voteMessages } from "@/copy";
import { Avatar } from "../ui/Avatar";
import { button } from "../ui/styles";
import { count, timeOfDay, date, voice as fmtVoice } from "../format";
import { cx } from "../cx";
import { useRulebook } from "../site/Rulebook";
import { useSignInSheet } from "../site/SignInSheet";
import { useViewer } from "../site/ViewerContext";

/**
 * The vote box: one text field with typeahead, an optional "Make your case", and the coral Vote
 * button. Guests can type; pressing Vote saves the draft in sessionStorage and opens the sign-in
 * sheet. When they come back signed in (and after the first-sign-up Rulebook, if it shows) the
 * draft is submitted automatically. Losing what someone typed here is the costliest drop-off.
 */
type Draft = { text: string; argument: string; answerId?: string; entityId?: string; confirmNew?: boolean };
const draftKey = (slug: string) => `goats:draft:${slug}`;
const CASE_MIN = 80;

export function VoteBox({ pollSlug, question, voters }: { pollSlug: string; question: string; voters: number }) {
  const viewer = useViewer();
  const openSheet = useSignInSheet();
  const { firstSignUpPending } = useRulebook();
  const [fetchedVote, setMyVote] = useState<MyVote | null | undefined>(undefined);
  const myVote = viewer ? fetchedVote : viewer === null ? null : undefined;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [argument, setArgument] = useState("");
  const [picked, setPicked] = useState<{ answerId?: string; entityId?: string } | null>(null);
  const [result, setResult] = useState<CastVoteResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const restored = useRef(false);

  // Load the viewer's vote once we know who they are.
  useEffect(() => {
    if (!viewer) return;
    let live = true;
    getMyVoteAction(pollSlug).then((v) => live && setMyVote(v));
    return () => {
      live = false;
    };
  }, [viewer, pollSlug]);

  const submit = useCallback(
    (draft: Draft) => {
      if (!draft.text.trim() && !draft.answerId && !draft.entityId) return;
      if (!viewer) {
        try {
          sessionStorage.setItem(draftKey(pollSlug), JSON.stringify(draft));
        } catch {}
        openSheet({ reason: voteMessages.signInToVote(draft.text.trim() || "your pick") });
        return;
      }
      setNotice(null);
      startTransition(async () => {
        const r = await castVoteAction({
          pollSlug,
          text: draft.text,
          answerId: draft.answerId,
          entityId: draft.entityId,
          confirmNew: draft.confirmNew,
          argument: draft.argument.trim() || undefined,
        });
        setResult(r);
        if (r.kind === "counted") {
          setMyVote(r.vote);
          setEditing(false);
          setText("");
          setArgument("");
          setPicked(null);
          setNotice(voteMessages.counted);
          if (r.argumentId) window.dispatchEvent(new CustomEvent("goats:arguments-changed", { detail: pollSlug }));
        }
        if (r.kind === "same_answer") {
          setMyVote(r.vote);
          setEditing(false);
          setNotice(`You already back ${r.vote.name}. Nothing changed.`);
        }
        if (r.kind === "blocked" && r.reason === "signed_out") openSheet({ reason: voteMessages.signInToVote(draft.text) });
      });
    },
    [viewer, pollSlug, openSheet],
  );

  // Bring back a draft typed before sign-in. Submit it once signed in and past the Rulebook.
  useEffect(() => {
    if (restored.current || viewer === undefined || firstSignUpPending) return;
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(draftKey(pollSlug));
    } catch {}
    if (!raw) return;
    restored.current = true;
    const draft = JSON.parse(raw) as Draft;
    if (viewer) {
      try {
        sessionStorage.removeItem(draftKey(pollSlug));
      } catch {}
      setText(draft.text);
      setArgument(draft.argument);
      submit(draft);
    } else {
      setText(draft.text);
      setArgument(draft.argument);
    }
  }, [viewer, firstSignUpPending, pollSlug, submit]);

  const showForm = editing || !myVote;
  const choices = result && (result.kind === "did_you_mean" || result.kind === "which_one") ? result : null;

  return (
    <section aria-labelledby="vote-title" className="rounded-panel bg-olive p-[clamp(18px,3vw,28px)]">
      <h2 id="vote-title" className="font-display text-[clamp(28px,3vw,36px)] leading-none">
        {myVote && !editing ? "Your vote" : "Cast your vote"}
      </h2>

      {myVote && !editing && <CurrentVote vote={myVote} voters={voters} onChange={() => setEditing(true)} />}

      {showForm && !choices && (
        <form
          className="mt-4 grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit({ text, argument, ...picked });
          }}
        >
          <AnswerInput
            pollSlug={pollSlug}
            question={question}
            value={text}
            onChange={(v) => {
              setText(v);
              setPicked(null);
              setResult(null);
            }}
            onPick={(o) => {
              setText(o.name);
              setPicked({ answerId: o.answerId ?? undefined, entityId: o.entityId ?? undefined });
            }}
          />
          <CaseInput value={argument} onChange={setArgument} />
          <div className="flex flex-wrap items-center gap-3">
            <button className={button("coral", "md", "min-w-[120px] py-3 text-[17px]")} disabled={pending || !text.trim()}>
              {pending ? "Counting…" : myVote ? "Change vote" : "Vote"}
            </button>
            {editing && (
              <button type="button" className="font-semibold underline underline-offset-2" onClick={() => setEditing(false)}>
                Keep my vote
              </button>
            )}
          </div>
          {viewer === null && <p className="m-0 text-sm text-soft">Type your answer first. We&apos;ll keep it while you sign in.</p>}
        </form>
      )}

      {choices && (
        <div className="mt-4">
          <p className="m-0 font-semibold">
            {choices.kind === "which_one" ? voteMessages.whichOne(text.trim().replace(/^./, (c) => c.toUpperCase())) : voteMessages.didYouMean(choices.options[0]?.name ?? text)}
          </p>
          <ul className="m-0 mt-3 grid list-none gap-2 p-0">
            {choices.options.map((o, i) => (
              <li key={(o.answerId ?? "") + (o.entityId ?? "") + i}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => submit({ text: o.name, argument, answerId: o.answerId ?? undefined, entityId: o.entityId ?? undefined })}
                  className="flex w-full items-center gap-3 rounded-row border-[1.5px] border-ink bg-paper px-3 py-2.5 text-left hover:bg-butter"
                >
                  <Avatar name={o.name} index={i} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{o.name}</span>
                    {o.hint && <span className="block text-sm text-muted">{o.hint}</span>}
                  </span>
                  <span className="text-sm font-semibold">Vote</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            {choices.kind === "did_you_mean" && (
              <button
                type="button"
                disabled={pending}
                className={button("paper", "sm")}
                onClick={() => submit({ text, argument, confirmNew: true })}
              >
                No, add &ldquo;{text.trim()}&rdquo;
              </button>
            )}
            <button type="button" className="font-semibold underline underline-offset-2" onClick={() => setResult(null)}>
              Edit my answer
            </button>
          </div>
        </div>
      )}

      <Feedback result={result} notice={notice} />
    </section>
  );
}

function CurrentVote({ vote, voters, onChange }: { vote: MyVote; voters: number; onChange: () => void }) {
  const [now] = useState(() => Date.now());
  const locked = vote.canChangeAt && Date.parse(vote.canChangeAt) > now;
  return (
    <div className="mt-4 grid gap-3">
      <div className="flex items-center gap-3 rounded-row border-[1.5px] border-ink bg-paper px-3 py-3">
        <Avatar name={vote.name} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-[19px] font-semibold">{vote.name}</p>
          <p className="m-0 text-sm text-muted">Voted {date(vote.castAt)}</p>
        </div>
        <div className="text-right">
          <p className="num m-0 font-display text-[30px] leading-none">{fmtVoice(vote.voice)}</p>
          <p className="m-0 text-[12px] text-muted">your voice</p>
        </div>
      </div>
      {!vote.listed && vote.votesToBoard != null && (
        <p className="m-0 rounded-row bg-lilac px-4 py-3 text-[15px]">
          {vote.name} is in the lobby. It wins a seat at 2% of the vote, about <b className="num">{count(vote.votesToBoard)}</b> more votes from now.
          Bring a friend.
        </p>
      )}
      {vote.voice === 1 && voters > 0 && (
        <p className="m-0 text-sm text-soft">Seconds on your case add voice to your vote. One good case can take it past ×2.</p>
      )}
      {locked ? (
        <p className="m-0 text-sm text-muted">You can change your vote again after {timeOfDay(vote.canChangeAt!)}, {date(vote.canChangeAt!)}.</p>
      ) : (
        <button type="button" onClick={onChange} className="justify-self-start font-semibold underline underline-offset-2">
          Change vote
        </button>
      )}
    </div>
  );
}

function Feedback({ result, notice }: { result: CastVoteResult | null; notice: string | null }) {
  let msg: string | null = notice;
  let tone: "ok" | "warn" = "ok";
  if (result?.kind === "too_soon") {
    msg = `${voteMessages.tooSoon} You can switch after ${timeOfDay(result.retryAt)}.`;
    tone = "warn";
  }
  if (result?.kind === "blocked" && result.reason !== "signed_out") {
    msg = result.message;
    tone = "warn";
  }
  if (!msg) return null;
  return (
    <p role="status" className={cx("mt-3 mb-0 rounded-row px-4 py-2.5 text-[15px] font-semibold", tone === "ok" ? "bg-sage" : "border border-ink bg-paper")}>
      {msg}
    </p>
  );
}

/** Typeahead. Suggestions rank by text match, never popularity (the engine guarantees it). */
function AnswerInput({
  pollSlug,
  question,
  value,
  onChange,
  onPick,
}: {
  pollSlug: string;
  question: string;
  value: string;
  onChange: (v: string) => void;
  onPick: (o: AnswerOption) => void;
}) {
  const id = useId();
  const [options, setOptions] = useState<AnswerOption[]>([]);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      suggestAnswersAction(pollSlug, q).then((o) => {
        if (live) {
          setOptions(o);
          setActive(-1);
        }
      });
    }, 180);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [value, pollSlug]);

  const visible = value.trim().length < 2 ? [] : options;
  const show = open && visible.length > 0;
  const choose = (o: AnswerOption) => {
    onPick(o);
    setOpen(false);
  };

  return (
    <div className="relative">
      <label htmlFor={`${id}-input`} className="mb-1.5 block text-sm font-semibold">
        Your answer
      </label>
      <input
        id={`${id}-input`}
        role="combobox"
        aria-expanded={show}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
        autoComplete="off"
        maxLength={80}
        value={value}
        placeholder="Type any answer"
        aria-describedby={`${id}-q`}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(visible.length - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(-1, a - 1));
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            choose(visible[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className="w-full rounded-row border-[1.5px] border-ink bg-paper px-4 py-3 text-[17px] text-ink placeholder:text-muted focus:outline-2 focus:outline-offset-2 focus:outline-ink"
      />
      <span id={`${id}-q`} className="sr-only">
        {question}
      </span>
      {show && (
        <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-20 m-0 mt-1 list-none overflow-hidden rounded-row border-[1.5px] border-ink bg-paper p-1 shadow-[3px_3px_0_var(--goats-ink)]">
          {visible.map((o, i) => (
            <li
              key={(o.answerId ?? "") + (o.entityId ?? "") + o.name}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(o);
              }}
              className={cx("flex cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2", i === active ? "bg-olive" : "hover:bg-butter")}
            >
              <Avatar name={o.name} index={i} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{o.name}</span>
                {o.hint && <span className="block text-[13px] text-muted">{o.hint}</span>}
              </span>
              <span className="text-[12px] text-muted">{o.source === "poll" ? "in this poll" : "new here"}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CaseInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId();
  const n = value.trim().length;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between gap-3 text-sm font-semibold">
        <span>Make your case <span className="font-normal text-muted">(optional)</span></span>
        <span className={cx("num font-normal", n === 0 ? "text-muted" : n < CASE_MIN ? "text-soft" : "text-ink")}>
          {n === 0 ? `${CASE_MIN}+ characters` : n < CASE_MIN ? `${CASE_MIN - n} to go` : "Case ready"}
        </span>
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={1200}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Why this answer? A case of 80+ characters can earn seconds and add voice to your vote."
        className="w-full resize-y rounded-row border-[1.5px] border-ink bg-paper px-4 py-3 text-base text-ink placeholder:text-muted focus:outline-2 focus:outline-offset-2 focus:outline-ink"
      />
      {n > 0 && n < CASE_MIN && <p className="m-0 mt-1 text-[13px] text-muted">Under 80 characters posts as a comment, which doesn&apos;t earn voice.</p>}
    </div>
  );
}
