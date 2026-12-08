import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { ExamAttemptModel, ExamModel } from "@/lib/server/models";
import { withInstituteScope, resolveInstituteId } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import mongoose from "mongoose";

const WRITE_ROLES = ["institute_owner", "admin", "teacher", "super_admin"];

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view attempts.");
    }
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw ApiError.NotFound("Exam not found.");
    }
    await ensureMongoConnected();

    const instituteId = resolveInstituteId(ctx);

    const exam = await ExamModel.findOne(
      withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(id) })
    ).lean().exec();
    if (!exam) {
      throw ApiError.NotFound("Exam not found.");
    }

    const attempts = await ExamAttemptModel.find({
      examId: new mongoose.Types.ObjectId(id),
      instituteId,
    })
      .populate("studentId", "firstName lastName admissionNumber")
      .lean()
      .exec();

    return (attempts as any[]).map((a) => {
      const s = a.studentId && typeof a.studentId === "object" ? a.studentId : null;
      return {
        attemptId: a._id.toString(),
        studentId: s ? s._id.toString() : (a.studentId ? a.studentId.toString() : ""),
        studentName: s ? `${s.firstName ?? ""} ${s.lastName ?? ""}`.trim() : "Student",
        admissionNumber: s ? (s.admissionNumber ?? "") : "",
        isSubmitted: a.isSubmitted,
        autoSubmitted: a.autoSubmitted,
        totalMarksObtained: a.totalMarksObtained,
        percentScore: a.percentScore,
        violationCount: a.violationCount,
        tabSwitchCount: a.tabSwitchCount,
        fullscreenExitCount: a.fullscreenExitCount,
        submittedAt: a.submittedAt ?? null,
      };
    });
  });
}
