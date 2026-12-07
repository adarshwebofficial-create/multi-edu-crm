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

  const appUrl     = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const redirectUri = `${appUrl}/api/auth/google/callback`;

  // User denied Google consent
  if (error || !code) {
    logger.warn("Google OAuth cancelled or denied", { error });
    return NextResponse.redirect(`${appUrl}/login?error=google_cancelled`);
  }

  try {
    const sessionInfo = await loginWithGoogle(code, redirectUri);

    // Determine where to send the user (onboarding / subscribe / dashboard)
    const destination = landingRouteForSession(sessionInfo);

    return NextResponse.redirect(`${appUrl}${destination}`);
  } catch (err: any) {
    logger.error("Google OAuth callback failed", { message: err?.message });

    const code = err?.code ?? "";
    const errorParam =
      code === "E_ACCOUNT_SUSPENDED" ? "google_suspended" :
      code === "E_ACCOUNT_BANNED"    ? "google_banned" :
      code === "E_NO_ACTIVE_MEMBERSHIP" ? "google_no_membership" :
      "google_failed";

    return NextResponse.redirect(`${appUrl}/login?error=${errorParam}`);
  }
}
