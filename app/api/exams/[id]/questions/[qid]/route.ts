import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { QuestionModel, ExamModel } from "@/lib/server/models";
import { withInstituteScope, resolveInstituteId } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import mongoose from "mongoose";

const WRITE_ROLES = ["institute_owner", "admin", "teacher", "super_admin"];

const ALLOWED_QUESTION_FIELDS = [
  "type",
  "text",
  "marks",
  "negativeMarks",
  "options",
  "correctOptionIds",
  "correctAnswers",
  "expectedOutput",
  "language",
] as const;

async function recalcTotalMarks(examId: string, instituteId: mongoose.Types.ObjectId) {
  const agg = await QuestionModel.aggregate([
    { $match: { examId: new mongoose.Types.ObjectId(examId), instituteId } },
    { $group: { _id: null, total: { $sum: "$marks" } } },
  ]).exec();
  const totalMarks = agg[0]?.total ?? 0;
  await ExamModel.findByIdAndUpdate(examId, { $set: { totalMarks } }).exec();
  return totalMarks;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; qid: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to update questions.");
    }
    const { id, qid } = await params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(qid)) {
      throw ApiError.NotFound("Question not found.");
    }
    await ensureMongoConnected();

    const instituteId = resolveInstituteId(ctx);

    // Verify exam ownership
    const exam = await ExamModel.findOne(
      withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(id) })
    ).lean().exec();
    if (!exam) {
      throw ApiError.NotFound("Exam not found.");
    }

    const body = await req.json();
    const $set: Record<string, unknown> = {};
    for (const field of ALLOWED_QUESTION_FIELDS) {
      if (body[field] !== undefined) {
        $set[field] = body[field];
      }
    }

    if (Object.keys($set).length === 0) {
      throw ApiError.BadRequest("No valid fields provided for update.");
    }

    const updated = await QuestionModel.findOneAndUpdate(
      { _id: new mongoose.Types.ObjectId(qid), examId: new mongoose.Types.ObjectId(id), instituteId },
      { $set },
      { new: true }
    ).lean().exec();

    if (!updated) {
      throw ApiError.NotFound("Question not found.");
    }

    await recalcTotalMarks(id, instituteId);

    return updated;
  });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; qid: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to delete questions.");
    }
    const { id, qid } = await params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(qid)) {
      throw ApiError.NotFound("Question not found.");
    }
    await ensureMongoConnected();

    const instituteId = resolveInstituteId(ctx);

    // Verify exam ownership
    const exam = await ExamModel.findOne(
      withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(id) })
    ).lean().exec();
    if (!exam) {
      throw ApiError.NotFound("Exam not found.");
    }

    const deleted = await QuestionModel.findOneAndDelete({
      _id: new mongoose.Types.ObjectId(qid),
      examId: new mongoose.Types.ObjectId(id),
      instituteId,
    }).exec();

    if (!deleted) {
      throw ApiError.NotFound("Question not found.");
    }

    // Reorder remaining questions
    const remaining = await QuestionModel.find({
      examId: new mongoose.Types.ObjectId(id),
      instituteId,
    }).sort({ order: 1 }).lean().exec();

    if (remaining.length > 0) {
      const bulkOps = remaining.map((q: any, index: number) => ({
        updateOne: {
          filter: { _id: q._id },
          update: { $set: { order: index } },
        },
      }));
      await QuestionModel.bulkWrite(bulkOps);
    }

    await recalcTotalMarks(id, instituteId);

    return { deleted: true };
  });
}
