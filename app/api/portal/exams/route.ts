import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth";
import { getOwnStudent } from "@/lib/server/portal-service";
import { BatchModel, ExamModel, ExamAttemptModel } from "@/lib/server/models";
import { withInstituteScope } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import { withApiHandler } from "@/lib/server/errors";
import mongoose from "mongoose";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuth();
    await ensureMongoConnected();

    const student = await getOwnStudent(ctx);

    const batch = await BatchModel.findOne(
      withInstituteScope(ctx, { studentIds: student._id })
    ).lean().exec();

    if (!batch) {
      return [];
    }

    const exams = await ExamModel.find({
      batchId: (batch as any)._id,
      instituteId: ctx.institute._id,
      isPublished: true,
    })
      .sort({ examDate: -1 })
      .lean()
      .exec();

    const examIds = (exams as any[]).map((e) => e._id);
    const attempts = await ExamAttemptModel.find({
      examId: { $in: examIds },
      studentId: student._id,
      instituteId: ctx.institute._id,
    })
      .select("examId isSubmitted")
      .lean()
      .exec();

    const attemptMap = new Map(
      (attempts as any[]).map((a) => [
        a.examId.toString(),
        a.isSubmitted ? "submitted" : "in_progress",
      ])
    );

    return (exams as any[]).map((exam) => {
      const attemptStatus = attemptMap.get(exam._id.toString()) ?? "not_started";
      return {
        id: exam._id.toString(),
        batchId: exam.batchId?.toString() ?? "",
        title: exam.title,
        subject: exam.subject,
        examDate: new Date(exam.examDate).toISOString(),
        totalMarks: exam.totalMarks,
        passingMarks: exam.passingMarks,
        durationMinutes: exam.durationMinutes ?? null,
        instructions: exam.instructions ?? null,
        questionType: exam.questionType ?? "subjective",
        showResultsImmediately: exam.showResultsImmediately ?? true,
        allowedViolations: exam.allowedViolations ?? 3,
        isPublished: exam.isPublished,
        publishedAt: exam.publishedAt ?? null,
        createdAt: new Date(exam.createdAt).toISOString(),
        attemptStatus,
      };
    });
  });
}
