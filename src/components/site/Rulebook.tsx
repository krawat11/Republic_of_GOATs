"use client";

import { createContext, use, useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { rulebook } from "@/copy";
import { BookIcon, Seal } from "../brand/GoatMark";
import { button, display2 } from "../ui/styles";
import { cx } from "../cx";
import { voterNo } from "../format";
import { useViewer } from "./ViewerContext";

/**
 * The Rulebook pop-up. Opens from the top-nav link on every page, never on its own, with one
 * exception: the end of a first sign-up (viewer.rulebookSeenAt is null) shows it once, closed by
 * "Got it, take me to my vote". Closing that one stamps rulebook_seen_at via `markSeen`.
 */
type Ctx = {
  open: () => void;
  /** True while a first sign-up still has to see the Rulebook. The vote box waits for it. */
  firstSignUpPending: boolean;
};
const RulebookCtx = createContext<Ctx | null>(null);

export function useRulebook(): Ctx {
  return use(RulebookCtx) ?? { open: () => {}, firstSignUpPending: false };
}

export function RulebookProvider({
  content,
  markSeen,
  children,
}: {
  /** <RulebookContent />, rendered on the server. */
  content: React.ReactNode;
  markSeen: () => Promise<void>;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const viewer = useViewer();
  const [mode, setMode] = useState<"normal" | "signup">("normal");
  const [dismissed, setDismissed] = useState(false);
  const [, startTransition] = useTransition();
  const firstSignUpPending = Boolean(viewer && !viewer.rulebookSeenAt && !dismissed);

  const open = useCallback(() => {
    setMode("normal");
    ref.current?.showModal();
  }, []);

  // The one time it opens by itself.
  useEffect(() => {
    if (firstSignUpPending && !ref.current?.open) {
      setMode("signup");
      ref.current?.showModal();
    }
  }, [firstSignUpPending]);

  const onClose = () => {
    document.body.style.overflow = "";
    if (mode === "signup") {
      setDismissed(true);
      setMode("normal");
      startTransition(() => markSeen());
    }
  };

  return (
    <RulebookCtx value={{ open, firstSignUpPending }}>
      {children}
      <dialog
        ref={ref}
        aria-labelledby="rulebook-title"
        onClose={onClose}
        onClick={(e) => e.target === ref.current && ref.current?.close()}
        className="goats-popup m-auto max-h-[min(88svh,860px)] w-[min(760px,calc(100%-32px))] max-w-none overflow-hidden rounded-[24px] border-[1.5px] border-ink bg-butter p-0 text-ink shadow-[var(--goats-shadow-popup)] backdrop:bg-[var(--goats-scrim)] open:flex open:flex-col"
      >
        {mode === "signup" && viewer && (
          <p className="m-0 bg-coral px-6 py-2 text-sm font-semibold">{rulebook.firstSignUpBanner(voterNo(viewer.voterNumber))}</p>
        )}
        <header className="flex items-center gap-4 border-b border-line bg-lilac px-6 pt-[22px] pb-4">
          <Seal id="rulebook" eye="var(--goats-lilac)" className="size-[58px] flex-none text-coral" />
          <div className="min-w-0">
            <h2 id="rulebook-title" className={display2}>
              {rulebook.title}
            </h2>
            <p className="mt-1 mb-0 text-sm text-soft">{rulebook.subtitle}</p>
          </div>
          <form method="dialog" className="ml-auto self-start">
            <button aria-label="Close" className="grid size-10 place-items-center rounded-full border-[1.5px] border-ink bg-paper text-xl leading-none">
              ×
            </button>
          </form>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-2">{content}</div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-paper px-6 pt-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))]">
          <span className="text-sm text-muted">
            Questions? Read the full{" "}
            <Link href="/methodology" className="underline" onClick={() => ref.current?.close()}>
              methodology
            </Link>
            .
          </span>
          <form method="dialog">
            {/* The coral here is the one place it isn't a vote button: it's the vote's doorway after sign-up. */}
            <button className={button(mode === "signup" ? "coral" : "lilac")} autoFocus>
              {mode === "signup" ? rulebook.closeButtonFirstSignUp : rulebook.closeButton}
            </button>
          </form>
        </footer>
      </dialog>
    </RulebookCtx>
  );
}

/** The top-nav link. Stands out with a coral outline, as in the Almanac render. */
export function RulebookLink({ className }: { className?: string }) {
  const { open } = useRulebook();
  return (
    <button
      type="button"
      onClick={open}
      aria-haspopup="dialog"
      className={cx(
        "inline-flex items-center gap-2 rounded-full border-[1.5px] border-coral bg-transparent px-[14px] py-2 max-[600px]:px-3 font-semibold text-ink hover:bg-coral-wash",
        className,
      )}
    >
      <BookIcon className="size-[18px] text-coral" />
      Rulebook
    </button>
  );
}
