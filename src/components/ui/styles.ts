import { cx } from "../cx";

/**
 * Button looks, as class strings so they work on <button>, <a> and <Link> alike.
 * lilac = default, ink = dark, coral = the vote button ONLY (token rule), ghost = outline.
 */
export type ButtonTone = "lilac" | "ink" | "coral" | "ghost" | "paper";

const tones: Record<ButtonTone, string> = {
  lilac: "bg-lilac text-ink hover:brightness-[.97]",
  ink: "bg-ink text-butter hover:bg-[#333]",
  coral: "bg-coral text-ink hover:brightness-[1.04]",
  ghost: "bg-transparent text-ink hover:bg-olive/60",
  paper: "bg-paper text-ink hover:bg-olive/50",
};

export function button(tone: ButtonTone = "lilac", size: "md" | "sm" = "md", extra?: string): string {
  return cx(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-button border-[1.5px] border-ink font-semibold",
    "transition-[filter,background-color] disabled:cursor-not-allowed disabled:opacity-50",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
    size === "md" ? "px-[18px] py-[10px]" : "px-[14px] py-[7px] text-[15px]",
    tones[tone],
    extra,
  );
}

/** Page band: side gutter never below 16px, honours the notch. */
export const band =
  "px-[max(var(--goats-gutter),env(safe-area-inset-left,0px))] [padding-right:max(var(--goats-gutter),env(safe-area-inset-right,0px))]";
export const wrap = "mx-auto w-full max-w-[var(--goats-max-width)]";

export const displayHero = "font-display text-[length:var(--goats-display-hero)] leading-[.95] tracking-[-0.025em]";
export const display1 = "font-display text-[length:var(--goats-display-1)] leading-none tracking-[-0.02em]";
export const display2 = "font-display text-[length:var(--goats-display-2)] leading-none";
export const sectionTitle = "font-display text-[clamp(34px,4vw,54px)] leading-none tracking-[-0.02em]";

export const card = "rounded-card border border-line bg-paper";
export const input =
  "w-full rounded-row border-[1.5px] border-ink bg-paper px-4 py-3 text-base text-ink placeholder:text-muted focus:outline-2 focus:outline-offset-2 focus:outline-ink";
