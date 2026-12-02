import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { InstituteModel, MembershipModel, StudentModel, BatchModel, LeadModel, UserModel } from "@/lib/server/models";
import { logger } from "@/lib/server/logger";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const { id: instituteId } = await params;

    if (!instituteId || !/^[0-9a-fA-F]{24}$/.test(instituteId)) {
      throw ApiError.BadRequest("Invalid institute ID.");
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }

    const { action } = body as { action?: string };

    const institute = await InstituteModel.findById(instituteId).exec();
    if (!institute) {
      throw ApiError.NotFound("Institute not found.");
    }

    switch (action) {
      case "suspend": {
        if (institute.status === "suspended") {
          throw ApiError.BadRequest("Institute is already suspended.");
        }
        institute.status = "suspended";
        await institute.save();

        // Suspend all memberships in this institute
        await MembershipModel.updateMany(
          { instituteId: institute._id, status: "active" },
          { $set: { status: "suspended" } }
        ).exec();

        logger.info("Super admin: institute suspended", {
          instituteId: institute._id.toString(),
          instituteName: institute.name,
        });

        return { success: true, message: `Institute "${institute.name}" has been suspended.` };
      }

      case "reactivate": {
        if (institute.status === "active") {
          throw ApiError.BadRequest("Institute is already active.");
        }
        institute.status = "active";
        await institute.save();

        // Reactivate memberships
        await MembershipModel.updateMany(
          { instituteId: institute._id, status: "suspended" },
          { $set: { status: "active" } }
        ).exec();

        logger.info("Super admin: institute reactivated", {
          instituteId: institute._id.toString(),
          instituteName: institute.name,
        });

        return { success: true, message: `Institute "${institute.name}" has been reactivated.` };
      }

      case "delete": {
        // Get counts before deletion
        const [studentCount, batchCount, leadCount, memberCount] = await Promise.all([
          StudentModel.countDocuments({ instituteId: institute._id }),
          BatchModel.countDocuments({ instituteId: institute._id }),
          LeadModel.countDocuments({ instituteId: institute._id }),
          MembershipModel.countDocuments({ instituteId: institute._id }),
        ]);

        // Delete all institute data
        await Promise.all([
          StudentModel.deleteMany({ instituteId: institute._id }),
          BatchModel.deleteMany({ instituteId: institute._id }),
          LeadModel.deleteMany({ instituteId: institute._id }),
          MembershipModel.deleteMany({ instituteId: institute._id }),
          InstituteModel.findByIdAndDelete(institute._id),
        ]);

        logger.info("Super admin: institute deleted", {
          instituteId: institute._id.toString(),
          instituteName: institute.name,
          deletedStudents: studentCount,
          deletedBatches: batchCount,
          deletedLeads: leadCount,
          deletedMembers: memberCount,
        });

        return {
          success: true,
          message: `Institute "${institute.name}" and all associated data (${studentCount} students, ${batchCount} batches, ${leadCount} leads, ${memberCount} members) have been permanently deleted.`,
        };
      }

      default:
        throw ApiError.BadRequest("Invalid action. Use: suspend, reactivate, delete.");
    }
  });
}
