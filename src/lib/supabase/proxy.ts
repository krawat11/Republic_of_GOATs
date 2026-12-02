import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasSupabase, publicEnv } from "@/lib/env";

/**
 * Keeps the Supabase session fresh. Called from src/proxy.ts.
 * Guests (no auth cookie) skip it entirely, so their pages stay cacheable at the edge.
 */
export async function refreshSession(request: NextRequest) {
  const response = NextResponse.next({ request });
  const hasAuthCookie = request.cookies.getAll().some((c) => c.name.startsWith("sb-"));
  if (!hasSupabase || !hasAuthCookie) return response;

  let next = response;
  const supabase = createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        next = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => next.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => next.headers.set(key, value));
      },
    },
  });
  // Validates the JWT and refreshes it when needed. Do not put code between createServerClient
  // and this call.
  await supabase.auth.getClaims();
  return next;
}
