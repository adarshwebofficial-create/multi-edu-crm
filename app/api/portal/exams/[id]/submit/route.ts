import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth";
import { getOwnStudent } from "@/lib/server/portal-service";
import { ExamAttemptModel, ExamModel, QuestionModel } from "@/lib/server/models";
import { withInstituteScope } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import mongoose from "mongoose";

export const dynamic = "force-dynamic";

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
      throw ApiError.NotFound("Exam not found.");
    }

    const attempt = await ExamAttemptModel.findOne({
      examId: new mongoose.Types.ObjectId(id),
      studentId: student._id,
      instituteId: ctx.institute._id,
    }).exec();

    if (!attempt) {
      throw ApiError.NotFound("No active attempt found for this exam.");
    }
    if (attempt.isSubmitted) {
      throw ApiError.Conflict("This exam has already been submitted.");
    }

    // Load all questions for auto-scoring
    const questions = await QuestionModel.find({
      examId: new mongoose.Types.ObjectId(id),
      instituteId: ctx.institute._id,
    }).lean().exec();

    const questionMap = new Map(
      (questions as any[]).map((q) => [q._id.toString(), q])
    );

    // Auto-score each answer
    let totalMarksObtained = 0;
    for (const ans of attempt.answers) {
      const q = questionMap.get(ans.questionId.toString()) as any;
      if (!q) continue;

      let marksAwarded = 0;
      const answer = ans.answer ?? "";

      if (q.type === "mcq_single") {
        const correct = q.correctOptionIds?.[0] ?? "";
        if (answer === correct) {
          marksAwarded = q.marks;
        } else {
          marksAwarded = Math.max(0, q.marks - (q.negativeMarks ?? 0));
        }
      } else if (q.type === "mcq_multi") {
        // Full marks only if answer (comma-separated sorted) matches sorted correctOptionIds
        const correctSorted = [...(q.correctOptionIds ?? [])].sort().join(",");
        const answerSorted = answer.split(",").map((s: string) => s.trim()).filter(Boolean).sort().join(",");
        marksAwarded = answerSorted === correctSorted ? q.marks : 0;
      } else if (q.type === "fill") {
        const correct = (q.correctAnswers?.[0] ?? "").trim().toLowerCase();
        const given = answer.trim().toLowerCase();
        marksAwarded = given === correct ? q.marks : 0;
      } else {
        // code, subjective — teacher reviews manually
        marksAwarded = 0;
      }

      ans.marksAwarded = marksAwarded;
      totalMarksObtained += marksAwarded;
    }

    const examTotalMarks = (exam as any).totalMarks || 1;
    const percentScore = Math.round((totalMarksObtained / examTotalMarks) * 100 * 100) / 100;

    attempt.isSubmitted = true;
    attempt.submittedAt = new Date();
    attempt.totalMarksObtained = totalMarksObtained;
    attempt.percentScore = percentScore;
    await attempt.save();

    const showResults = Boolean((exam as any).showResultsImmediately);

    if (showResults) {
      // Sync to parent exam results
      const updated = await ExamModel.findOneAndUpdate(
        withInstituteScope(ctx, {
          _id: new mongoose.Types.ObjectId(id),
          "results.studentId": student._id,
        }),
        {
          $set: {
            "results.$.marksObtained": totalMarksObtained,
            "results.$.isAbsent": false,
          },
        }
      ).exec();

      if (!updated) {
        await ExamModel.findOneAndUpdate(
          withInstituteScope(ctx, {
            _id: new mongoose.Types.ObjectId(id),
            "results.studentId": { $ne: student._id },
          }),
          {
            $push: {
              results: {
                studentId: student._id,
                marksObtained: totalMarksObtained,
                isAbsent: false,
              },
            },
          }
        ).exec();
      }
    }

    return {
      submitted: true,
      showResults,
      totalMarksObtained,
      percentScore,
      totalMarks: examTotalMarks,
    };
  });
}
