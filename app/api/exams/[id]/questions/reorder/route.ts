import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { QuestionModel, ExamModel } from "@/lib/server/models";
import { withInstituteScope, resolveInstituteId } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import mongoose from "mongoose";

const WRITE_ROLES = ["institute_owner", "admin", "teacher", "super_admin"];

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to reorder questions.");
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
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw ApiError.BadRequest("items array is required.");
    }

    const items: Array<{ id: string; order: number }> = body.items;

    // Validate all ids belong to this exam
    for (const item of items) {
      if (!mongoose.Types.ObjectId.isValid(item.id)) {
        throw ApiError.BadRequest(`Invalid question id: ${item.id}`);
      }
    }

    const questionIds = items.map((item) => new mongoose.Types.ObjectId(item.id));
    const foundCount = await QuestionModel.countDocuments({
      _id: { $in: questionIds },
      examId: new mongoose.Types.ObjectId(id),
      instituteId,
    }).exec();

    if (foundCount !== items.length) {
      throw ApiError.BadRequest("One or more question ids do not belong to this exam.");
    }

    const bulkOps = items.map((item) => ({
      updateOne: {
        filter: { _id: new mongoose.Types.ObjectId(item.id) },
        update: { $set: { order: item.order } },
      },
    }));

    await QuestionModel.bulkWrite(bulkOps);

    return { reordered: true };
  });
}
