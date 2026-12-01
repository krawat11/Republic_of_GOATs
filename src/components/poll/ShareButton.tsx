"use client";

import { useState } from "react";

/** Native share sheet where there is one, copy-link otherwise. Share images are Discovery's. */
export function ShareButton({ path, question }: { path: string; question: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="font-semibold text-ink underline underline-offset-2"
      onClick={async () => {
        const url = new URL(path, window.location.origin).toString();
        if (navigator.share) {
          try {
            await navigator.share({ title: question, url });
            return;
          } catch {
            /* cancelled */
          }
        }
        await navigator.clipboard?.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? "Link copied" : "Share this poll"}
    </button>
  );
}
