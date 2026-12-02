import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { LeadModel, StudentModel, MembershipModel } from "./models";
import { withInstituteScope, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { logger } from "./logger";
import { ensureMongoConnected } from "./db";
import { BulkLeadActionInput, BulkStudentActionInput } from "./validation";

export async function bulkLeadAction(
  ctx: AuthenticatedContext,
  data: BulkLeadActionInput
): Promise<{ success: boolean; affected: number; message: string }> {
  await ensureMongoConnected();

  const objectIds = data.ids.map((id) => new mongoose.Types.ObjectId(id));
  const instituteId = ctx.institute._id;

  const filter = withInstituteScope(ctx, { _id: { $in: objectIds } });

  switch (data.action) {
    case "delete": {
      const result = await LeadModel.deleteMany(filter).exec();
      logger.info("Bulk lead delete", {
        instituteId: instituteId.toString(),
        count: result.deletedCount,
        userId: ctx.user._id.toString(),
      });
      return {
        success: true,
        affected: result.deletedCount,
        message: `${result.deletedCount} lead(s) deleted successfully.`,
      };
    }

    case "assign": {
      if (!data.value || !mongoose.Types.ObjectId.isValid(data.value)) {
        throw ApiError.BadRequest("Valid assignee user ID is required.");
      }
      // Validate assignee belongs to this institute with correct role
      const assigneeMembership = await MembershipModel.findOne({
        userId: new mongoose.Types.ObjectId(data.value),
        instituteId,
        status: "active",
      }).lean().exec();

      if (!assigneeMembership) {
        throw ApiError.BadRequest("Assignee is not a member of this institute.", {
          code: "E_INVALID_ASSIGNEE",
        });
      }

      const validLeadRoles = ["institute_owner", "admin", "counselor"];
      if (!validLeadRoles.includes(assigneeMembership.role)) {
        throw ApiError.BadRequest(`User role "${assigneeMembership.role}" cannot be assigned leads.`, {
          code: "E_INVALID_ASSIGNEE_ROLE",
        });
      }

      const result = await LeadModel.updateMany(
        filter,
        {
          $set: {
            assignedTo: new mongoose.Types.ObjectId(data.value),
            updatedBy: resolveUserId(ctx),
          },
        }
      ).exec();
      logger.info("Bulk lead assign", {
        instituteId: instituteId.toString(),
        count: result.modifiedCount,
        assigneeId: data.value,
        userId: ctx.user._id.toString(),
      });
      return {
        success: true,
        affected: result.modifiedCount,
        message: `${result.modifiedCount} lead(s) assigned successfully.`,
      };
    }

    case "status": {
      if (!data.value) {
        throw ApiError.BadRequest("Status value is required.");
      }
      const validStatuses = ["new_enquiry", "contacted", "demo_scheduled", "trial_class", "negotiation", "enrolled", "lost"];
      if (!validStatuses.includes(data.value)) {
        throw ApiError.BadRequest("Invalid status value.");
      }
      const result = await LeadModel.updateMany(
        filter,
        {
          $set: {
            status: data.value,
            updatedBy: resolveUserId(ctx),
          },
        }
      ).exec();
      logger.info("Bulk lead status change", {
        instituteId: instituteId.toString(),
        count: result.modifiedCount,
        status: data.value,
        userId: ctx.user._id.toString(),
      });
      return {
        success: true,
        affected: result.modifiedCount,
        message: `${result.modifiedCount} lead(s) status updated to "${data.value}".`,
      };
    }

    case "score": {
      if (!data.value) {
        throw ApiError.BadRequest("Score value is required.");
      }
      const validScores = ["hot", "warm", "cold"];
      if (!validScores.includes(data.value)) {
        throw ApiError.BadRequest("Invalid score value.");
      }
      const result = await LeadModel.updateMany(
        filter,
        {
          $set: {
            score: data.value,
            updatedBy: resolveUserId(ctx),
          },
        }
      ).exec();
      logger.info("Bulk lead score change", {
        instituteId: instituteId.toString(),
        count: result.modifiedCount,
        score: data.value,
        userId: ctx.user._id.toString(),
      });
      return {
        success: true,
        affected: result.modifiedCount,
        message: `${result.modifiedCount} lead(s) score updated to "${data.value}".`,
      };
    }

    default:
      throw ApiError.BadRequest("Invalid action.");
  }
}

export async function bulkStudentAction(
  ctx: AuthenticatedContext,
  data: BulkStudentActionInput
): Promise<{ success: boolean; affected: number; message: string }> {
  await ensureMongoConnected();

  const objectIds = data.ids.map((id) => new mongoose.Types.ObjectId(id));
  const instituteId = ctx.institute._id;

  const filter = withInstituteScope(ctx, { _id: { $in: objectIds } });

  switch (data.action) {
    case "delete": {
      const result = await StudentModel.deleteMany(filter).exec();
      logger.info("Bulk student delete", {
        instituteId: instituteId.toString(),
        count: result.deletedCount,
        userId: ctx.user._id.toString(),
      });
      return {
        success: true,
        affected: result.deletedCount,
        message: `${result.deletedCount} student(s) deleted successfully.`,
      };
    }

    case "status": {
      if (!data.value) {
        throw ApiError.BadRequest("Status value is required.");
      }
      const validStatuses = ["active", "inactive", "dropped", "alumni"];
      if (!validStatuses.includes(data.value)) {
        throw ApiError.BadRequest("Invalid status value.");
      }
      const result = await StudentModel.updateMany(
        filter,
        {
          $set: {
            status: data.value,
            updatedBy: resolveUserId(ctx),
          },
        }
      ).exec();
      logger.info("Bulk student status change", {
        instituteId: instituteId.toString(),
        count: result.modifiedCount,
        status: data.value,
        userId: ctx.user._id.toString(),
      });
      return {
        success: true,
        affected: result.modifiedCount,
        message: `${result.modifiedCount} student(s) status updated to "${data.value}".`,
      };
    }

    default:
      throw ApiError.BadRequest("Invalid action.");
  }
}
