import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { ensureMongoConnected } from "@/lib/server/db";
import { UserModel } from "@/lib/server/models";
import { verifyPassword } from "@/lib/server/password";
import { issueEmailOtp, OTP_RESEND_COOLDOWN_SECONDS } from "@/lib/server/otp";
import { isEmailConfigured } from "@/lib/server/email";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const body = await req.json().catch(() => ({}));
    const rawEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const purpose = body.purpose as "signup" | "login" | "forgot_password" | undefined;
    const password = typeof body.password === "string" ? body.password : "";
    const name = typeof body.name === "string" ? body.name.trim() : undefined;

    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      throw ApiError.BadRequest("Please enter a valid email address.");
    }
    if (purpose !== "signup" && purpose !== "login" && purpose !== "forgot_password") {
      throw ApiError.BadRequest("Invalid OTP purpose.");
    }
    if (!isEmailConfigured()) {
      throw ApiError.Internal("Email service is not configured.");
    }

    await ensureMongoConnected();

    if (purpose === "signup") {
      const existing = await UserModel.findOne({ emailNormalized: rawEmail }).lean().exec();
      if (existing) {
        throw ApiError.Conflict(
          "An account with that email already exists. Please sign in instead.",
          { code: "E_EMAIL_TAKEN" }
        );
      }
      const meta = await issueEmailOtp({ email: rawEmail, purpose: "signup", name });
      return {
        sent: true,
        ...meta,
        message: "Verification OTP sent to your email.",
      };
    }

    if (purpose === "login") {
      if (!password) {
        throw ApiError.BadRequest("Password is required before requesting login OTP.");
      }
      const user = await UserModel.findOne({ emailNormalized: rawEmail })
        .select("+passwordHash")
        .exec();
      if (!user) {
        await verifyPassword(password, "$2a$10$invalidbutlongenoughtotime");
        throw ApiError.Unauthorized("Invalid email or password.", { code: "E_LOGIN_FAILED" });
      }
      const pwOk = await verifyPassword(password, user.passwordHash || "");
      if (!pwOk) {
        throw ApiError.Unauthorized("Invalid email or password.", { code: "E_LOGIN_FAILED" });
      }
      if (user.status !== "active") {
        throw ApiError.Forbidden("Your account is not active.");
      }

      const meta = await issueEmailOtp({
        email: rawEmail,
        purpose: "login",
        name: user.name,
      });
      return {
        sent: true,
        ...meta,
        message: "Login OTP sent to your email.",
      };
    }

    // forgot_password — avoid email enumeration while still enforcing cooldown if user exists
    const user = await UserModel.findOne({ emailNormalized: rawEmail }).lean().exec();
    if (!user) {
      return {
        sent: true,
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        expiresInMinutes: 10,
        message: "If an account exists with this email, a 6-digit OTP has been sent.",
      };
    }

    const meta = await issueEmailOtp({
      email: rawEmail,
      purpose: "forgot_password",
      name: user.name,
    });
    return {
      sent: true,
      ...meta,
      message: "If an account exists with this email, a 6-digit OTP has been sent.",
    };
  });
}
