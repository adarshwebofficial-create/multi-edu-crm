import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { UserModel, PasswordResetTokenModel } from "@/lib/server/models";
import { ensureMongoConnected } from "@/lib/server/db";
import { logger } from "@/lib/server/logger";
import crypto from "crypto";

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }

    const { email } = body as { email?: string };
    if (!email || typeof email !== "string") {
      throw ApiError.BadRequest("Email is required.");
    }

    await ensureMongoConnected();

    const normalizedEmail = email.trim().toLowerCase();
    const user = await UserModel.findOne({ emailNormalized: normalizedEmail }).lean().exec();

    // Always return the same success response to prevent email enumeration
    const successResponse = {
      message: "If an account exists with this email, a password reset link has been sent.",
    };

    if (!user) {
      return successResponse;
    }

    // Generate a cryptographically secure token
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    // Delete any existing tokens for this user (one active reset at a time)
    await PasswordResetTokenModel.deleteMany({ userId: user._id }).exec();

    // Store the new token
    await PasswordResetTokenModel.create({ userId: user._id, token, expiresAt });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const resetLink = `${appUrl}/reset-password?token=${token}`;

    // TODO: Send email with resetLink when email service is integrated.
    // In development, log the reset link for testing convenience.
    if (process.env.NODE_ENV === "development") {
      logger.info("[DEV] Password reset requested", { userId: user._id.toString() });
      logger.info("[DEV] Reset link (not logged in production)", { resetLink });
      return { ...successResponse, resetLink };
    }

    // Production: log that a reset was initiated (no link, no email address)
    logger.info("Password reset initiated", { userId: user._id.toString() });

    return successResponse;
  });
}
