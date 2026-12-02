import Link from "next/link";
import type { PollCard as PollCardData } from "@/contracts/domain";
import { voteMessages } from "@/copy";
import { Avatar } from "../ui/Avatar";
import { Badge, ShareBar } from "../ui/Bits";
import { button, card } from "../ui/styles";
import { compact, pct, plural } from "../format";
import { cx } from "../cx";

/**
 * A poll in a grid. Question, top 3 with share bars, voters, cases, state and badge. The whole
 * card opens the poll (the question link is stretched over it).
 */
export function PollCard({ poll, size = "md", className }: { poll: PollCardData; size?: "md" | "lg"; className?: string }) {
  const leader = poll.top[0]?.share ?? 0;
  return (
    <article className={cx(card, "relative flex flex-col gap-[14px] p-[22px] transition-shadow hover:shadow-[3px_3px_0_var(--goats-ink)]", className)}>
      <div className="flex items-center justify-between gap-3 text-sm text-muted">
        <span>{poll.category.name}</span>
        {poll.badge ? <Badge badge={poll.badge} /> : <span className="num">{plural(poll.arguments, "case")}</span>}
      </div>
      <h3 className={cx("font-display leading-[1.08]", size === "lg" ? "text-[clamp(28px,3vw,34px)]" : "text-[26px]")}>
        <Link href={poll.path} className="after:absolute after:inset-0 after:rounded-card focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ink">
          {poll.question}
        </Link>
      </h3>
      {poll.top.length > 0 ? (
        <ol className="grid gap-3 text-[15px]">
          {poll.top.map((row, i) => (
            <li key={row.answerId} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-[10px] gap-y-[5px]">
              <Avatar name={row.name} index={i} size="sm" />
              <span className="truncate">{row.name}</span>
              <span className="num font-semibold">{pct(row.share)}</span>
              <ShareBar className="col-[2/-1]" width={leader ? row.share / leader : 0} lead={i === 0} />
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-[15px] text-soft">
          {poll.answersInRunning > 0 ? voteMessages.fewAnswers(poll.answersInRunning) : voteMessages.emptyPoll}
        </p>
      )}
      <div className="mt-auto flex items-center justify-between gap-3 text-sm text-muted">
        <span className="num">{compact(poll.voters)} voters</span>
        <span className={button("lilac", "sm", "relative z-[1] pointer-events-none")} aria-hidden="true">
          Vote
        </span>
      </div>
    </article>
  );
}

export function PollGrid({ polls, className }: { polls: PollCardData[]; className?: string }) {
  return (
    <div className={cx("grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-4", className)}>
      {polls.map((p) => (
        <PollCard key={p.slug} poll={p} />
      ))}
    </div>
  );
}

/** A horizontal shelf (category subtopics). Scrolls sideways on phones, snaps per card. */
export function PollShelf({ polls }: { polls: PollCardData[] }) {
  return (
    <div className="-mx-[max(var(--goats-gutter),16px)] overflow-x-auto px-[max(var(--goats-gutter),16px)] pb-2 [scroll-snap-type:x_mandatory] [scrollbar-width:thin]">
      <div className="flex gap-4">
        {polls.map((p) => (
          <PollCard key={p.slug} poll={p} className="w-[min(320px,82vw)] flex-none [scroll-snap-align:start]" />
        ))}
      </div>
    </div>
  );
}
