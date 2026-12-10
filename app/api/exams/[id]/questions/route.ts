import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { QuestionModel, ExamModel } from "@/lib/server/models";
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
      throw ApiError.Forbidden("You do not have permission to view questions.");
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

    const questions = await QuestionModel.find({
      examId: new mongoose.Types.ObjectId(id),
      instituteId,
    }).sort({ order: 1 }).lean().exec();

    return questions;
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to add questions.");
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

    const body = await req.json();
    if (!body.type) {
      throw ApiError.BadRequest("Question type is required.");
    }
    if (!body.text || typeof body.text !== "string" || !body.text.trim()) {
      throw ApiError.BadRequest("Question text is required.");
    }

    const existingCount = await QuestionModel.countDocuments({
      examId: new mongoose.Types.ObjectId(id),
      instituteId,
    }).exec();

    const question = await QuestionModel.create({
      examId: new mongoose.Types.ObjectId(id),
      instituteId,
      type: body.type,
      text: body.text.trim(),
      marks: body.marks ?? 1,
      negativeMarks: body.negativeMarks ?? 0,
      options: body.options ?? [],
      correctOptionIds: body.correctOptionIds ?? [],
      correctAnswers: body.correctAnswers ?? [],
      expectedOutput: body.expectedOutput ?? "",
      language: body.language ?? "any",
      order: existingCount,
    });

    // Recalculate totalMarks and proportionally rescale passingMarks
    const agg = await QuestionModel.aggregate([
      { $match: { examId: new mongoose.Types.ObjectId(id), instituteId } },
      { $group: { _id: null, total: { $sum: "$marks" } } },
    ]).exec();
    const newTotal = agg[0]?.total ?? question.marks;

    const oldTotal = (exam as any).totalMarks as number;
    const oldPassing = (exam as any).passingMarks as number;
    let newPassing: number;
    if (oldTotal > 0) {
      newPassing = Math.max(1, Math.min(oldPassing, Math.round(oldPassing * newTotal / oldTotal)));
    } else {
      newPassing = Math.min(oldPassing, newTotal);
    }

    await ExamModel.findByIdAndUpdate(id, { $set: { totalMarks: newTotal, passingMarks: newPassing } }).exec();

    return question;
  });
}
