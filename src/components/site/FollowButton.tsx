"use client";

import { useState, useTransition } from "react";
import { setFollowAction } from "@/app/(site)/actions";
import { button } from "../ui/styles";
import { useSignInSheet } from "./SignInSheet";
import { useViewer } from "./ViewerContext";

export function FollowButton({ categorySlug, categoryName, initial }: { categorySlug: string; categoryName: string; initial: boolean }) {
  const viewer = useViewer();
  const openSheet = useSignInSheet();
  const [following, setFollowing] = useState(initial);
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={following}
      disabled={pending}
      className={button(following ? "ink" : "lilac")}
      onClick={() => {
        if (!viewer) return openSheet({ reason: `Sign in to follow ${categoryName}. New polls there show up in your "For you" row.` });
        const next = !following;
        setFollowing(next);
        startTransition(async () => {
          const r = await setFollowAction(categorySlug, next);
          if (r.kind !== "ok") setFollowing(!next);
        });
      }}
    >
      {following ? "Following" : `Follow ${categoryName}`}
    </button>
  );
}
