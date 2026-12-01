"use client";

import Link from "next/link";
import { signOut } from "@/lib/auth-actions";
import { lexicon } from "@/copy";
import { button } from "../ui/styles";
import { voterNo } from "../format";
import { useSignInSheet } from "./SignInSheet";
import { useAuthMode, useViewer } from "./ViewerContext";

/** Right side of the nav: "Sign in" + "Get your passport" for guests, the voter's passport for voters. */
export function AccountNav() {
  const viewer = useViewer();
  const openSheet = useSignInSheet();
  const authMode = useAuthMode();

  if (viewer === undefined) {
    return <span className="inline-block h-[42px] w-[150px] rounded-button bg-olive/60" aria-hidden="true" />;
  }
  if (!viewer) {
    return (
      <div className="flex items-center gap-4">
        <button type="button" className="hidden font-medium hover:underline min-[821px]:inline" onClick={() => openSheet({ reason: "Welcome back. Sign in to vote." })}>
          {lexicon.signIn}
        </button>
        <button type="button" className={button("lilac", "md", "max-[600px]:px-3 max-[600px]:text-[15px]")} onClick={() => openSheet()}>
          Get your passport
        </button>
      </div>
    );
  }
  return (
    <details className="group relative">
      <summary className={button("lilac", "md", "list-none max-[600px]:px-3 max-[600px]:text-[15px] [&::-webkit-details-marker]:hidden")}>
        <span className="num">Voter #{voterNo(viewer.voterNumber)}</span>
        <span aria-hidden="true" className="text-xs transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="absolute right-0 z-20 mt-2 grid w-56 gap-1 rounded-row border-[1.5px] border-ink bg-paper p-2 shadow-[3px_3px_0_var(--goats-ink)]">
        <Link href={`/passport/${viewer.username}`} className="rounded-[8px] px-3 py-2 hover:bg-olive">
          My passport
          <small className="block text-muted">@{viewer.username}</small>
        </Link>
        <Link href="/ask" className="rounded-[8px] px-3 py-2 hover:bg-olive">
          Ask a question
        </Link>
        {authMode === "preview" ? (
          <form action="/dev/sign-in" method="get">
            <input type="hidden" name="as" value="guest" />
            <button className="w-full rounded-[8px] px-3 py-2 text-left hover:bg-olive">Sign out (preview)</button>
          </form>
        ) : (
          <form action={signOut}>
            <button className="w-full rounded-[8px] px-3 py-2 text-left hover:bg-olive">Sign out</button>
          </form>
        )}
      </div>
    </details>
  );
}
