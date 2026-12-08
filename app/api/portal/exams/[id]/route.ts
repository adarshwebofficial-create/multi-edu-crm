import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth";
import { getOwnStudent } from "@/lib/server/portal-service";
import { BatchModel, ExamModel, QuestionModel } from "@/lib/server/models";
import { withInstituteScope } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import mongoose from "mongoose";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuth();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw ApiError.NotFound("Exam not found.");
    }

    await ensureMongoConnected();
    const student = await getOwnStudent(ctx);

    const exam = await ExamModel.findOne({
      _id: new mongoose.Types.ObjectId(id),
      instituteId: ctx.institute._id,
      isPublished: true,
    }).lean().exec();

    if (!exam) {
      throw ApiError.NotFound("Exam not found or not published.");
    }

    // Verify student's batch matches exam's batchId
    const batch = await BatchModel.findOne(
      withInstituteScope(ctx, {
        _id: (exam as any).batchId,
        studentIds: student._id,
      })
    ).lean().exec();

    if (!batch) {
      throw ApiError.Forbidden("You are not enrolled in the batch for this exam.");
    }

    const rawQuestions = await QuestionModel.find({
      examId: new mongoose.Types.ObjectId(id),
      instituteId: ctx.institute._id,
    }).sort({ order: 1 }).lean().exec();

    // Strip sensitive answer fields
    const questions = (rawQuestions as any[]).map((q) => {
      const { correctOptionIds, correctAnswers, expectedOutput, ...safe } = q;
      return {
        ...safe,
        id: q._id.toString(),
      };
    });

    return {
      id: (exam as any)._id.toString(),
      batchId: (exam as any).batchId?.toString() ?? "",
      title: (exam as any).title,
      subject: (exam as any).subject,
      examDate: new Date((exam as any).examDate).toISOString(),
      totalMarks: (exam as any).totalMarks,
      passingMarks: (exam as any).passingMarks,
      durationMinutes: (exam as any).durationMinutes ?? null,
      instructions: (exam as any).instructions ?? null,
      questionType: (exam as any).questionType ?? "subjective",
      showResultsImmediately: (exam as any).showResultsImmediately ?? true,
      allowedViolations: (exam as any).allowedViolations ?? 3,
      questions,
    };
  });
}
