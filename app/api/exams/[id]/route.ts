import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { getExam, deleteExam } from "@/lib/server/exam-service";
import mongoose from "mongoose";
import { ExamModel } from "@/lib/server/models";
import { withInstituteScope, resolveUserId } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";

const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "super_admin"];
const DELETE_ROLES = ["institute_owner", "admin", "super_admin"];
const WRITE_ROLES = ["institute_owner", "admin", "teacher", "super_admin"];

const ALLOWED_UPDATE_FIELDS = [
  "title",
  "subject",
  "examDate",
  "durationMinutes",
  "instructions",
  "questionType",
  "showResultsImmediately",
  "allowedViolations",
  "passingMarks",
] as const;

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view exam.");
    }
    const { id } = await params;
    return getExam(ctx, id);
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to update exam.");
    }
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw ApiError.NotFound("Exam not found.");
    }
    await ensureMongoConnected();
    const body = await req.json();

    // Pick only allowed fields — explicitly exclude batchId
    const $set: Record<string, unknown> = {};
    for (const field of ALLOWED_UPDATE_FIELDS) {
      if (body[field] !== undefined) {
        $set[field] = body[field];
      }
    }
    $set.updatedBy = resolveUserId(ctx);

    if (Object.keys($set).length <= 1) {
      throw ApiError.BadRequest("No valid fields provided for update.");
    }

    // Reject passingMarks > totalMarks (422 Unprocessable Entity)
    if ($set.passingMarks !== undefined) {
      const existing = await ExamModel.findOne(
        withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(id) })
      ).select("totalMarks").lean().exec();
      if (!existing) {
        throw ApiError.NotFound("Exam not found.");
      }
      const effectiveTotal = $set.totalMarks !== undefined
        ? Number($set.totalMarks)
        : (existing as any).totalMarks as number;
      if (Number($set.passingMarks) > effectiveTotal) {
        return new Response(
          JSON.stringify({
            success: false,
            error: { code: "E_VALIDATION", message: "passingMarks cannot exceed totalMarks." },
          }),
          { status: 422, headers: { "Content-Type": "application/json" } }
        );
      }
    }

    const updated = await ExamModel.findOneAndUpdate(
      withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(id) }),
      { $set },
      { new: true }
    ).lean().exec();

    if (!updated) {
      throw ApiError.NotFound("Exam not found.");
    }

    return getExam(ctx, id);
  });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!DELETE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to delete exam.");
    }
    const { id } = await params;
    await deleteExam(ctx, id);
    return { deleted: true };
  });
}
