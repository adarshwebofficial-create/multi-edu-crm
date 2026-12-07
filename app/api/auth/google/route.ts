import { NextRequest, NextResponse } from "next/server";

/**
 * GET /api/auth/google
 * Redirects the user to Google's OAuth consent screen.
 */
export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID;

  if (!clientId) {
    return NextResponse.json(
      { success: false, error: { message: "Google OAuth is not configured." } },
      { status: 503 }
    );
  }

  // Build redirect URI from the actual incoming request origin.
  // This is always correct — whether running on localhost, Vercel preview,
  // or production — as long as the same origin is registered in Google Console.
  const requestUrl = new URL(req.url);
  const redirectUri = `${requestUrl.origin}/api/auth/google/callback`;

  // "mode" selects the post-auth flow: "owner" (default, legacy behavior)
  // or "student" (student registration). It is encoded into the OAuth
  // `state` param, which Google echoes back verbatim on the callback.
  const mode = requestUrl.searchParams.get("mode") === "student" ? "student" : "owner";

  const params = new URLSearchParams({
    client_id:     clientId,
    redirect_uri:  redirectUri,
    response_type: "code",
    scope:         "openid email profile",
    access_type:   "online",
    prompt:        "select_account",
    state:         mode,
  });

  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
}
