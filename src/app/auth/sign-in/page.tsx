/**
 * Minimal sign-in page (Lead) so Google sign-in can be tested at Gate A. Interface builds the
 * real sign-in sheet that slides up over the poll; it calls the same `signInWithGoogle` action.
 */
import type { Metadata } from "next";
import { Suspense } from "react";
import { signInWithGoogle } from "@/lib/auth-actions";
import { safeNextPath } from "@/lib/auth";
import { hasSupabase } from "@/lib/env";

export const metadata: Metadata = { title: "Register to vote", robots: { index: false } };

export default function SignInPage({ searchParams }: PageProps<"/auth/sign-in">) {
  return (
    <main className="mx-auto grid min-h-svh max-w-md place-content-center gap-6 px-4">
      <h1 className="font-display text-5xl leading-none">Register to vote</h1>
      <p className="text-soft">It takes 20 seconds and there&apos;s no anthem.</p>
      <Suspense>
        <SignInForm searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function SignInForm({ searchParams }: Pick<PageProps<"/auth/sign-in">, "searchParams">) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);
  const error = typeof params.error === "string" ? params.error : null;
  return (
    <form action={signInWithGoogle} className="grid gap-3">
      <input type="hidden" name="next" value={next} />
      <button
        disabled={!hasSupabase}
        className="rounded-button border-[1.5px] border-ink bg-ink px-[18px] py-3 font-semibold text-butter disabled:opacity-50"
      >
        Continue with Google
      </button>
      {!hasSupabase && <p className="text-sm text-muted">Supabase isn&apos;t configured in this environment yet.</p>}
      {error && <p className="text-sm">Sign-in didn&apos;t finish. Please try again.</p>}
    </form>
  );
}
