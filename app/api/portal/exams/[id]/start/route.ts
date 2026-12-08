import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth";
import { getOwnStudent } from "@/lib/server/portal-service";
import { BatchModel, ExamModel, ExamAttemptModel, QuestionModel } from "@/lib/server/models";
import { withInstituteScope } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import mongoose from "mongoose";

export const dynamic = "force-dynamic";

/** Seeded Fisher-Yates shuffle — no extra package */
function seededShuffle<T>(arr: T[], seed: number): T[] {
  const result = [...arr];
  let s = seed;
  for (let i = result.length - 1; i > 0; i--) {
    // LCG pseudo-random
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    const j = Math.abs(s) % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export async function POST(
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

    // Verify batch membership
    const batch = await BatchModel.findOne(
      withInstituteScope(ctx, {
        _id: (exam as any).batchId,
        studentIds: student._id,
      })
    ).lean().exec();

    if (!batch) {
      throw ApiError.Forbidden("You are not enrolled in the batch for this exam.");
    }

    // Check existing attempt
    const existingAttempt = await ExamAttemptModel.findOne({
      examId: new mongoose.Types.ObjectId(id),
      studentId: student._id,
      instituteId: ctx.institute._id,
    }).lean().exec();

    if (existingAttempt) {
      if ((existingAttempt as any).isSubmitted) {
        throw ApiError.Conflict("You have already submitted this exam.");
      }
      // Resume existing attempt
      const rawQuestions = await QuestionModel.find({
        examId: new mongoose.Types.ObjectId(id),
        instituteId: ctx.institute._id,
      }).sort({ order: 1 }).lean().exec();

      const seed = parseInt(student._id.toString().slice(-4), 16);
      const shuffled = seededShuffle(rawQuestions as any[], seed).map((q: any) => {
        const { correctOptionIds, correctAnswers, expectedOutput, ...safe } = q;
        return { ...safe, id: q._id.toString() };
      });

      return {
        attemptId: (existingAttempt as any)._id.toString(),
        startedAt: (existingAttempt as any).startedAt,
        durationMinutes: (exam as any).durationMinutes ?? null,
        allowedViolations: (exam as any).allowedViolations ?? 3,
        questions: shuffled,
        resumed: true,
      };
    }

    // Create new attempt
    const newAttempt = await ExamAttemptModel.create({
      examId: new mongoose.Types.ObjectId(id),
      studentId: student._id,
      instituteId: ctx.institute._id,
      startedAt: new Date(),
    });

    const rawQuestions = await QuestionModel.find({
      examId: new mongoose.Types.ObjectId(id),
      instituteId: ctx.institute._id,
    }).sort({ order: 1 }).lean().exec();

    const seed = parseInt(student._id.toString().slice(-4), 16);
    const shuffled = seededShuffle(rawQuestions as any[], seed).map((q: any) => {
      const { correctOptionIds, correctAnswers, expectedOutput, ...safe } = q;
      return { ...safe, id: q._id.toString() };
    });

    return {
      attemptId: newAttempt._id.toString(),
      startedAt: newAttempt.startedAt,
      durationMinutes: (exam as any).durationMinutes ?? null,
      allowedViolations: (exam as any).allowedViolations ?? 3,
      questions: shuffled,
      resumed: false,
    };
  });
}
