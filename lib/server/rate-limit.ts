/**
 * Redis-backed rate limiter for production (Vercel serverless).
 * Falls back to in-memory for development when Redis is not configured.
 */

import { Redis } from "@upstash/redis";

// In-memory fallback for development
interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const memoryStore = new Map<string, RateLimitEntry>();
let lastCleanup = Date.now();
const CLEANUP_INTERVAL = 5 * 60 * 1000;

function cleanupMemory() {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  lastCleanup = now;
  for (const [key, entry] of memoryStore) {
    if (entry.resetAt <= now) memoryStore.delete(key);
  }
}

// Redis client (lazy initialization)
let redis: Redis | null = null;

function getRedisClient(): Redis | null {
  if (redis) return redis;
  
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  
  if (!url || !token) {
    // Redis not configured - will use in-memory fallback
    return null;
  }
  
  try {
    redis = new Redis({
      url,
      token,
    });
    return redis;
  } catch (error) {
    console.error("Failed to initialize Redis client:", error);
    return null;
  }
}

export interface RateLimitConfig {
  windowMs: number;   // Time window in milliseconds
  maxRequests: number; // Max requests per window
}

// Preset configs
export const RATE_LIMITS = {
  // Auth endpoints: 5 attempts per 15 minutes (strict — brute force prevention)
  auth: { windowMs: 15 * 60 * 1000, maxRequests: 5 },

  // General API: 300 requests per minute per IP
  // Dashboard users make many parallel calls (session, whatsapp status, rules,
  // notifications, etc.) — 60/min was too low and caused false rate-limits.
  api: { windowMs: 60 * 1000, maxRequests: 300 },

  // Bulk operations: 10 per minute
  bulk: { windowMs: 60 * 1000, maxRequests: 10 },

  // Public widget: 30 per minute
  widget: { windowMs: 60 * 1000, maxRequests: 30 },

  // Super admin claim: 3 per hour
  superAdmin: { windowMs: 60 * 60 * 1000, maxRequests: 3 },
} as const;

export async function checkRateLimit(
  key: string,
  config: RateLimitConfig
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  const redisClient = getRedisClient();
  
  // Use Redis if available (production), otherwise fall back to memory (development)
  if (redisClient) {
    return await checkRateLimitRedis(key, config, redisClient);
  } else {
    return checkRateLimitMemory(key, config);
  }
}

/**
 * Redis-based rate limiter (for production)
 */
async function checkRateLimitRedis(
  key: string,
  config: RateLimitConfig,
  redis: Redis
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  const now = Date.now();
  const windowKey = `ratelimit:${key}`;
  
  try {
    // Use Redis INCR for atomic increment
    const count = await redis.incr(windowKey);
    
    if (count === 1) {
      // First request in this window - set expiry
      const ttlSeconds = Math.ceil(config.windowMs / 1000);
      await redis.expire(windowKey, ttlSeconds);
    }
    
    const resetAt = now + config.windowMs;
    const allowed = count <= config.maxRequests;
    const remaining = Math.max(0, config.maxRequests - count);
    
    return { allowed, remaining, resetAt };
  } catch (error) {
    // If Redis fails, allow the request (fail open for availability)
    // Log error for monitoring
    console.error("Redis rate limit check failed:", error);
    return { allowed: true, remaining: config.maxRequests, resetAt: now + config.windowMs };
  }
}

/**
 * In-memory rate limiter (fallback for development)
 */
function checkRateLimitMemory(
  key: string,
  config: RateLimitConfig
): { allowed: boolean; remaining: number; resetAt: number } {
  cleanupMemory();

  const now = Date.now();
  const entry = memoryStore.get(key);

  if (!entry || entry.resetAt <= now) {
    // New window
    memoryStore.set(key, { count: 1, resetAt: now + config.windowMs });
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
