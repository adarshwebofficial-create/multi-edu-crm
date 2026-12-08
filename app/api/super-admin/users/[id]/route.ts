import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { UserModel, MembershipModel, StudentModel, SubscriptionPaymentModel } from "@/lib/server/models";
import { hashPassword } from "@/lib/server/password";
import { logger } from "@/lib/server/logger";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const { id: userId } = await params;

    if (!userId || !/^[0-9a-fA-F]{24}$/.test(userId)) {
      throw ApiError.BadRequest("Invalid user ID.");
    }

    const user = await UserModel.findById(userId).select("-passwordHash").lean().exec();
    if (!user) {
      throw ApiError.NotFound("User not found.");
    }

    // Fetch memberships with populated institute
    const rawMemberships = await MembershipModel.find({ userId: (user as any)._id })
      .populate("instituteId", "name slug subscriptionPlan subscriptionStatus subscriptionExpiresAt subscriptionBillingCycle")
      .lean()
      .exec();

    const memberships = await Promise.all(
      rawMemberships.map(async (m: any) => {
        const institute = m.instituteId as any;
        const instituteId = institute?._id;

        const base = {
          id: m._id.toString(),
          instituteName: institute?.name || "Unknown",
          instituteSlug: institute?.slug || "",
          role: m.role,
          status: m.status,
          joinedAt: m.createdAt,
          institute: instituteId
            ? {
                subscriptionPlan: institute.subscriptionPlan ?? null,
                subscriptionStatus: institute.subscriptionStatus ?? null,
                subscriptionExpiresAt: institute.subscriptionExpiresAt ?? null,
                subscriptionBillingCycle: institute.subscriptionBillingCycle ?? null,
              }
            : null,
        };

        if (m.role === "institute_owner" && instituteId) {
          const [studentCount, recentPayments] = await Promise.all([
            StudentModel.countDocuments({ instituteId }).exec(),
            SubscriptionPaymentModel.find({ instituteId })
              .sort({ createdAt: -1 })
              .limit(3)
              .lean()
              .exec(),
          ]);
          return {
            ...base,
            studentCount,
            recentPayments: recentPayments.map((p: any) => ({
              id: p._id.toString(),
              planId: p.planId,
              billingCycle: p.billingCycle,
              finalAmount: p.finalAmount,
              utrNumber: p.utrNumber,
              status: p.status,
              rejectionReason: p.rejectionReason ?? null,
              createdAt: p.createdAt,
            })),
          };
        }

        if (m.role === "student" && instituteId) {
          const studentProfile = await StudentModel.findOne({
            instituteId,
            userId: (user as any)._id,
          })
            .lean()
            .exec();
          return {
            ...base,
            studentProfile: studentProfile
              ? {
                  admissionNumber: (studentProfile as any).admissionNumber,
                  status: (studentProfile as any).status,
                  batchId: (studentProfile as any).batchId?.toString() ?? null,
                  firstName: (studentProfile as any).firstName,
                  lastName: (studentProfile as any).lastName,
                  guardianName: (studentProfile as any).guardianName ?? null,
                  guardianPhone: (studentProfile as any).guardianPhone ?? null,
                  admissionDate: (studentProfile as any).admissionDate ?? null,
                }
              : null,
          };
        }

        return base;
      })
    );

    const u = user as any;

    return {
      user: {
        id: u._id.toString(),
        name: u.name,
        email: u.email,
        phone: u.phone ?? null,
        photoUrl: u.photoUrl ?? null,
        status: u.status,
        designation: u.designation ?? null,
        qualification: u.qualification ?? null,
        experience: u.experience ?? null,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt ?? null,
      },
      memberships,
    };
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const { id: userId } = await params;

    if (!userId || !/^[0-9a-fA-F]{24}$/.test(userId)) {
      throw ApiError.BadRequest("Invalid user ID.");
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }

    const { action, status } = body as { action?: string; status?: string };

    const user = await UserModel.findById(userId).exec();
    if (!user) {
      throw ApiError.NotFound("User not found.");
    }

    switch (action) {
      case "suspend": {
        if (user.status === "suspended") {
          throw ApiError.BadRequest("User is already suspended.");
        }
        user.status = "suspended";
        await user.save();

        // Also suspend all memberships
        await MembershipModel.updateMany(
          { userId: user._id, status: "active" },
          { $set: { status: "suspended" } }
        ).exec();

        logger.info("Super admin: user suspended", {
          targetUserId: userId,
          targetEmail: user.email,
        });

        return { success: true, message: `User "${user.name}" has been suspended.` };
      }

      case "activate": {
        if (user.status === "active") {
          throw ApiError.BadRequest("User is already active.");
        }
        user.status = "active";
        await user.save();

        logger.info("Super admin: user activated", {
          targetUserId: userId,
          targetEmail: user.email,
        });

        return { success: true, message: `User "${user.name}" has been activated.` };
      }

      case "force-reset-password": {
        const newPassword = `Reset@${Date.now().toString(36)}`;
        const passwordHash = await hashPassword(newPassword);
        user.passwordHash = passwordHash;
        await user.save();

        // Increment tokenVersion to revoke all sessions
        await UserModel.updateOne(
          { _id: user._id },
          { $inc: { tokenVersion: 1 } }
        ).exec();

        logger.info("Super admin: force password reset", {
          targetUserId: userId,
          targetEmail: user.email,
        });

        return {
          success: true,
          message: `Password reset for "${user.name}". New password: ${newPassword}`,
          newPassword,
        };
      }

      default:
        throw ApiError.BadRequest("Invalid action. Use: suspend, activate, force-reset-password.");
    }
  });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const { id: userId } = await params;

    if (!userId || !/^[0-9a-fA-F]{24}$/.test(userId)) {
      throw ApiError.BadRequest("Invalid user ID.");
    }

    // Prevent self-deletion
    if (ctx.user._id.toString() === userId) {
      throw ApiError.BadRequest("You cannot delete your own account.");
    }

    const user = await UserModel.findById(userId).exec();
    if (!user) {
      throw ApiError.NotFound("User not found.");
    }

    const userName = user.name;
    const userEmail = user.email;

    // Permanently delete all memberships for this user
    await MembershipModel.deleteMany({ userId: user._id }).exec();

    // Permanently delete the user
    await UserModel.deleteOne({ _id: user._id }).exec();

    logger.info("Super admin: user permanently deleted", {
      targetUserId: userId,
      targetEmail: userEmail,
      targetName: userName,
    });

    return { success: true, message: `User "${userName}" has been permanently deleted.` };
  });
}
