import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth";
import { getOwnStudent } from "@/lib/server/portal-service";
import { ExamAttemptModel } from "@/lib/server/models";
import { ensureMongoConnected } from "@/lib/server/db";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import mongoose from "mongoose";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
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

    const body = await req.json();
    if (!body.questionId || typeof body.answer !== "string") {
      throw ApiError.BadRequest("questionId and answer are required.");
    }
    if (!mongoose.Types.ObjectId.isValid(body.questionId)) {
      throw ApiError.BadRequest("Invalid questionId.");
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

    const qObjId = new mongoose.Types.ObjectId(body.questionId);
    const existingIdx = attempt.answers.findIndex(
      (a) => a.questionId.toString() === body.questionId
    );

    if (existingIdx >= 0) {
      // Update in place using arrayFilters
      await ExamAttemptModel.findOneAndUpdate(
        {
          examId: new mongoose.Types.ObjectId(id),
          studentId: student._id,
          instituteId: ctx.institute._id,
        },
        { $set: { "answers.$[elem].answer": body.answer } },
        { arrayFilters: [{ "elem.questionId": qObjId }] }
      ).exec();
    } else {
      // Push new entry
      await ExamAttemptModel.findOneAndUpdate(
        {
          examId: new mongoose.Types.ObjectId(id),
          studentId: student._id,
          instituteId: ctx.institute._id,
        },
        {
          $push: {
            answers: {
              questionId: qObjId,
              answer: body.answer,
              marksAwarded: 0,
            },
          },
        }
      ).exec();
    }

    return { saved: true };
  });
}
