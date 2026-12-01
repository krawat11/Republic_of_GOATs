import "server-only";
import type { Viewer } from "@/contracts/domain";
import { hasSupabase } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * The signed-in person, or null for a guest ("visitor"). Owner: Lead.
 *
 * This is the ONLY way server code learns who is acting. Pass `{ userId }` from it to engine
 * writes as the `actor`. It reads cookies, so with Cache Components on, call it inside a
 * <Suspense> boundary (or in a Server Action / Route Handler).
 */
export async function getViewer(): Promise<Viewer | null> {
  if (!hasSupabase) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;

  const admin = createSupabaseAdminClient();
  const { data: row, error } = await admin
    .from("users")
    .select("id, username, display_name, voter_number, role, email_verified_at, rulebook_seen_at, created_at, is_banned")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!row) return null;

  return {
    userId: row.id,
    username: row.username,
    displayName: row.display_name,
    voterNumber: Number(row.voter_number),
    role: row.role,
    emailVerified: Boolean(row.email_verified_at),
    rulebookSeenAt: row.rulebook_seen_at,
    createdAt: row.created_at,
  };
}

/** Throws when signed out. For server actions that must have a voter. */
export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) throw new Error("signed_out");
  return viewer;
}

/** Only a path on this site, so ?next= can never redirect somewhere else. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}
