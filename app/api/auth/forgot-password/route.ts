import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { UserModel } from "@/lib/server/models";
import { ensureMongoConnected } from "@/lib/server/db";
import { issueEmailOtp, OTP_RESEND_COOLDOWN_SECONDS } from "@/lib/server/otp";
import { isEmailConfigured } from "@/lib/server/email";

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

    const genericSuccess = {
      sent: true,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      message: "If an account exists with this email, a 6-digit reset OTP has been sent.",
    };

    if (!user || !isEmailConfigured()) {
      return genericSuccess;
    }

    const meta = await issueEmailOtp({
      email: normalizedEmail,
      purpose: "forgot_password",
      name: user.name,
    });

    return {
      sent: true,
      cooldownSeconds: meta.cooldownSeconds,
      expiresInMinutes: meta.expiresInMinutes,
      message: "If an account exists with this email, a 6-digit reset OTP has been sent.",
    };
  });
}
