"use client";

import { useState } from "react";
import type { BelowLine, BoardRow } from "@/contracts/domain";
import { voteMessages } from "@/copy";
import { Avatar } from "../ui/Avatar";
import { ShareBar } from "../ui/Bits";
import { Segmented } from "../ui/Segmented";
import { count, pct, plural } from "../format";
import { cx } from "../cx";

/**
 * The board: listed answers ranked by weighted share, with a toggle to the plain headcount
 * ("one person, one vote") so nobody can say voice hides the numbers. Server-rendered in the
 * weighted view, so the ranking is in the HTML with JavaScript off.
 */
export function Board({
  board,
  boardSize,
  belowLine,
  voters,
  answersInRunning,
}: {
  board: BoardRow[];
  boardSize: number;
  belowLine: BelowLine;
  voters: number;
  answersInRunning?: number;
}) {
  const [mode, setMode] = useState<"weighted" | "headcount">("weighted");
  const rows =
    mode === "weighted" ? board : [...board].sort((a, b) => b.headcountShare - a.headcountShare || b.people - a.people);
  const shareOf = (r: BoardRow) => (mode === "weighted" ? r.share : r.headcountShare);
  const top = rows[0] ? shareOf(rows[0]) : 0;

  const weightedLeader = board[0];
  const headLeader = [...board].sort((a, b) => b.headcountShare - a.headcountShare)[0];
  const split = weightedLeader && headLeader && weightedLeader.answerId !== headLeader.answerId;

  if (!board.length) {
    const inRunning = answersInRunning ?? belowLine.answers;
    return (
      <div className="rounded-card border border-dashed border-ink/40 bg-paper p-6">
        <p className="m-0 font-display text-[28px] leading-[1.1]">{inRunning > 0 ? "No seats won yet." : "An empty chamber."}</p>
        <p className="mt-2 mb-0 text-soft">{inRunning > 0 ? voteMessages.fewAnswers(inRunning) : voteMessages.emptyPoll}</p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[clamp(28px,3vw,36px)] leading-none">The board</h2>
        <Segmented
          label="How to count"
          tabs={[
            { key: "weighted", label: "Weighted" },
            { key: "headcount", label: "One person, one vote" },
          ]}
          onChange={(k) => setMode(k as "weighted" | "headcount")}
          className="text-[15px]"
        />
      </div>

      {split && (
        <p className="mb-4 rounded-row border border-ink bg-lilac px-4 py-3 text-[15px]">
          <b>Split decision.</b> {weightedLeader.name} leads the weighted count; {headLeader.name} leads the headcount. Both are shown because
          both are true.
        </p>
      )}

      <ol className="m-0 grid list-none gap-2.5 p-0" aria-label={mode === "weighted" ? "Weighted result" : "Headcount result"}>
        {rows.map((row, i) => {
          const lead = i === 0;
          return (
            <li
              key={row.answerId}
              id={mode === "weighted" ? `answer-${row.rank}` : undefined}
              className={cx(
                "grid grid-cols-[28px_auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-row border px-3 py-3 sm:px-4",
                lead ? "border-ink bg-paper" : "border-line bg-paper",
              )}
            >
              <span className={cx("num text-center font-display text-[26px] leading-none", lead ? "text-coral" : "text-muted")}>{i + 1}</span>
              <Avatar name={row.name} index={i} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{row.name}</span>
                <span className="num block text-[13px] text-muted">{plural(row.people, "person", "people")}</span>
              </span>
              <span className={cx("num text-right font-display leading-none", lead ? "text-[34px]" : "text-[26px]")}>{pct(shareOf(row))}</span>
              <ShareBar className="col-[3/-1] h-1.5" width={top ? shareOf(row) / top : 0} lead={lead} />
            </li>
          );
        })}
      </ol>

      {belowLine.answers > 0 && (
        <details className="group mt-2.5 rounded-row border border-line bg-paper px-4 py-3">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <span>
              <b className="num">{belowLine.answers}</b> more {belowLine.answers === 1 ? "answer" : "answers"} in the lobby
            </span>
            <span className="num text-sm text-muted">
              {pct(belowLine.share)} together <span className="inline-block transition-transform group-open:rotate-180" aria-hidden="true">▾</span>
            </span>
          </summary>
          <ShareBar className="mt-2 h-1.5" width={top ? belowLine.share / top : 0} />
          {belowLine.names.length > 0 && (
            <ul className="m-0 mt-3 flex list-none flex-wrap gap-1.5 p-0" aria-label="Answers in the lobby">
              {belowLine.names.map((n) => (
                <li key={n} className="rounded-full bg-olive px-3 py-[3px] text-sm">
                  {n}
                </li>
              ))}
              {belowLine.answers > belowLine.names.length && (
                <li className="px-1 py-[3px] text-sm text-muted">and {count(belowLine.answers - belowLine.names.length)} more</li>
              )}
            </ul>
          )}
          <p className="mt-3 mb-0 text-sm text-soft">
            Lobby answers are counted but don&apos;t get a percentage until they win a seat: 2% of the weighted vote and 5 people behind them
            {voters < 50 ? " (3 people in polls under 50 voters)" : ""}.
          </p>
        </details>
      )}

      <p className="mt-3 mb-0 text-sm text-muted">
        <span className="num">{count(boardSize)}</span> {boardSize === 1 ? "answer has" : "answers have"} won a seat ·{" "}
        <span className="num">{count(voters)}</span> voters
      </p>
    </div>
  );
}
