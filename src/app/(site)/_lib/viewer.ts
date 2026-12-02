import "server-only";
import { cookies } from "next/headers";
import type { Viewer } from "@/contracts/domain";
import { fixtures } from "@fixtures";
import { getViewer } from "@/lib/auth";
import { hasSupabase } from "@/lib/env";
import { dataSource } from "@/server";
import type { AuthMode } from "@/components/site/ViewerContext";

/**
 * Preview sign-in: when Supabase isn't configured AND the site runs on fixtures, a cookie set by
 * /dev/sign-in lets anyone click through the signed-in flows as a fixture voter. It switches
 * itself off the moment real sign-in exists, so it can never shadow a real account, and never
 * runs on the Vercel production deployment.
 */
export const previewAuth = !hasSupabase && dataSource === "fixtures" && process.env.VERCEL_ENV !== "production";
export const authMode: AuthMode = hasSupabase ? "google" : previewAuth ? "preview" : "off";

export const PREVIEW_COOKIE = "goats_preview_voter";
export const PREVIEW_RULEBOOK_COOKIE = "goats_preview_rulebook_seen";

/** Use this instead of getViewer() in Interface code. Reads cookies: call inside <Suspense>. */
export async function getSiteViewer(): Promise<Viewer | null> {
  if (!previewAuth) return getViewer();
  const jar = await cookies();
  const as = jar.get(PREVIEW_COOKIE)?.value;
  if (as === "signedIn") return fixtures.viewer.signedIn;
  if (as === "firstSignUp") {
    const seen = jar.get(PREVIEW_RULEBOOK_COOKIE)?.value;
    return { ...fixtures.viewer.firstSignUp, rulebookSeenAt: seen ?? null };
  }
  return null;
}
