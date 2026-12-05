import crypto from "crypto";
import { EmailOtpModel, EmailOtpPurpose } from "./models";
import { ApiError } from "./errors";
import { sendOtpEmail } from "./email";

export const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_EXPIRY_MINUTES = 10;

function hashOtp(emailNormalized: string, purpose: EmailOtpPurpose, code: string): string {
  return crypto
    .createHash("sha256")
    .update(`${emailNormalized}:${purpose}:${code}`)
    .digest("hex");
}

function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 999999));
}

/**
 * Generates and emails a 6-digit OTP, enforcing a strict 60-second cooldown per (email, purpose)
 * so repeated clicks cannot burn the daily Brevo SMTP quota.
 */
export async function issueEmailOtp(params: {
  email: string;
  purpose: EmailOtpPurpose;
  name?: string;
}): Promise<{ cooldownSeconds: number; expiresInMinutes: number }> {
  const emailNormalized = params.email.trim().toLowerCase();
  const existing = await EmailOtpModel.findOne({
    emailNormalized,
    purpose: params.purpose,
  }).exec();

  if (existing?.lastSentAt) {
    const elapsedSec = Math.floor((Date.now() - existing.lastSentAt.getTime()) / 1000);
    if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
      const waitSec = OTP_RESEND_COOLDOWN_SECONDS - elapsedSec;
      throw new ApiError(
        429,
        `Please wait ${waitSec} seconds before requesting another OTP.`,
        {
          code: "E_OTP_COOLDOWN",
          details: { retryAfter: waitSec },
        }
      );
    }
  }

  const otp = generateSixDigitOtp();
  const codeHash = hashOtp(emailNormalized, params.purpose, otp);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);

  await EmailOtpModel.findOneAndUpdate(
    { emailNormalized, purpose: params.purpose },
    {
      $set: {
        codeHash,
        attempts: 0,
        maxAttempts: 5,
        lastSentAt: now,
        expiresAt,
      },
    },
    { upsert: true, returnDocument: "after" }
  ).exec();

  await sendOtpEmail({
    to: emailNormalized,
    otp,
    purpose: params.purpose,
    name: params.name,
  });

  return {
    cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    expiresInMinutes: OTP_EXPIRY_MINUTES,
  };
}

/**
 * Verifies and consumes a 6-digit OTP. Enforces max 5 wrong attempts.
 */
export async function verifyAndConsumeEmailOtp(params: {
  email: string;
  purpose: EmailOtpPurpose;
  otp: string;
}): Promise<void> {
  const emailNormalized = params.email.trim().toLowerCase();
  const cleanOtp = params.otp.trim();

  if (!/^\d{6}$/.test(cleanOtp)) {
    throw ApiError.BadRequest("Please enter a valid 6-digit OTP.", {
      code: "E_INVALID_OTP",
    });
  }

  const record = await EmailOtpModel.findOne({
    emailNormalized,
    purpose: params.purpose,
  }).exec();

  if (!record || record.expiresAt.getTime() <= Date.now()) {
    throw ApiError.BadRequest("OTP has expired or was not requested. Please request a new OTP.", {
      code: "E_OTP_EXPIRED",
    });
  }

  if (record.attempts >= record.maxAttempts) {
    await EmailOtpModel.deleteOne({ _id: record._id }).exec();
    throw ApiError.BadRequest("Too many incorrect OTP attempts. Please request a new OTP.", {
      code: "E_OTP_LOCKED",
    });
  }

  const candidateHash = hashOtp(emailNormalized, params.purpose, cleanOtp);
  if (candidateHash !== record.codeHash) {
    await EmailOtpModel.updateOne({ _id: record._id }, { $inc: { attempts: 1 } }).exec();
    const remaining = Math.max(0, record.maxAttempts - (record.attempts + 1));
    throw ApiError.BadRequest(
      remaining > 0
        ? `Incorrect OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
        : "Incorrect OTP. Please request a new OTP.",
      { code: "E_INVALID_OTP" }
    );
  }

  // Valid OTP — consume it so it cannot be reused
  await EmailOtpModel.deleteOne({ _id: record._id }).exec();
}
