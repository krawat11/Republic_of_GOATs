/**
 * Environment variables, read in one place. Secrets live in Vercel and Supabase settings,
 * never in the repo. See .env.example and docs/setup.md.
 */
export const publicEnv = {
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  // New Supabase projects call it the publishable key; older ones the anon key. Either works.
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
};

export const hasSupabase = Boolean(publicEnv.supabaseUrl && publicEnv.supabaseKey);

/** Server-only values. Throws when read without being set, so a missing key fails loudly. */
export type ServerEnvName =
  | "SUPABASE_SECRET_KEY"
  | "DATABASE_URL"
  | "ANTHROPIC_API_KEY"
  | "VOYAGE_API_KEY"
  | "INNGEST_EVENT_KEY"
  | "INNGEST_SIGNING_KEY";

export function serverEnv(name: ServerEnvName): string {
  const value =
    process.env[name] ?? (name === "SUPABASE_SECRET_KEY" ? process.env.SUPABASE_SERVICE_ROLE_KEY : undefined);
  if (!value) throw new Error(`${name} is not set. See docs/setup.md.`);
  return value;
}

/** Like serverEnv, but returns null instead of throwing (for optional services such as the Clerk). */
export function optionalServerEnv(name: ServerEnvName): string | null {
  try {
    return serverEnv(name);
  } catch {
    return null;
  }
}
