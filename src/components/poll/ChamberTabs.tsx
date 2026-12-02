"use client";

import { useEffect, useState } from "react";
import type { PollCard } from "@/contracts/domain";
import { getForYouAction } from "@/app/(site)/actions";
import { Segmented } from "../ui/Segmented";
import { sectionTitle } from "../ui/styles";
import { PollGrid } from "./PollCard";
import { useViewer } from "../site/ViewerContext";

type Row = { key: string; label: string; polls: PollCard[]; empty?: string };

/** "In the chamber": the landing rows behind one segmented control. "For you" joins once signed in. */
export function ChamberTabs({ rows }: { rows: Row[] }) {
  const viewer = useViewer();
  const [on, setOn] = useState(rows[0]?.key);
  const [forYou, setForYou] = useState<PollCard[] | null>(null);

  useEffect(() => {
    if (!viewer) return;
    let live = true;
    getForYouAction().then((r) => live && setForYou(r));
    return () => {
      live = false;
    };
  }, [viewer]);

  const all: Row[] = viewer ? [...rows, { key: "for-you", label: "For you", polls: forYou ?? [], empty: forYou ? "Vote in a few polls and this fills up." : "Loading…" }] : rows;
  const active = all.find((r) => r.key === on) ?? all[0];

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h2 className={sectionTitle}>In the chamber</h2>
        <Segmented key={viewer ? "v" : "g"} label="Sort polls" tabs={all} initial={active?.key} onChange={setOn} />
      </div>
      <div role="tabpanel" aria-label={active?.label}>
        {active && active.polls.length > 0 ? <PollGrid polls={active.polls} /> : <p className="text-muted">{active?.empty}</p>}
      </div>
    </>
  );
}
