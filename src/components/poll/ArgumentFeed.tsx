"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { ArgumentSort, ArgumentView, BoardRow, Page } from "@/contracts/domain";
import { listArgumentsAction } from "@/app/(site)/actions";
import { Segmented } from "../ui/Segmented";
import { button } from "../ui/styles";
import { cx } from "../cx";
import { count } from "../format";
import { useViewer } from "../site/ViewerContext";
import { ArgumentCard } from "./ArgumentCard";

/**
 * The cases under a poll. The first page arrives server-rendered (guest view, crawlable); once the
 * viewer is known it refetches so "Seconded" states are right, and "Other side" appears.
 */
export function ArgumentFeed({
  pollSlug,
  initial,
  board,
  total,
}: {
  pollSlug: string;
  initial: Page<ArgumentView>;
  board: BoardRow[];
  total: number;
}) {
  const viewer = useViewer();
  const [sort, setSort] = useState<ArgumentSort>("top");
  const [answerId, setAnswerId] = useState<string | undefined>(undefined);
  const [page, setPage] = useState(initial);
  const [pending, startTransition] = useTransition();
  const first = useRef(true);

  const load = useCallback(
    (opts: { sort: ArgumentSort; answerId?: string; cursor?: string }) => {
      startTransition(async () => {
        const next = await listArgumentsAction(pollSlug, opts);
        setPage((prev) => (opts.cursor ? { items: [...prev.items, ...next.items], nextCursor: next.nextCursor } : next));
      });
    },
    [pollSlug],
  );

  useEffect(() => {
    if (first.current && viewer === undefined) return;
    if (first.current && viewer === null && sort === "top" && !answerId) {
      first.current = false;
      return;
    }
    first.current = false;
    load({ sort, answerId });
  }, [viewer, sort, answerId, load]);

  useEffect(() => {
    const onChange = (e: Event) => (e as CustomEvent).detail === pollSlug && load({ sort, answerId });
    window.addEventListener("goats:arguments-changed", onChange);
    return () => window.removeEventListener("goats:arguments-changed", onChange);
  }, [pollSlug, sort, answerId, load]);

  const tabs = [
    { key: "top", label: "Top" },
    { key: "new", label: "New" },
    ...(viewer ? [{ key: "other_side", label: "Other side" }] : []),
  ];

  return (
    <section aria-labelledby="cases-title">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h2 id="cases-title" className="font-display text-[clamp(28px,3vw,36px)] leading-none">
          The cases <span className="num text-muted">{count(total)}</span>
        </h2>
        <Segmented key={viewer ? "v" : "g"} label="Sort cases" tabs={tabs} initial={sort} onChange={(k) => setSort(k as ArgumentSort)} className="text-[15px]" />
      </div>

      {board.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by answer">
          <FilterChip active={!answerId} onClick={() => setAnswerId(undefined)}>
            All answers
          </FilterChip>
          {board.slice(0, 6).map((b) => (
            <FilterChip key={b.answerId} active={answerId === b.answerId} onClick={() => setAnswerId(b.answerId)}>
              {b.name}
            </FilterChip>
          ))}
        </div>
      )}

      <div className={cx("grid gap-3 transition-opacity", pending && "opacity-60")} aria-busy={pending}>
        {page.items.length === 0 ? (
          <p className="rounded-card border border-dashed border-ink/40 bg-paper p-6 text-soft">
            {sort === "other_side" ? "Nobody on the other side has made a case yet." : "No cases yet. Vote and make the first one."}
          </p>
        ) : (
          page.items.map((a) => <ArgumentCard key={a.id} argument={a} leaderAnswerId={board[0]?.answerId} />)
        )}
      </div>

      {page.nextCursor && (
        <button type="button" className={button("paper", "md", "mt-4 w-full")} disabled={pending} onClick={() => load({ sort, answerId, cursor: page.nextCursor! })}>
          More cases
        </button>
      )}
    </section>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx("rounded-full px-3 py-[5px] text-sm", active ? "bg-ink text-butter" : "bg-olive hover:bg-[#d8d8c0]")}
    >
      {children}
    </button>
  );
}
