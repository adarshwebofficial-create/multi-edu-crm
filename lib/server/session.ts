import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { logger } from "./logger";
import { getServerEnv } from "./env";

export const SESSION_COOKIE_NAME = "expecto_session";

export interface SessionPayload {
  userId: string;
  membershipId: string;
  instituteId: string;
  role: string;
  tokenVersion?: number; // Used for session revocation
  iat?: number;
  exp?: number;
}

const JWT_ALG = "HS256";

function getSecret(): Uint8Array {
  const env = getServerEnv();
  const secret = env.AUTH_SECRET;
  const enc = new TextEncoder();
  return enc.encode(secret);
}

function getCookieOptions() {
  const env = getServerEnv();
  const isProduction = env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax" as const,
    path: "/",
    maxAge: env.AUTH_SESSION_TTL,
    priority: "high" as const,
  };
}

export async function createSession(
  payload: SessionPayload
): Promise<string> {
  const env = getServerEnv();
  const secret = getSecret();
  const now = Math.floor(Date.now() / 1000);
  const ttl = env.AUTH_SESSION_TTL;
  const exp = now + ttl;

  const token = await new SignJWT({
    userId: payload.userId,
    membershipId: payload.membershipId,
    instituteId: payload.instituteId,
    role: payload.role,
    tokenVersion: payload.tokenVersion || 0,
  })
    .setProtectedHeader({ alg: JWT_ALG })
    .setIssuedAt(now)
    .setExpirationTime(exp)
    .setNotBefore(now)
    .setIssuer("expecto-edu-crm")
    .sign(secret);

  return token;
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  const secret = getSecret();
  try {
    const { payload } = await jwtVerify<SessionPayload>(token, secret, {
      issuer: "expecto-edu-crm",
      algorithms: [JWT_ALG],
      requiredClaims: ["userId", "membershipId", "instituteId", "role", "exp", "iat"],
    });
    return payload;
  } catch (err) {
    logger.debug("Session token invalid", { error: (err as Error).message });
    return null;
  }
}

export async function setSessionCookie(token: string): Promise<void> {
  const opts = getCookieOptions();
  const ck = await cookies();
  ck.set(SESSION_COOKIE_NAME, token, opts);
}

export async function clearSessionCookie(): Promise<void> {
  const opts = getCookieOptions();
  const ck = await cookies();
  ck.set(SESSION_COOKIE_NAME, "", {
    ...opts,
    maxAge: 0,
    expires: new Date(0),
  });
}

export async function readSessionCookie(): Promise<string | null> {
  try {
    const ck = await cookies();
    const val = ck.get(SESSION_COOKIE_NAME)?.value;
    if (!val) return null;
    return val;
  } catch {
    return null;
  }
}

export async function readAndVerifySession(): Promise<SessionPayload | null> {
  const raw = await readSessionCookie();
  if (!raw) return null;
  return verifySession(raw);
}

export function getCookieOptionsForEdge() {
  return getCookieOptions();
}
