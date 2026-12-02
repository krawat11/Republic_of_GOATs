"use client";

import { useId, useState } from "react";
import { cx } from "../cx";

/** The olive segmented control from the render, as accessible tabs over pre-rendered panels. */
export function Segmented({
  tabs,
  label,
  initial,
  onChange,
  className,
}: {
  tabs: { key: string; label: string }[];
  label: string;
  initial?: string;
  onChange?: (key: string) => void;
  className?: string;
}) {
  const [on, setOn] = useState(initial ?? tabs[0]?.key);
  const id = useId();
  return (
    <div role="tablist" aria-label={label} className={cx("flex max-w-full overflow-x-auto rounded-[12px] bg-olive p-1", className)} id={id}>
      {tabs.map((t) => (
        <button
          key={t.key}
          role="tab"
          type="button"
          aria-selected={on === t.key}
          onClick={() => {
            setOn(t.key);
            onChange?.(t.key);
          }}
          className={cx(
            "rounded-[9px] px-[14px] py-2 font-semibold whitespace-nowrap",
            on === t.key ? "bg-paper shadow-[0_1px_0_rgb(0_0_0/.08)]" : "hover:bg-paper/50",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
