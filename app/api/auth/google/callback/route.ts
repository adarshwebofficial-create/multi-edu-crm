import { NextRequest, NextResponse } from "next/server";
import { loginWithGoogle } from "@/lib/server/auth-service";
import { landingRouteForSession } from "@/lib/server/auth-utils";
import { logger } from "@/lib/server/logger";

/**
 * GET /api/auth/google/callback
 * Google redirects here after the user approves the OAuth consent screen.
 * We exchange the code for a session and redirect to the dashboard.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code  = searchParams.get("code");
  const error = searchParams.get("error");

  // Build origins from the actual request — same as the initiation route
  const requestUrl  = new URL(req.url);
  const origin      = requestUrl.origin;
  const redirectUri = `${origin}/api/auth/google/callback`;

  // User denied Google consent
  if (error || !code) {
    logger.warn("Google OAuth cancelled or denied", { error });
    return NextResponse.redirect(`${origin}/login?error=google_cancelled`);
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
