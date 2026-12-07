import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getServerEnv } from "./env";

/**
 * Short-lived carrier for the Google profile between the OAuth callback and
 * the student completion form (/register/student/complete). Signed with the
 * same AUTH_SECRET as sessions so the `googleLinked` flag in the register API
 * cannot be spoofed without a valid callback.
 */
export const PENDING_STUDENT_COOKIE = "pending_student_google";

const JWT_ALG = "HS256";
const TTL_SECONDS = 15 * 60; // 15 minutes

export interface PendingStudentPayload {
  firstName: string;
  lastName: string;
  email: string;
  photoUrl?: string;
  googleSub: string;
  /** Optional UI notice (e.g. existing pending application). */
  notice?: string;
}

function getSecret(): Uint8Array {
  const env = getServerEnv();
  return new TextEncoder().encode(env.AUTH_SECRET);
}

export async function signPendingStudentToken(
  payload: PendingStudentPayload
): Promise<string> {
  const secret = getSecret();
  const now = Math.floor(Date.now() / 1000);

  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: JWT_ALG })
    .setIssuedAt(now)
    .setExpirationTime(now + TTL_SECONDS)
    .setNotBefore(now)
    .setIssuer("expecto-edu-crm")
    .sign(secret);
}

export async function verifyPendingStudentToken(
  token: string
): Promise<PendingStudentPayload | null> {
  const secret = getSecret();
  try {
    const { payload } = await jwtVerify<PendingStudentPayload>(token, secret, {
      issuer: "expecto-edu-crm",
      algorithms: [JWT_ALG],
      requiredClaims: ["email", "googleSub", "exp", "iat"],
    });
    return payload;
  } catch {
    return null;
  }
}

/** Cookie options shared by set/clear. maxAge is overridden per call. */
export function pendingStudentCookieOptions(maxAge: number = TTL_SECONDS) {
  const env = getServerEnv();
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

/** Called from route handlers (the Google callback). */
export async function setPendingStudentCookie(token: string): Promise<void> {
  const ck = await cookies();
  ck.set(PENDING_STUDENT_COOKIE, token, pendingStudentCookieOptions());
}

/** Read + verify from a NextRequest's cookies (GET endpoint / register API). */
export async function readPendingStudent(
  cookieValue: string | undefined
): Promise<PendingStudentPayload | null> {
  if (!cookieValue) return null;
  return verifyPendingStudentToken(cookieValue);
}
