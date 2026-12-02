"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { requireViewer, safeNextPath } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Sign-in and account server actions. Owner: Lead. Interface calls these from the sign-in
 * sheet and the nav; it never talks to Supabase Auth directly.
 *
 * Keeping a guest's typed answer through sign-in: pass the poll path as `next`. The vote box
 * stores the draft (answer + case) in sessionStorage before calling this, and submits it when
 * the person lands back on `next`.
 */

async function origin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : publicEnv.siteUrl;
}

/** Google is the sign-in method at Gate A. Email magic links arrive at Gate C, Apple after launch. */
export async function signInWithGoogle(formData: FormData) {
  const next = safeNextPath(formData.get("next")?.toString());
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}`,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect(`/auth/sign-in?error=google&next=${encodeURIComponent(next)}`);
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
}

/** Called when the person closes the first-sign-up Rulebook ("Got it, take me to my vote"). */
export async function markRulebookSeen() {
  const viewer = await requireViewer();
  if (viewer.rulebookSeenAt) return;
  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("users")
    .update({ rulebook_seen_at: new Date().toISOString() })
    .eq("id", viewer.userId)
    .is("rulebook_seen_at", null);
  if (error) throw error;
}
