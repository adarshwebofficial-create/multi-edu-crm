import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { UserModel, PasswordResetTokenModel } from "@/lib/server/models";
import { ensureMongoConnected } from "@/lib/server/db";
import { hashPassword } from "@/lib/server/password";
import { verifyAndConsumeEmailOtp } from "@/lib/server/otp";

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }

    const { token, email, otp, newPassword } = body as {
      token?: string;
      email?: string;
      otp?: string;
      newPassword?: string;
    };

    if (!newPassword || typeof newPassword !== "string") {
      throw ApiError.BadRequest("New password is required.");
    }
    if (newPassword.length < 8) {
      throw ApiError.BadRequest("Password must be at least 8 characters.");
    }
    if (newPassword.length > 100) {
      throw ApiError.BadRequest("Password is too long.");
    }

    await ensureMongoConnected();

    // Path A: Email + 6-digit OTP reset
    if (email && otp) {
      const normalizedEmail = email.trim().toLowerCase();
      await verifyAndConsumeEmailOtp({
        email: normalizedEmail,
        purpose: "forgot_password",
        otp,
      });

      const user = await UserModel.findOne({ emailNormalized: normalizedEmail }).exec();
      if (!user) {
        throw ApiError.NotFound("Account not found.");
      }

      const passwordHash = await hashPassword(newPassword);
      await UserModel.updateOne(
        { _id: user._id },
        {
          $set: { passwordHash },
          $inc: { tokenVersion: 1 },
        }
      ).exec();

      return {
        message: "Password has been reset successfully. You can now log in with your new password.",
      };
    }

    // Path B: Legacy token reset
    if (!token || typeof token !== "string") {
      throw ApiError.BadRequest("Reset OTP or token is required.");
    }

    /**
     * ATOMIC token claim — findOneAndUpdate marks the token as used in a single
     * operation, eliminating the race condition where two concurrent requests
     * could both pass a findOne check and then both reset the password.
     *
     * `new: false` returns the document BEFORE the update so we can read userId.
     * If the token was already used or expired, the query returns null.
     */
    const resetToken = await PasswordResetTokenModel.findOneAndUpdate(
      {
        token,
        used:      false,
        expiresAt: { $gt: new Date() },
      },
      { $set: { used: true } },
      { new: false }
    )
      .lean()
      .exec();

    if (!resetToken) {
      throw ApiError.BadRequest("Invalid or expired reset token.", {
        code: "E_INVALID_TOKEN",
      });
    }

    // Hash new password using the existing helper (rounds respected)
    const passwordHash = await hashPassword(newPassword);

    // Update user password and increment tokenVersion to revoke all active sessions
    await UserModel.updateOne(
      { _id: resetToken.userId },
      {
        $set: { passwordHash },
        $inc: { tokenVersion: 1 },
      }
    ).exec();

    return {
      message: "Password has been reset successfully. You can now log in with your new password.",
    };
  });
}
