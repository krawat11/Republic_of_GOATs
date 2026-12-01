import type { PollBadge } from "@/contracts/domain";
import { cx } from "../cx";

/** Pill label with a coral dot, as on "Today's Daily Ballot". */
export function Kicker({ children, className, dot = true }: { children: React.ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-2 rounded-full bg-butter px-3 py-[5px] text-sm font-semibold", className)}>
      {dot && <i className="size-2 rounded-full bg-coral" aria-hidden="true" />}
      {children}
    </span>
  );
}

/** Olive pill. Links and filters. */
export function Chip({ children, className, active }: { children: React.ReactNode; className?: string; active?: boolean }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-[5px] text-sm",
        active ? "bg-ink text-butter" : "bg-olive text-ink",
        className,
      )}
    >
      {children}
    </span>
  );
}

const badgeText: Record<PollBadge, string> = {
  neck_and_neck: "Neck and neck",
  new_number_one: "New #1",
  daily: "Daily Ballot",
};

export function Badge({ badge }: { badge: PollBadge }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full border px-2 py-[1px] text-[12px] font-semibold tracking-wide whitespace-nowrap",
        badge === "daily" ? "border-ink bg-lilac" : "border-ink/40 bg-butter",
      )}
    >
      {badgeText[badge]}
    </span>
  );
}

/** A share bar. `lead` paints it coral (the #1 answer only). `width` is 0..1 of the track. */
export function ShareBar({ width, lead, className }: { width: number; lead?: boolean; className?: string }) {
  const w = Math.max(0, Math.min(1, width));
  return (
    <span className={cx("block h-1 overflow-hidden rounded-full bg-olive", className)} aria-hidden="true">
      <span className={cx("block h-full rounded-full", lead ? "bg-coral" : "bg-bar")} style={{ width: `${w * 100}%` }} />
    </span>
  );
}
