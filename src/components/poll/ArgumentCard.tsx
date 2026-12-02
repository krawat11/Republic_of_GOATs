"use client";

import { useEffect, useState, useTransition } from "react";
import type { ArgumentView, ReplyView } from "@/contracts/domain";
import { likeReplyAction, listRepliesAction, postReplyAction, reportAction, secondAction } from "@/app/(site)/actions";
import { voteMessages } from "@/copy";
import { Avatar } from "../ui/Avatar";
import { button } from "../ui/styles";
import { count, date, voice } from "../format";
import { cx } from "../cx";
import { useSignInSheet } from "../site/SignInSheet";
import { useViewer } from "../site/ViewerContext";

/**
 * One case (or comment) under a poll: author, the answer it argues for as a chip, the author's
 * voice, the text, then Second / Replies / Report. Seconds are optimistic.
 */
export function ArgumentCard({
  argument,
  leaderAnswerId,
  showPoll,
}: {
  argument: ArgumentView;
  /** The #1 answer gets the coral-tint chip; everything else lilac. */
  leaderAnswerId?: string;
  showPoll?: { question: string; path: string };
}) {
  const viewer = useViewer();
  const openSheet = useSignInSheet();
  const [seconded, setSeconded] = useState(argument.secondedByMe);
  const [seconds, setSeconds] = useState(argument.seconds);
  const [note, setNote] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [repliesOpen, setRepliesOpen] = useState(false);
  const isCase = argument.kind === "case";

  // Viewer-specific flags arrive with a refetch; keep local state in step.
  const [syncedFrom, setSyncedFrom] = useState(argument);
  if (syncedFrom !== argument) {
    setSyncedFrom(argument);
    setSeconded(argument.secondedByMe);
    setSeconds(argument.seconds);
  }

  const second = () => {
    if (!viewer) {
      openSheet({ reason: "Sign in to second this case. Seconds are free, and you can second any side." });
      return;
    }
    const was = seconded;
    setSeconded(!was);
    setSeconds((s) => s + (was ? -1 : 1));
    startTransition(async () => {
      const r = await secondAction(argument.id);
      if (r.kind === "ok") {
        setSeconds(r.seconds);
        setSeconded(r.secondedByMe);
        setNote(r.secondedByMe && !r.counted ? "Seconded. It starts counting toward voice once you've voted here and your account is 3 days old." : null);
      } else {
        setSeconded(was);
        setSeconds(argument.seconds);
        if (r.kind === "own_argument") setNote("You can't second your own case.");
        if (r.kind === "blocked") {
          if (r.reason === "signed_out") openSheet();
          else setNote(r.message);
        }
      }
    });
  };

  return (
    <article className="rounded-card border border-line bg-paper p-[18px] sm:p-[22px]">
      {showPoll && (
        <a href={showPoll.path} className="mb-3 block font-display text-[22px] leading-[1.1] hover:underline">
          {showPoll.question}
        </a>
      )}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Avatar name={argument.author.username} index={argument.author.voterNumber} />
        <div className="min-w-0 flex-1">
          <a href={`/passport/${argument.author.username}`} className="font-semibold hover:underline">
            @{argument.author.username}
          </a>
          <span className="num block text-[13px] text-muted">
            Voter #{count(argument.author.voterNumber)} · <time dateTime={argument.createdAt}>{date(argument.createdAt)}</time>
          </span>
        </div>
        {isCase && (
          <span
            className="num rounded-full border border-ink px-2.5 py-0.5 text-sm font-semibold"
            title={argument.switchedTo ? "Voice paused: the author now backs another answer" : "This voter's voice in this poll"}
          >
            {argument.switchedTo ? "voice paused" : `${voice(argument.authorVoice)} voice`}
          </span>
        )}
      </header>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span
          className={cx(
            "inline-flex items-center rounded-full border border-ink px-3 py-0.5 text-sm font-semibold",
            argument.answer.answerId === leaderAnswerId ? "bg-coral-tint" : "bg-lilac",
          )}
        >
          {isCase ? "Case for" : "Backs"} {argument.answer.name}
        </span>
        {argument.switchedTo && (
          <span className="inline-flex items-center rounded-full bg-olive px-3 py-0.5 text-sm">{voteMessages.laterSwitched(argument.switchedTo.name)}</span>
        )}
        {!isCase && <span className="text-[13px] text-muted">Comment</span>}
      </div>

      <p className={cx("mt-3 mb-0 whitespace-pre-line", isCase ? "text-[17px]" : "text-[15px] text-soft")}>{argument.body}</p>
      {argument.updateNote && (
        <p className="mt-3 mb-0 border-l-[3px] border-olive pl-3 text-[15px]">
          <b>Update{argument.updateNoteAt ? `, ${date(argument.updateNoteAt)}` : ""}:</b> {argument.updateNote}
        </p>
      )}

      <footer className="mt-4 flex flex-wrap items-center gap-2">
        {argument.isMine ? (
          <span className="num rounded-button bg-olive px-3 py-[7px] text-[15px]">
            Your case · {count(seconds)} {seconds === 1 ? "second" : "seconds"}
          </span>
        ) : (
          <button
            type="button"
            onClick={second}
            disabled={pending}
            aria-pressed={seconded}
            className={button(seconded ? "ink" : "paper", "sm")}
          >
            <SecondIcon filled={seconded} />
            {seconded ? "Seconded" : "Second"}
            <span className="num opacity-80">{count(seconds)}</span>
          </button>
        )}
        <button type="button" className={button("ghost", "sm", "border-transparent")} aria-expanded={repliesOpen} onClick={() => setRepliesOpen((o) => !o)}>
          {argument.replyCount > 0 ? `${count(argument.replyCount)} ${argument.replyCount === 1 ? "reply" : "replies"}` : "Reply"}
        </button>
        {!argument.isMine && <ReportButton argumentId={argument.id} />}
      </footer>
      {note && (
        <p role="status" className="mt-2 mb-0 text-sm text-soft">
          {note}
        </p>
      )}
      {repliesOpen && <Replies argumentId={argument.id} />}
    </article>
  );
}

function SecondIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path d="M12 4 4 13h5v7h6v-7h5z" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function ReportButton({ argumentId }: { argumentId: string }) {
  const viewer = useViewer();
  const openSheet = useSignInSheet();
  const [done, setDone] = useState(false);
  if (done) return <span className="text-sm text-muted">Reported. A marshal will look.</span>;
  return (
    <details className="relative ml-auto">
      <summary className="cursor-pointer list-none rounded-button px-2 py-1 text-sm text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
        Report
      </summary>
      <div className="absolute right-0 z-10 mt-1 grid w-52 gap-1 rounded-row border-[1.5px] border-ink bg-paper p-1.5 text-sm shadow-[3px_3px_0_var(--goats-ink)]">
        {["Abuse or harassment", "Real-world politics", "Spam", "Something else"].map((reason) => (
          <button
            key={reason}
            type="button"
            className="rounded-[8px] px-3 py-2 text-left hover:bg-olive"
            onClick={async () => {
              if (!viewer) return openSheet({ reason: "Sign in to report a case." });
              const r = await reportAction("argument", argumentId, reason);
              if (r.kind === "ok") setDone(true);
            }}
          >
            {reason}
          </button>
        ))}
      </div>
    </details>
  );
}

function Replies({ argumentId }: { argumentId: string }) {
  const viewer = useViewer();
  const openSheet = useSignInSheet();
  const [replies, setReplies] = useState<ReplyView[] | null>(null);
  const [body, setBody] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let live = true;
    listRepliesAction(argumentId).then((p) => live && setReplies(p.items));
    return () => {
      live = false;
    };
  }, [argumentId]);

  return (
    <div className="mt-4 border-t border-olive pt-3">
      {replies === null ? (
        <p className="m-0 text-sm text-muted">Loading replies…</p>
      ) : replies.length === 0 ? (
        <p className="m-0 text-sm text-muted">No replies yet.</p>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0">
          {replies.map((r) => (
            <ReplyItem key={r.id} reply={r} />
          ))}
        </ul>
      )}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!viewer) return openSheet({ reason: "Sign in to reply." });
          if (!body.trim()) return;
          startTransition(async () => {
            const r = await postReplyAction(argumentId, body);
            if (r.kind === "posted") {
              setReplies((rs) => [...(rs ?? []), r.reply]);
              setBody("");
            }
          });
        }}
      >
        <input
          aria-label="Write a reply"
          value={body}
          maxLength={1000}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Reply…"
          className="min-w-0 flex-1 rounded-button border-[1.5px] border-ink bg-butter px-3 py-2 text-[15px] focus:outline-2 focus:outline-offset-2 focus:outline-ink"
        />
        <button className={button("lilac", "sm")} disabled={pending || !body.trim()}>
          Reply
        </button>
      </form>
    </div>
  );
}

function ReplyItem({ reply }: { reply: ReplyView }) {
  const viewer = useViewer();
  const openSheet = useSignInSheet();
  const [liked, setLiked] = useState(reply.likedByMe);
  const likes = reply.likes + (liked && !reply.likedByMe ? 1 : 0) - (!liked && reply.likedByMe ? 1 : 0);
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
      <Avatar name={reply.author.username} index={reply.author.voterNumber} size="sm" />
      <div>
        <p className="m-0 text-sm">
          <a href={`/passport/${reply.author.username}`} className="font-semibold hover:underline">
            @{reply.author.username}
          </a>{" "}
          <span className="text-muted">· {date(reply.createdAt)}</span>
        </p>
        <p className="m-0 text-[15px]">{reply.body}</p>
        <button
          type="button"
          aria-pressed={liked}
          className="mt-1 text-[13px] text-muted hover:text-ink"
          onClick={() => {
            if (!viewer) return openSheet({ reason: "Sign in to like replies." });
            setLiked((l) => !l);
            likeReplyAction(reply.id);
          }}
        >
          {liked ? "Liked" : "Like"} · <span className="num">{likes}</span>
        </button>
      </div>
    </li>
  );
}
