import { NextRequest } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/server/auth";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { ensureMongoConnected } from "@/lib/server/db";
import { getOwnStudent } from "@/lib/server/portal-service";
import { AnnouncementModel, BatchModel } from "@/lib/server/models";
import { toPublicAnnouncement } from "@/lib/server/announcement-service";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuth();

    if (ctx.role !== "student") {
      throw ApiError.Forbidden("Only students can access this endpoint.");
    }

    await ensureMongoConnected();

    const student = await getOwnStudent(ctx);

    // Resolve the student's current batch
    const batch = await BatchModel.findOne({
      instituteId: student.instituteId,
      studentIds: student._id,
    })
      .lean()
      .exec();

    const now = new Date();

    const announcements = await AnnouncementModel.find({
      instituteId: student.instituteId,
      $and: [
        {
          $or: [
            { target: { $in: ["all", "students"] } },
            {
              target: "specific_batch",
              targetBatchId: batch
                ? batch._id
                : new mongoose.Types.ObjectId("000000000000000000000000"),
            },
            { target: "specific_student", targetStudentIds: student._id },
          ],
        },
        {
          $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: now } }],
        },
      ],
    })
      .sort({ isPinned: -1, createdAt: -1 })
      .limit(50)
      .populate("createdBy", "name")
      .lean()
      .exec();

    return {
      announcements: announcements.map(toPublicAnnouncement),
    };
  });
}
