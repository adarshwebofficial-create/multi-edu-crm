import bcrypt from "bcryptjs";
import crypto from "crypto";
import { logger } from "./logger";

const BCRYPT_ROUNDS_DEFAULT = 12;

function getRounds(envNodeEnv?: string): number {
  const isDev = envNodeEnv === "development";
  if (isDev) return 8; // Faster local dev; still secure for non-prod
  return BCRYPT_ROUNDS_DEFAULT;
}

/**
 * Generate a cryptographically secure random password.
 * Format: 2 uppercase + 2 digits + 2 lowercase + 2 special, shuffled with
 * Fisher-Yates using crypto.randomInt for uniform distribution.
 */
export function generateRandomPassword(): string {
  const upper   = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower   = "abcdefghjkmnpqrstuvwxyz";
  const digits  = "23456789";
  const special = "@#$%&*!";

  const pick = (chars: string, count: number): string =>
    Array.from({ length: count }, () => chars[crypto.randomInt(chars.length)]).join("");

  const chars = [
    ...pick(upper,   2).split(""),
    ...pick(digits,  2).split(""),
    ...pick(lower,   2).split(""),
    ...pick(special, 2).split(""),
  ];

  // Fisher-Yates shuffle — each position gets a uniformly random swap partner
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}

export async function hashPassword(
  plainTextPassword: string
): Promise<string> {
  if (typeof plainTextPassword !== "string" || plainTextPassword.length === 0) {
    throw new Error("Password must be a non-empty string");
  }
  const rounds = getRounds(
    typeof process !== "undefined" ? process.env.NODE_ENV : undefined
  );
  return bcrypt.hash(plainTextPassword, rounds);
}

export async function verifyPassword(
  plainTextPassword: string,
  storedHash: string
): Promise<boolean> {
  if (!plainTextPassword || !storedHash) {
    return false;
  }
  try {
    return await bcrypt.compare(plainTextPassword, storedHash);
  } catch (err) {
    logger.warn("Password verification failed unexpectedly", {
      error: (err as Error).message,
    });
    return false;
  }
}

export interface PasswordStrength {
  valid: boolean;
  score: number;
  issues: string[];
}

export function checkPasswordStrength(password: unknown): PasswordStrength {
  const issues: string[] = [];
  let score = 0;
  if (typeof password !== "string") {
    return { valid: false, score: 0, issues: ["Password must be a string."] };
  }
  if (password.length < 8) issues.push("At least 8 characters required.");
  if (password.length > 6) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  else issues.push("At least one uppercase letter required.");
  if (/[a-z]/.test(password)) score += 1;
  else issues.push("At least one lowercase letter required.");
  if (/\d/.test(password)) score += 1;
  else issues.push("At least one digit required.");
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  else issues.push("At least one special character required.");

  return {
    valid: issues.length === 0,
    score,
    issues,
  };
}
