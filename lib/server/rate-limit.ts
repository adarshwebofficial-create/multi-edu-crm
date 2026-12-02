/**
 * In-memory rate limiter for Edge Middleware.
 * Works for single-instance deployments.
 * For multi-instance: swap with Redis-backed limiter.
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

// Cleanup every 5 minutes to prevent memory leak
let lastCleanup = Date.now();
const CLEANUP_INTERVAL = 5 * 60 * 1000;

function cleanup() {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  lastCleanup = now;
  for (const [key, entry] of store) {
    if (entry.resetAt <= now) store.delete(key);
  }
}

export interface RateLimitConfig {
  windowMs: number;   // Time window in milliseconds
  maxRequests: number; // Max requests per window
}

// Preset configs
export const RATE_LIMITS = {
  // Auth endpoints: 5 attempts per 15 minutes
  auth: { windowMs: 15 * 60 * 1000, maxRequests: 5 },
  // General API: 60 requests per minute
  api: { windowMs: 60 * 1000, maxRequests: 60 },
  // Bulk operations: 5 per minute
  bulk: { windowMs: 60 * 1000, maxRequests: 5 },
  // Public widget: 10 per minute
  widget: { windowMs: 60 * 1000, maxRequests: 10 },
  // Super admin claim: 3 per hour
  superAdmin: { windowMs: 60 * 60 * 1000, maxRequests: 3 },
} as const;

export function checkRateLimit(
  key: string,
  config: RateLimitConfig
): { allowed: boolean; remaining: number; resetAt: number } {
  cleanup();

  const now = Date.now();
  const entry = store.get(key);

  if (!entry || entry.resetAt <= now) {
    // New window
    store.set(key, { count: 1, resetAt: now + config.windowMs });
    return { allowed: true, remaining: config.maxRequests - 1, resetAt: now + config.windowMs };
  }

  if (entry.count >= config.maxRequests) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }

  entry.count++;
  return { allowed: true, remaining: config.maxRequests - entry.count, resetAt: entry.resetAt };
}

/**
 * Extract the client IP from a request in a spoofing-resistant way.
 *
 * Strategy:
 *   - Trust the RIGHTMOST (last) IP in X-Forwarded-For that was added by a
 *     trusted upstream proxy, not the leftmost (which a client can forge).
 *   - For most single-proxy setups (Vercel, Cloudflare, nginx) the last entry
 *     is the one the proxy itself appended and cannot be spoofed by the client.
 *   - Falls back to X-Real-IP (set by nginx) then a safe default.
 *
 * NOTE: If your deployment uses multiple trusted proxies, configure
 * TRUSTED_PROXY_COUNT in your env and use a Redis-backed rate limiter instead.
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    // Take the LAST non-empty IP — appended by the trusted edge proxy
    const ips = forwarded.split(",").map((s) => s.trim()).filter(Boolean);
    if (ips.length > 0) return ips[ips.length - 1];
  }

  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();

  // Fallback for local dev / direct connections
  return "127.0.0.1";
}
