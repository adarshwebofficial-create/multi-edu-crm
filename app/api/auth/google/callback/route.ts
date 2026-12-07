import { NextRequest, NextResponse } from "next/server";
import { loginWithGoogle, loginWithGoogleStudent } from "@/lib/server/auth-service";
import { landingRouteForSession } from "@/lib/server/auth-utils";
import { logger } from "@/lib/server/logger";

/**
 * GET /api/auth/google/callback
 * Google redirects here after the user approves the OAuth consent screen.
 * The OAuth `state` param (set by /api/auth/google) routes the flow:
 * "student" → student registration/login, anything else (default "owner") →
 * the original institute-owner behavior, unchanged.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code  = searchParams.get("code");
  const error = searchParams.get("error");
  const state = searchParams.get("state") ?? "owner";

  // Build origins from the actual request — same as the initiation route
  const requestUrl  = new URL(req.url);
  const origin      = requestUrl.origin;
  const redirectUri = `${origin}/api/auth/google/callback`;

  // User denied Google consent
  if (error || !code) {
    logger.warn("Google OAuth cancelled or denied", { error });
    return NextResponse.redirect(`${origin}/login?error=google_cancelled`);
  }

  if (state === "student") {
    try {
      const result = await loginWithGoogleStudent(code, redirectUri);
      if (result.action === "session_portal") {
        const destination = landingRouteForSession(result.session);
        return NextResponse.redirect(`${origin}${destination}`);
      }
      return NextResponse.redirect(`${origin}${result.to}`);
    } catch (err: any) {
      logger.error("Google OAuth student callback failed", { message: err?.message });

      const errCode = err?.code ?? "";
      const errorParam =
        errCode === "E_ACCOUNT_SUSPENDED"    ? "google_suspended"    :
        errCode === "E_ACCOUNT_BANNED"       ? "google_banned"       :
        errCode === "E_INSTITUTE_INACTIVE"   ? "google_no_membership":
        "google_failed";

      return NextResponse.redirect(`${origin}/login?error=${errorParam}`);
    }
  }

  try {
    const sessionInfo = await loginWithGoogle(code, redirectUri);
    const destination = landingRouteForSession(sessionInfo);
    return NextResponse.redirect(`${origin}${destination}`);
  } catch (err: any) {
    logger.error("Google OAuth callback failed", { message: err?.message });

    const errCode = err?.code ?? "";
    const errorParam =
      errCode === "E_ACCOUNT_SUSPENDED"    ? "google_suspended"    :
      errCode === "E_ACCOUNT_BANNED"       ? "google_banned"       :
      errCode === "E_NO_ACTIVE_MEMBERSHIP" ? "google_no_membership":
      "google_failed";

    return NextResponse.redirect(`${origin}/login?error=${errorParam}`);
  }
}
