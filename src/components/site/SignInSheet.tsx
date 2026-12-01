"use client";

import { createContext, use, useCallback, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { signInWithGoogle } from "@/lib/auth-actions";
import { blockMessages, lexicon } from "@/copy";
import { GoatMark } from "../brand/GoatMark";
import { button, display2 } from "../ui/styles";
import { useAuthMode } from "./ViewerContext";
import { PreviewSignIn } from "./PreviewSignIn";

/**
 * The sign-in sheet that slides up over the page when a guest tries to vote or second.
 * The vote box saves the typed answer before opening it (see VoteBox), so nothing is lost.
 */
type OpenArgs = { reason?: string; next?: string };
const SheetCtx = createContext<((args?: OpenArgs) => void) | null>(null);

export function useSignInSheet() {
  const open = use(SheetCtx);
  return open ?? (() => {});
}

export function SignInSheetProvider({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const [args, setArgs] = useState<OpenArgs>({});
  const authMode = useAuthMode();

  const open = useCallback((a: OpenArgs = {}) => {
    setArgs(a);
    ref.current?.showModal();
  }, []);
  const close = () => ref.current?.close();
  const next = args.next ?? pathname ?? "/";

  return (
    <SheetCtx value={open}>
      {children}
      <dialog
        ref={ref}
        aria-labelledby="sign-in-title"
        onClick={(e) => e.target === ref.current && close()}
        className="goats-sheet m-0 mt-auto w-full max-w-none bg-transparent p-0 backdrop:bg-[var(--goats-scrim)] sm:m-auto sm:max-w-[480px]"
      >
        <div className="rounded-t-[24px] border-[1.5px] border-b-0 border-ink bg-butter px-6 pt-6 pb-[calc(24px+env(safe-area-inset-bottom,0px))] sm:rounded-[24px] sm:border-b-[1.5px] sm:shadow-[var(--goats-shadow-popup)]">
          <div className="flex items-start gap-4">
            <GoatMark className="size-12 flex-none text-coral" />
            <div className="min-w-0 flex-1">
              <h2 id="sign-in-title" className={display2}>
                {lexicon.signUp}
              </h2>
              <p className="mt-2 text-soft">{args.reason ?? blockMessages.signed_out}</p>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="grid size-10 flex-none place-items-center rounded-full border-[1.5px] border-ink bg-paper text-xl leading-none"
            >
              ×
            </button>
          </div>

          <div className="mt-6 grid gap-3">
            {authMode === "google" && (
              <form action={signInWithGoogle}>
                <input type="hidden" name="next" value={next} />
                <button className={button("ink", "md", "w-full py-3")}>
                  <GoogleG /> Continue with Google
                </button>
              </form>
            )}
            {authMode === "preview" && (
              <>
                <PreviewSignIn as="firstSignUp" next={next} tone="ink">
                  Preview: sign up as a new voter
                </PreviewSignIn>
                <PreviewSignIn as="signedIn" next={next} tone="lilac">
                  Preview: sign in as Voter #412
                </PreviewSignIn>
                <p className="text-sm text-muted">
                  Sign-in isn&apos;t connected in this environment, so these buttons sign you in as a sample voter.
                </p>
              </>
            )}
            {authMode === "off" && <p className="text-sm text-muted">Sign-in isn&apos;t available here yet.</p>}
            <p className="text-sm text-muted">One account per person. Your vote is counted the moment you&apos;re back.</p>
          </div>
        </div>
      </dialog>
    </SheetCtx>
  );
}

function GoogleG() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden="true">
      <path fill="#fff" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z" />
      <path fill="#fff" fillOpacity=".85" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" />
      <path fill="#fff" fillOpacity=".7" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z" />
      <path fill="#fff" fillOpacity=".55" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6Z" />
    </svg>
  );
}
