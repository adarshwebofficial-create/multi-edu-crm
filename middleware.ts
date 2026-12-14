import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "@/lib/server/rate-limit";
import { validateOrigin } from "@/lib/server/csrf";

const PUBLIC_PATHS = new Set([
  "/",
  "/login",
  "/signup",
  "/onboarding",
  "/register/student",
  "/register/student/complete", // Post-Google student onboarding (pending cookie guards it)
  "/forgot-password",
  "/reset-password",
]);

const PORTAL_PREFIX = "/portal"; // Covers /portal/exams, /portal/attendance, etc. — all protected.
const API_PREFIX = "/api";
const PUBLIC_API_PREFIXES = [
  "/api/auth/login",
  "/api/auth/signup",
  "/api/auth/google",          // Google OAuth initiation + callback
  "/api/auth/register-student",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/send-otp",        // OTP dispatch (signup, login, forgot-password) — no session required
  "/api/public",
  "/api/health",
  "/api/super-admin/claim",
  "/api/widget/enquiry",
  "/api/plans",                // Public plan pricing (subscribe page)
  "/api/webhooks/cashfree",    // Cashfree webhook — HMAC-verified, must not require session
];

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_vercel|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|txt|xml|woff2?)$).*)",
  ],
};

const SESSION_COOKIE_NAME_MW = "expecto_session";

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname);
}

function isPublicApi(pathname: string): boolean {
  return PUBLIC_API_PREFIXES.some((p) => pathname.startsWith(p));
}

function isApiPath(pathname: string): boolean {
  return pathname.startsWith(API_PREFIX);
}

function getRateLimitKey(pathname: string, ip: string): { key: string; config: typeof RATE_LIMITS[keyof typeof RATE_LIMITS] } | null {
  // Auth endpoints — strictest
  if (pathname.startsWith("/api/auth/login")) {
    return { key: `login:${ip}`, config: RATE_LIMITS.auth };
  }
  if (pathname.startsWith("/api/auth/signup")) {
    return { key: `signup:${ip}`, config: RATE_LIMITS.auth };
  }
  if (pathname.startsWith("/api/super-admin/claim")) {
    return { key: `claim:${ip}`, config: RATE_LIMITS.superAdmin };
  }
  // Bulk endpoints
  if (pathname.startsWith("/api/bulk")) {
    return { key: `bulk:${ip}`, config: RATE_LIMITS.bulk };
  }
  // Public widget
  if (pathname.startsWith("/api/widget")) {
    return { key: `widget:${ip}`, config: RATE_LIMITS.widget };
  }
  // General API
  if (isApiPath(pathname)) {
    return { key: `api:${ip}`, config: RATE_LIMITS.api };
  }
  return null;
}

const encoder = new TextEncoder();

async function verifyAtEdge(token: string, secret: string) {
  try {
    const { payload } = await jwtVerify(token, encoder.encode(secret), {
      issuer: "expecto-edu-crm",
      algorithms: ["HS256"],
      requiredClaims: ["userId", "membershipId", "instituteId", "role", "exp"],
    });
    return payload;
  } catch {
    return null;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname, origin } = req.nextUrl;

  // Public uptime probes should never be redirected to the login page, even
  // when application auth configuration is unavailable.
  if (pathname === "/health") {
    return NextResponse.next();
  }

  const envSecret = process.env.AUTH_SECRET;
  if (!envSecret) {
    // AUTH_SECRET is required — fail closed, not open
    if (isApiPath(pathname)) {
      return NextResponse.json(
        { success: false, error: { code: "E_SERVER", message: "Server configuration error." } },
        { status: 500 }
      );
    }
    return NextResponse.redirect(new URL("/login", req.url));
  }

  // ── Rate Limiting ───────────────────────────────────────────────────────────
  // Use session cookie as rate-limit key when available (more accurate than IP
  // behind a shared proxy like Vercel edge where all users appear as same IP).
  // Falls back to ip+ua for unauthenticated requests (login, signup).
  const ip = getClientIp(req);
  const ua = req.headers.get("user-agent") || "unknown";
  const sessionCookieValue = req.cookies.get(SESSION_COOKIE_NAME_MW)?.value;
  // For authenticated API calls, key by session token prefix (first 16 chars) — unique per user
  // For auth endpoints (login/signup), key by ip+ua to prevent brute force
  const isAuthEndpoint = pathname.startsWith("/api/auth/login") || pathname.startsWith("/api/auth/signup");
  const rateLimitIdentifier = (!isAuthEndpoint && sessionCookieValue)
    ? `sess:${sessionCookieValue.slice(0, 16)}`
    : `ip:${ip}:${ua.slice(0, 50)}`;
  const rateLimit = getRateLimitKey(pathname, rateLimitIdentifier);
  if (rateLimit) {
    const { key, config } = rateLimit;
    const result = await checkRateLimit(key, config);
    if (!result.allowed) {
      if (isApiPath(pathname)) {
        return NextResponse.json(
          {
            success: false,
            error: { code: "E_RATE_LIMITED", message: "Too many requests. Please try again later." },
          },
          {
            status: 429,
            headers: {
              "Retry-After": String(Math.ceil((result.resetAt - Date.now()) / 1000)),
              "X-RateLimit-Limit": String(config.maxRequests),
              "X-RateLimit-Remaining": "0",
              "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
            },
          }
        );
      }
      return NextResponse.redirect(new URL("/login?error=rate_limited", req.url));
    }
  }

  // ── Root redirect ───────────────────────────────────────────────────────────
  if (pathname === "/" && envSecret) {
    const cookie = req.cookies.get(SESSION_COOKIE_NAME_MW)?.value;
    if (cookie) {
      const loginUrl = req.nextUrl.clone();
      loginUrl.pathname = "/dashboard";
      return NextResponse.redirect(loginUrl);
    }
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  if (isApiPath(pathname) && isPublicApi(pathname)) {
    return NextResponse.next();
  }

  // ── CSRF Protection ─────────────────────────────────────────────────────────
  // Validate origin/referer on authenticated state-changing API requests
  if (isApiPath(pathname) && !isPublicApi(pathname)) {
    try {
      validateOrigin(req);
    } catch (csrfError) {
      // CSRF validation failed
      return NextResponse.json(
        {
          success: false,
          error: {
            code: (csrfError as any)?.code || "E_CSRF",
            message: (csrfError as any)?.message || "Request origin validation failed.",
          },
        },
        { status: 403 }
      );
    }
  }

  const cookie = req.cookies.get(SESSION_COOKIE_NAME_MW)?.value;
  if (!cookie) {
    if (isApiPath(pathname)) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "E_UNAUTHORIZED", message: "Not authenticated." },
        },
        { status: 401 }
      );
    }
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  let role: string | null = null;
  if (envSecret) {
    const payload = await verifyAtEdge(cookie, envSecret);
    if (!payload) {
      if (isApiPath(pathname)) {
        return NextResponse.json(
          {
            success: false,
            error: { code: "E_UNAUTHORIZED", message: "Invalid session." },
          },
          { status: 401 }
        );
      }
      const loginUrl = req.nextUrl.clone();
      loginUrl.pathname = "/login";
      return NextResponse.redirect(loginUrl);
    }
    role = (payload as any).role || null;

    // Student/parent should not access dashboard - redirect to portal
    const isDashboard = pathname.startsWith("/dashboard") || pathname === "/dashboard";
    const isPortal = pathname.startsWith(PORTAL_PREFIX) || pathname.startsWith("/api/portal");
    if (role === "student" || role === "parent") {
      if (
        isDashboard ||
        (isApiPath(pathname) &&
          !isPortal &&
          !isPublicApi(pathname) &&
          // Students read their notifications through the shared endpoint;
          // the route's own READ_ROLES check governs authorization.
          !pathname.startsWith("/api/notifications") &&
          // Session check and logout must work for all authenticated roles,
          // including students — the route itself is role-agnostic.
          !pathname.startsWith("/api/auth/session") &&
          !pathname.startsWith("/api/auth/logout"))
      ) {
        if (isApiPath(pathname)) {
          return NextResponse.json(
            { success: false, error: { code: "E_FORBIDDEN", message: "Students can only access portal." } },
            { status: 403 }
          );
        }
        const portalUrl = req.nextUrl.clone();
        portalUrl.pathname = "/portal";
        return NextResponse.redirect(portalUrl);
      }
    }

    // /subscribe and its API belong to institute owners only. Portal roles that
    // slip through the branch above (e.g. a direct hit on /subscribe) are bounced.
    if ((pathname === "/subscribe" || pathname.startsWith("/api/subscription")) &&
        (role === "student" || role === "parent")) {
      if (isApiPath(pathname)) {
        return NextResponse.json(
          { success: false, error: { code: "E_FORBIDDEN", message: "Subscription management requires an institute owner." } },
          { status: 403 }
        );
      }
      const portalUrl = req.nextUrl.clone();
      portalUrl.pathname = "/portal";
      return NextResponse.redirect(portalUrl);
    }

    // Super admin routes protection
    const isSuperAdminRoute = pathname.startsWith("/super-admin") || (pathname.startsWith("/api/super-admin") && !pathname.startsWith("/api/super-admin/claim"));
    if (isSuperAdminRoute && role !== "super_admin") {
      if (isApiPath(pathname)) {
        return NextResponse.json(
          { success: false, error: { code: "E_FORBIDDEN", message: "Super admin access required." } },
          { status: 403 }
        );
      }
      const dashUrl = req.nextUrl.clone();
      dashUrl.pathname = "/dashboard";
      return NextResponse.redirect(dashUrl);
    }
  }

  const response = NextResponse.next();
  response.headers.set("x-expecto-origin", origin);
  return response;
}
