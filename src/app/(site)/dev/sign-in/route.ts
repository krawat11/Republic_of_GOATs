import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth";
import { PREVIEW_COOKIE, PREVIEW_RULEBOOK_COOKIE, previewAuth } from "../../_lib/viewer";

/**
 * Preview sign-in for fixture mode only (see _lib/viewer.ts). 404s once Supabase is configured.
 *   /dev/sign-in?as=firstSignUp&next=/football/...   a brand-new voter (the Rulebook shows once)
 *   /dev/sign-in?as=signedIn                         Voter #412
 *   /dev/sign-in?as=guest                            sign out
 */
export async function GET(request: NextRequest) {
  if (!previewAuth) return new NextResponse("Not found", { status: 404 });
  const as = request.nextUrl.searchParams.get("as");
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));
  const res = NextResponse.redirect(new URL(next, request.url));
  const opts = { path: "/", httpOnly: true, sameSite: "lax" as const, maxAge: 60 * 60 * 24 * 7 };
  res.cookies.delete(PREVIEW_RULEBOOK_COOKIE);
  if (as === "signedIn" || as === "firstSignUp") res.cookies.set(PREVIEW_COOKIE, as, opts);
  else res.cookies.delete(PREVIEW_COOKIE);
  return res;
}
