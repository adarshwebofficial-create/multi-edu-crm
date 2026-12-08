import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { QuestionModel, ExamModel, BatchModel, StudentModel } from "@/lib/server/models";
import { withInstituteScope, resolveInstituteId } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import { createNotification } from "@/lib/server/notification-service";
import mongoose from "mongoose";

const WRITE_ROLES = ["institute_owner", "admin", "teacher", "super_admin"];

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to publish exams.");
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
    const publish: boolean = Boolean(body.publish);

    if (publish) {
      const questionCount = await QuestionModel.countDocuments({
        examId: new mongoose.Types.ObjectId(id),
        instituteId,
      }).exec();
      if (questionCount < 1) {
        throw ApiError.BadRequest("Cannot publish an exam with no questions. Add at least one question first.");
      }
    }

    const updated = await ExamModel.findOneAndUpdate(
      withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(id) }),
      {
        $set: {
          isPublished: publish,
          ...(publish ? { publishedAt: new Date() } : { publishedAt: undefined }),
        },
      },
      { new: true }
    ).lean().exec();

    if (!updated) {
      throw ApiError.NotFound("Exam not found.");
    }

    // Fire-and-forget notifications when publishing
    if (publish) {
      const batch = await BatchModel.findById(exam.batchId).select("studentIds").lean().exec() as any;
      if (batch && batch.studentIds && batch.studentIds.length > 0) {
        const students = await StudentModel.find({
          _id: { $in: batch.studentIds },
          userId: { $exists: true, $ne: null },
        }).select("userId").lean().exec() as any[];

        const notificationPromises = students
          .filter((s: any) => s.userId)
          .map((s: any) =>
            createNotification({
              instituteId,
              recipientUserId: s.userId,
              type: "announcement",
              title: `New Test: ${(exam as any).title}`,
              message: `A new test has been published for your batch.${(exam as any).durationMinutes ? ` Duration: ${(exam as any).durationMinutes} min.` : ""}`,
              link: "/portal/exams",
              severity: "info",
            })
          );

        void Promise.all(notificationPromises);
      }
    }

    return {
      id: updated._id.toString(),
      isPublished: (updated as any).isPublished,
      publishedAt: (updated as any).publishedAt ?? null,
    };
  });
}
