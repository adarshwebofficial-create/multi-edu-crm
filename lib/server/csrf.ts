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

  // Get expected origin from environment or construct from host
  const expectedOrigin = getExpectedOrigin(req);
  
  // Check Origin header (preferred - set by browsers on all cross-origin requests)
  const origin = req.headers.get("origin");
  if (origin) {
    if (!isSameOrigin(origin, expectedOrigin)) {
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
      if (!isSameOrigin(refererOrigin, expectedOrigin)) {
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
 * Get the expected origin for this application.
 */
function getExpectedOrigin(req: NextRequest): string {
  // Use NEXT_PUBLIC_APP_URL if set
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) {
    try {
      return new URL(appUrl).origin;
    } catch {
      // Invalid APP_URL, fall through to host-based detection
    }
  }

  // Construct from host header
  const host = req.headers.get("host");
  if (!host) {
    throw new Error("Cannot determine expected origin: missing host header and NEXT_PUBLIC_APP_URL");
  }

  // Determine protocol
  const proto = req.headers.get("x-forwarded-proto") || "https";
  return `${proto}://${host}`;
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
