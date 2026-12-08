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
  { params }: { params: Promise<{ id: string; studentId: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view attempt details.");
    }
    const { id, studentId } = await params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(studentId)) {
      throw ApiError.NotFound("Attempt not found.");
    }
    await ensureMongoConnected();

    const instituteId = resolveInstituteId(ctx);

    const exam = await ExamModel.findOne(
      withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(id) })
    ).lean().exec();
    if (!exam) {
      throw ApiError.NotFound("Exam not found.");
    }

    const attempt = await ExamAttemptModel.findOne({
      examId: new mongoose.Types.ObjectId(id),
      studentId: new mongoose.Types.ObjectId(studentId),
      instituteId,
    })
      .populate("answers.questionId")
      .lean()
      .exec();

    if (!attempt) {
      throw ApiError.NotFound("Attempt not found.");
    }

    return attempt;
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; studentId: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to grade attempts.");
    }
    const { id, studentId } = await params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(studentId)) {
      throw ApiError.NotFound("Attempt not found.");
    }
    await ensureMongoConnected();

    const instituteId = resolveInstituteId(ctx);

    const exam = await ExamModel.findOne(
      withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(id) })
    ).lean().exec();
    if (!exam) {
      throw ApiError.NotFound("Exam not found.");
    }

    const body = await req.json();
    if (!Array.isArray(body.answers)) {
      throw ApiError.BadRequest("answers array is required.");
    }

    const attempt = await ExamAttemptModel.findOne({
      examId: new mongoose.Types.ObjectId(id),
      studentId: new mongoose.Types.ObjectId(studentId),
      instituteId,
    }).exec();

    if (!attempt) {
      throw ApiError.NotFound("Attempt not found.");
    }

    // Update each answer's marksAwarded
    for (const item of body.answers as Array<{ questionId: string; marksAwarded: number }>) {
      if (!mongoose.Types.ObjectId.isValid(item.questionId)) continue;
      const idx = attempt.answers.findIndex(
        (a) => a.questionId.toString() === item.questionId
      );
      if (idx >= 0) {
        attempt.answers[idx].marksAwarded = item.marksAwarded;
      }
    }

    const totalMarksObtained = attempt.answers.reduce((sum, a) => sum + (a.marksAwarded || 0), 0);
    const examTotalMarks = (exam as any).totalMarks || 1;
    const percentScore = Math.round((totalMarksObtained / examTotalMarks) * 100 * 100) / 100;

    attempt.totalMarksObtained = totalMarksObtained;
    attempt.percentScore = percentScore;
    await attempt.save();

    // Sync to IExamResult in parent exam
    await ExamModel.findOneAndUpdate(
      withInstituteScope(ctx, {
        _id: new mongoose.Types.ObjectId(id),
        "results.studentId": new mongoose.Types.ObjectId(studentId),
      }),
      {
        $set: {
          "results.$.marksObtained": totalMarksObtained,
          "results.$.isAbsent": false,
        },
      }
    ).exec();

    // If no results entry existed, push one
    await ExamModel.findOneAndUpdate(
      withInstituteScope(ctx, {
        _id: new mongoose.Types.ObjectId(id),
        "results.studentId": { $ne: new mongoose.Types.ObjectId(studentId) },
      }),
      {
        $push: {
          results: {
            studentId: new mongoose.Types.ObjectId(studentId),
            marksObtained: totalMarksObtained,
            isAbsent: false,
          },
        },
      }
    ).exec();

    return { graded: true, totalMarksObtained, percentScore };
  });
}
