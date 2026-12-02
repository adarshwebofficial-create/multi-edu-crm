import { withApiHandler } from "@/lib/server/errors";
import { clearSessionCookie } from "@/lib/server/session";

/**
 * POST /api/auth/logout
 *
 * Clears the session cookie. POST-only to prevent CSRF via GET requests
 * (e.g. <img src="/api/auth/logout"> or a simple link click logging the user out).
 */
export async function POST() {
  return withApiHandler(async () => {
    await clearSessionCookie();
    return { ok: true };
  });
}
