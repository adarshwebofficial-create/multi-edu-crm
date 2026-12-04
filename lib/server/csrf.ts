/**
 * CSRF Protection via Origin/Referer validation
 * 
 * This provides reasonable CSRF protection without breaking existing flows.
 * Works by validating that state-changing requests come from the same origin.
 * 
 * Strategy:
 * - Check Origin header first (most reliable, set by browsers on cross-origin requests)
 * - Fall back to Referer header (less reliable but widely supported)
 * - Only enforce on state-changing methods (POST, PUT, DELETE, PATCH)
 * - Allow requests with no origin/referer in development mode only
 */

import { NextRequest } from "next/server";
import { ApiError } from "./errors";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "DELETE", "PATCH"]);

/**
 * Validate that the request origin matches the application origin.
 * Throws ApiError.Forbidden if validation fails.
 */
export function validateOrigin(req: NextRequest): void {
  const method = req.method.toUpperCase();
  
  // Only validate state-changing requests
  if (!STATE_CHANGING_METHODS.has(method)) {
    return;
  }

  // Collect valid origins for this deployment (actual host + configured app/Vercel URLs)
  const allowedOrigins = getAllowedOrigins(req);

  // Check Origin header (preferred - set by browsers on all cross-origin requests)
  const origin = req.headers.get("origin");
  if (origin) {
    if (!allowedOrigins.some((allowed) => isSameOrigin(origin, allowed))) {
      throw ApiError.Forbidden(
        "Request origin does not match application origin.",
        { code: "E_CSRF_ORIGIN_MISMATCH" }
      );
    }
    return; // Valid origin
  }

  // Fallback: Check Referer header (may be missing in some browsers/configurations)
  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const refererOrigin = new URL(referer).origin;
      if (!allowedOrigins.some((allowed) => isSameOrigin(refererOrigin, allowed))) {
        throw ApiError.Forbidden(
          "Request referer does not match application origin.",
          { code: "E_CSRF_REFERER_MISMATCH" }
        );
      }
      return; // Valid referer
    } catch {
      // Invalid referer URL
      throw ApiError.Forbidden(
        "Invalid referer header.",
        { code: "E_CSRF_INVALID_REFERER" }
      );
    }
  }

  // No origin or referer header present
  // In production, reject the request (potential CSRF)
  // In development, allow it (for tools like Postman)
  const isDev = process.env.NODE_ENV === "development";
  if (!isDev) {
    throw ApiError.Forbidden(
      "Missing origin or referer header on state-changing request.",
      { code: "E_CSRF_MISSING_HEADERS" }
    );
  }
}

/**
 * Collect allowed same-application origins from request host headers and env URLs.
 */
function getAllowedOrigins(req: NextRequest): string[] {
  const origins: string[] = [];

  const forwardedHost = req.headers.get("x-forwarded-host");
  const host = forwardedHost || req.headers.get("host");
  if (host) {
    const cleanHost = host.split(",")[0].trim();
    const protoHeader = req.headers.get("x-forwarded-proto");
    const proto = protoHeader
      ? protoHeader.split(",")[0].trim()
      : cleanHost.startsWith("localhost") || cleanHost.startsWith("127.0.0.1")
      ? "http"
      : "https";
    origins.push(`${proto}://${cleanHost}`);
  }

  for (const raw of [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
  ]) {
    if (!raw) continue;
    try {
      origins.push(new URL(raw).origin);
    } catch {
      // ignore invalid URL
    }
  }

  if (origins.length === 0) {
    throw new Error("Cannot determine expected origin: missing host header and NEXT_PUBLIC_APP_URL");
  }

  return origins;
}

/**
 * Check if two origins match.
 * Normalizes URLs to compare scheme, host, and port.
 */
function isSameOrigin(origin1: string, origin2: string): boolean {
  try {
    const url1 = new URL(origin1);
    const url2 = new URL(origin2);
    
    return (
      url1.protocol === url2.protocol &&
      url1.hostname === url2.hostname &&
      url1.port === url2.port
    );
  } catch {
    return false;
  }
}
