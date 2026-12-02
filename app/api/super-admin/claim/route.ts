import { NextRequest, NextResponse } from "next/server";
import { ensureMongoConnected } from "@/lib/server/db";
import { UserModel, MembershipModel, InstituteModel } from "@/lib/server/models";
import { logger } from "@/lib/server/logger";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { email, secret } = body;

    if (!email || typeof email !== "string") {
      return NextResponse.json(
        { success: false, error: { message: "Email is required." } },
        { status: 400 }
      );
    }

    // Require SUPER_ADMIN_SECRET — no fallback, no bypass
    const expectedSecret = process.env.SUPER_ADMIN_SECRET;
    if (!expectedSecret) {
      logger.error("SUPER_ADMIN_SECRET env var is not set. Super admin claim disabled.");
      return NextResponse.json(
        { success: false, error: { message: "Super admin claim is not configured." } },
        { status: 503 }
      );
    }

    if (secret !== expectedSecret) {
      return NextResponse.json(
        { success: false, error: { message: "Invalid authorization secret." } },
        { status: 403 }
      );
    }

    await ensureMongoConnected();
    const normalizedEmail = email.trim().toLowerCase();
    const user = await UserModel.findOne({ emailNormalized: normalizedEmail }).exec();

    if (!user) {
      return NextResponse.json(
        { success: false, error: { message: "No user account found with this email. Please register first." } },
        { status: 404 }
      );
    }

    // Find or create a platform institute
    let institute = await InstituteModel.findOne({ slug: "expecto-platform" }).exec();
    if (!institute) {
      institute = await InstituteModel.create({
        name: "Expecto Platform",
        slug: "expecto-platform",
        status: "active",
        onboardingCompleted: true,
        // The platform tenant is not a paying customer — mark the plan as
        // already chosen so the dashboard gate never holds it at /subscribe.
        subscriptionSelectedAt: new Date(),
      });
    }

    // Upsert super_admin membership
    let membership = await MembershipModel.findOne({
      userId: user._id,
      role: "super_admin",
    }).exec();

    if (!membership) {
      membership = await MembershipModel.create({
        userId: user._id,
        instituteId: institute._id,
        role: "super_admin",
        status: "active",
      });
    } else {
      membership.status = "active";
      await membership.save();
    }

    user.status = "active";
    await user.save();

    logger.info("Super admin claimed", { userId: user._id.toString(), email: user.email });

    return NextResponse.json({
      success: true,
      message: "Account activated as Super Admin. You can now log in.",
    });
  } catch (error: any) {
    logger.error("Super admin claim failed", { error: error.message });
    return NextResponse.json(
      { success: false, error: { message: "Failed to process request." } },
      { status: 500 }
    );
  }
}
