import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { AnnouncementModel, IAnnouncement, BatchModel, MembershipModel, NotificationModel, StudentModel } from "./models";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { logger } from "./logger";
import { ensureMongoConnected } from "./db";
import { AnnouncementCreateInput, AnnouncementUpdateInput } from "./validation";

export interface PublicAnnouncement {
  id: string;
  title: string;
  content: string;
  priority: string;
  target: string;
  targetBatchId: string | null;
  targetStudentIds: string[];
  targetUserIds: string[];
  isPinned: boolean;
  expiresAt: string | null;
  createdBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

type LeanDoc = any;

export function toPublicAnnouncement(doc: LeanDoc): PublicAnnouncement {
  const cb = doc.createdBy && typeof doc.createdBy === "object" ? (doc.createdBy as LeanDoc) : null;
  const creator = cb?._id ? { id: String(cb._id), name: String(cb.name ?? "") } : null;

  return {
    id: String(doc._id),
    title: doc.title as string,
    content: doc.content as string,
    priority: doc.priority as string,
    target: doc.target as string,
    targetBatchId: doc.targetBatchId ? String(doc.targetBatchId) : null,
    targetStudentIds: ((doc.targetStudentIds as unknown[]) || []).map(String),
    targetUserIds:    ((doc.targetUserIds    as unknown[]) || []).map(String),
    isPinned:  Boolean(doc.isPinned),
    expiresAt: doc.expiresAt ? new Date(doc.expiresAt as string).toISOString() : null,
    createdBy: creator,
    createdAt: new Date(doc.createdAt as string).toISOString(),
    updatedAt: new Date(doc.updatedAt as string).toISOString(),
  };
}

export async function createAnnouncement(
  ctx: AuthenticatedContext,
  data: AnnouncementCreateInput
): Promise<PublicAnnouncement> {
  await ensureMongoConnected();

  const announcement = await AnnouncementModel.create({
    instituteId: resolveInstituteId(ctx),
    title: data.title,
    content: data.content,
    priority: data.priority,
    target: data.target,
    targetBatchId: data.targetBatchId ? new mongoose.Types.ObjectId(data.targetBatchId) : undefined,
    targetStudentIds: data.targetStudentIds?.map((id) => new mongoose.Types.ObjectId(id)),
    targetUserIds: data.targetUserIds?.map((id) => new mongoose.Types.ObjectId(id)),
    isPinned: data.isPinned,
    expiresAt: data.expiresAt instanceof Date ? data.expiresAt : undefined,
    createdBy: resolveUserId(ctx),
  });

  logger.info("Announcement created", {
    instituteId: ctx.institute._id.toString(),
    announcementId: (announcement as unknown as IAnnouncement)._id.toString(),
    userId: ctx.user._id.toString(),
  });

  // Fire-and-forget fan-out: create one Notification doc per targeted student.
  void (async () => {
    const instituteId = resolveInstituteId(ctx);
    let userIds: mongoose.Types.ObjectId[] = [];

    if (data.target === "all" || data.target === "students") {
      const members = await MembershipModel.find({
        instituteId,
        role: "student",
        status: "active",
      })
        .select("userId")
        .lean<{ userId: mongoose.Types.ObjectId }[]>()
        .exec();
      userIds = members.map((m) => m.userId);
    } else if (data.target === "specific_batch" && data.targetBatchId) {
      const batch = await BatchModel.findById(data.targetBatchId).lean().exec();
      if (batch && Array.isArray(batch.studentIds) && batch.studentIds.length) {
        const students = await StudentModel.find({
          _id: { $in: batch.studentIds },
        })
          .select("userId")
          .lean<{ userId?: mongoose.Types.ObjectId }[]>()
          .exec();
        userIds = students
          .map((s) => s.userId)
          .filter((u): u is mongoose.Types.ObjectId => Boolean(u));
      }
    } else if (data.target === "specific_student" && data.targetStudentIds?.length) {
      const students = await StudentModel.find({
        _id: { $in: data.targetStudentIds.map((id) => new mongoose.Types.ObjectId(id)) },
      })
        .select("userId")
        .lean<{ userId?: mongoose.Types.ObjectId }[]>()
        .exec();
      userIds = students
        .map((s) => s.userId)
        .filter((u): u is mongoose.Types.ObjectId => Boolean(u));
    }

    // 'staff' target → no notifications.
    if (userIds.length) {
      await NotificationModel.insertMany(
        userIds.map((uid) => ({
          instituteId,
          recipientUserId: uid,
          type: "announcement" as const,
          title: announcement.title,
          message: (announcement.content || "").slice(0, 120),
          severity: "info" as const,
          link: "/portal/announcements",
        }))
      );
    }
  })().catch(() => {});

  const populated = await AnnouncementModel.findById(announcement._id)
    .populate("createdBy", "name")
    .lean()
    .exec();

  return toPublicAnnouncement(populated);
}

export async function listAnnouncements(
  ctx: AuthenticatedContext,
  page: number = 1,
  limit: number = 20
) {
  await ensureMongoConnected();

  const scopedFilter = withInstituteScope(ctx, {});
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    AnnouncementModel.find(scopedFilter)
      .populate("createdBy", "name")
      .sort({ isPinned: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()
      .exec(),
    AnnouncementModel.countDocuments(scopedFilter),
  ]);

  return {
    data: docs.map(toPublicAnnouncement),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page < Math.ceil(total / limit),
      hasPreviousPage: page > 1,
    },
  };
}

export async function getAnnouncement(
  ctx: AuthenticatedContext,
  announcementId: string
): Promise<PublicAnnouncement> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(announcementId)) {
    throw ApiError.NotFound("Announcement not found.");
  }

  const doc = await AnnouncementModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(announcementId) })
  )
    .populate("createdBy", "name")
    .lean()
    .exec();

  if (!doc) throw ApiError.NotFound("Announcement not found.");
  return toPublicAnnouncement(doc);
}

export async function updateAnnouncement(
  ctx: AuthenticatedContext,
  announcementId: string,
  data: AnnouncementUpdateInput
): Promise<PublicAnnouncement> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(announcementId)) {
    throw ApiError.NotFound("Announcement not found.");
  }

  const updateFields: Record<string, unknown> = {};
  if (data.title !== undefined) updateFields.title = data.title;
  if (data.content !== undefined) updateFields.content = data.content;
  if (data.priority !== undefined) updateFields.priority = data.priority;
  if (data.target !== undefined) updateFields.target = data.target;
  if (data.targetBatchId !== undefined) {
    updateFields.targetBatchId = data.targetBatchId ? new mongoose.Types.ObjectId(data.targetBatchId) : undefined;
  }
  if (data.targetStudentIds !== undefined) {
    updateFields.targetStudentIds = data.targetStudentIds.map((id) => new mongoose.Types.ObjectId(id));
  }
  if (data.targetUserIds !== undefined) {
    updateFields.targetUserIds = data.targetUserIds.map((id) => new mongoose.Types.ObjectId(id));
  }
  if (data.isPinned !== undefined) updateFields.isPinned = data.isPinned;
  if (data.expiresAt !== undefined) {
    updateFields.expiresAt = data.expiresAt instanceof Date ? data.expiresAt : null;
  }

  if (Object.keys(updateFields).length === 0) {
    return getAnnouncement(ctx, announcementId);
  }

  const updated = await AnnouncementModel.findOneAndUpdate(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(announcementId) }),
    { $set: updateFields },
    { returnDocument: "after" }
  )
    .populate("createdBy", "name")
    .lean()
    .exec();

  if (!updated) throw ApiError.NotFound("Announcement not found.");

  logger.info("Announcement updated", {
    instituteId: ctx.institute._id.toString(),
    announcementId,
    userId: ctx.user._id.toString(),
  });

  return toPublicAnnouncement(updated);
}

export async function deleteAnnouncement(
  ctx: AuthenticatedContext,
  announcementId: string
): Promise<void> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(announcementId)) {
    throw ApiError.NotFound("Announcement not found.");
  }

  const deleted = await AnnouncementModel.findOneAndDelete(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(announcementId) })
  ).exec();

  if (!deleted) throw ApiError.NotFound("Announcement not found.");

  logger.info("Announcement deleted", {
    instituteId: ctx.institute._id.toString(),
    announcementId,
    userId: ctx.user._id.toString(),
  });
}
