"use client";

import { button } from "../ui/styles";
import { useRulebook } from "./Rulebook";
import { useSignInSheet } from "./SignInSheet";
import { useAuthMode, useViewer } from "./ViewerContext";
import { PreviewSignIn } from "./PreviewSignIn";

/** Gallery-only: open the pop-ups and switch preview voters. */
export function GalleryActions() {
  const { open } = useRulebook();
  const openSheet = useSignInSheet();
  const viewer = useViewer();
  const mode = useAuthMode();
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <button type="button" className={button("lilac")} onClick={open}>
        Open the Rulebook
      </button>
      <button type="button" className={button("lilac")} onClick={() => openSheet({ reason: "Sign in to count your vote for Lionel Messi." })}>
        Open the sign-in sheet
      </button>
      {mode === "preview" && (
        <>
          <PreviewSignIn as="firstSignUp" next="/dev/components">
            Preview first sign-up
          </PreviewSignIn>
          <PreviewSignIn as="signedIn" next="/dev/components">
            Preview Voter #412
          </PreviewSignIn>
          <PreviewSignIn as="guest" next="/dev/components" tone="ghost">
            Back to guest
          </PreviewSignIn>
        </>
      )}
      <span className="text-sm text-muted">Now viewing as: {viewer === undefined ? "…" : viewer ? `@${viewer.username}` : "guest"}</span>
    </div>
  );
}
