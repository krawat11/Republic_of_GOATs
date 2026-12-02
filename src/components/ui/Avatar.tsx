import { initials } from "../format";
import { cx } from "../cx";

/** The three avatar tints, used in turn. No photos of real people, ever. */
const TINTS = ["bg-coral-tint", "bg-lilac", "bg-sage"] as const;

export function Avatar({
  name,
  index = 0,
  size = "md",
  className,
}: {
  name: string;
  /** Position in the list; picks the tint in turn. */
  index?: number;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "grid flex-none place-items-center rounded-full border-ink font-semibold text-ink",
        size === "sm" && "size-[26px] border text-[11px]",
        size === "md" && "size-[30px] border-[1.5px] text-[12px]",
        size === "lg" && "size-[44px] border-[1.5px] text-[15px]",
        TINTS[((index % 3) + 3) % 3],
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
