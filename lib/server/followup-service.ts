import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { FollowUpModel, IFollowUp, MembershipModel } from "./models";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { logger } from "./logger";
import { ensureMongoConnected } from "./db";
import { FollowUpCreateInput, FollowUpUpdateInput, FollowUpListQuery } from "./validation";

export interface PublicFollowUp {
  id: string;
  leadId: string | null;
  studentId: string | null;
  type: string;
  subject: string;
  description: string | null;
  scheduledAt: string;
  completedAt: string | null;
  status: string;
  outcome: string | null;
  assignedTo: { id: string; name: string } | null;
  createdBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

type LeanDoc = any;

function toPublicFollowUp(doc: LeanDoc): PublicFollowUp {
  const assigneeRaw = doc.assignedTo && typeof doc.assignedTo === "object" ? (doc.assignedTo as LeanDoc) : null;
  const assignee = assigneeRaw?._id
    ? { id: String(assigneeRaw._id), name: String(assigneeRaw.name ?? "") }
    : doc.assignedTo
    ? { id: String(doc.assignedTo), name: "" }
    : null;

  const creatorRaw = doc.createdBy && typeof doc.createdBy === "object" ? (doc.createdBy as LeanDoc) : null;
  const creator = creatorRaw?._id
    ? { id: String(creatorRaw._id), name: String(creatorRaw.name ?? "") }
    : null;

  return {
    id: String(doc._id),
    leadId:      doc.leadId    ? String(doc.leadId)    : null,
    studentId:   doc.studentId ? String(doc.studentId) : null,
    type:        doc.type        as string,
    subject:     doc.subject     as string,
    description: (doc.description as string | null | undefined) ?? null,
    scheduledAt: new Date(doc.scheduledAt as string).toISOString(),
    completedAt: doc.completedAt ? new Date(doc.completedAt as string).toISOString() : null,
    status:      doc.status  as string,
    outcome:     (doc.outcome as string | null | undefined) ?? null,
    assignedTo:  assignee,
    createdBy:   creator,
    createdAt: new Date(doc.createdAt as string).toISOString(),
    updatedAt: new Date(doc.updatedAt as string).toISOString(),
  };
}

export async function createFollowUp(
  ctx: AuthenticatedContext,
  data: FollowUpCreateInput
): Promise<PublicFollowUp> {
  await ensureMongoConnected();

  let assigneeInfo: { id: string; name: string } | null = null;
  if (data.assignedTo) {
    const membership = await MembershipModel.findOne({
      userId: new mongoose.Types.ObjectId(data.assignedTo),
      instituteId: ctx.institute._id,
      status: "active",
    })
      .populate("userId", "name")
      .lean()
      .exec();

    if (!membership) {
      throw ApiError.BadRequest("Assigned user does not have an active membership.", { code: "E_INVALID_ASSIGNEE" });
    }
    const u = membership.userId as unknown as { _id: mongoose.Types.ObjectId; name: string };
    assigneeInfo = { id: u._id.toString(), name: u.name };
  }

  const followUp = await FollowUpModel.create({
    instituteId: resolveInstituteId(ctx),
    leadId: data.leadId ? new mongoose.Types.ObjectId(data.leadId) : undefined,
    studentId: data.studentId ? new mongoose.Types.ObjectId(data.studentId) : undefined,
    type: data.type,
    subject: data.subject,
    description: data.description || undefined,
    scheduledAt: data.scheduledAt,
    status: "pending",
    assignedTo: data.assignedTo ? new mongoose.Types.ObjectId(data.assignedTo) : undefined,
    createdBy: resolveUserId(ctx),
    updatedBy: resolveUserId(ctx),
  });

  logger.info("Follow-up created", {
    instituteId: ctx.institute._id.toString(),
    followUpId: (followUp as unknown as IFollowUp)._id.toString(),
    userId: ctx.user._id.toString(),
  });

  const populated = await FollowUpModel.findById(followUp._id)
    .populate("assignedTo", "name")
    .populate("createdBy", "name")
    .lean()
    .exec();

  return toPublicFollowUp(populated);
}

export async function listFollowUps(
  ctx: AuthenticatedContext,
  query: FollowUpListQuery
) {
  await ensureMongoConnected();

  const { page, limit, status, type, leadId, studentId, assignedTo, upcoming, overdue } = query;
  const filter: Record<string, unknown> = {};

  if (status) filter.status = status;
  if (type) filter.type = type;
  if (leadId) filter.leadId = new mongoose.Types.ObjectId(leadId);
  if (studentId) filter.studentId = new mongoose.Types.ObjectId(studentId);
  if (assignedTo) filter.assignedTo = new mongoose.Types.ObjectId(assignedTo);
  if (upcoming) {
    filter.scheduledAt = { $gte: new Date() };
    filter.status = "pending";
  }
  if (overdue) {
    filter.status = "pending";
    filter.scheduledAt = { $lt: new Date() };
  }

  const scopedFilter = withInstituteScope(ctx, filter);
  const effectiveLimit = overdue ? Math.max(limit, 100) : limit;
  const skip = (page - 1) * effectiveLimit;

  const [docs, total] = await Promise.all([
    FollowUpModel.find(scopedFilter)
      .populate("assignedTo", "name")
      .populate("createdBy", "name")
      .sort({ scheduledAt: overdue ? 1 : -1 })
      .skip(skip)
      .limit(effectiveLimit)
      .lean()
      .exec(),
    FollowUpModel.countDocuments(scopedFilter).exec(),
  ]);

  return {
    data: docs.map(toPublicFollowUp),
    pagination: {
      page,
      limit: effectiveLimit,
      total,
      totalPages: Math.ceil(total / effectiveLimit),
      hasNextPage: page < Math.ceil(total / effectiveLimit),
      hasPreviousPage: page > 1,
    },
  };
}

export async function getFollowUp(
  ctx: AuthenticatedContext,
  followUpId: string
): Promise<PublicFollowUp> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(followUpId)) {
    throw ApiError.NotFound("Follow-up not found.");
  }

  const doc = await FollowUpModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(followUpId) })
  )
    .populate("assignedTo", "name")
    .populate("createdBy", "name")
    .lean()
    .exec();

  if (!doc) throw ApiError.NotFound("Follow-up not found.");
  return toPublicFollowUp(doc);
}

export async function updateFollowUp(
  ctx: AuthenticatedContext,
  followUpId: string,
  data: FollowUpUpdateInput
): Promise<PublicFollowUp> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(followUpId)) {
    throw ApiError.NotFound("Follow-up not found.");
  }

  const updateFields: Record<string, unknown> = {};
  if (data.type !== undefined) updateFields.type = data.type;
  if (data.subject !== undefined) updateFields.subject = data.subject;
  if (data.description !== undefined) updateFields.description = data.description || undefined;
  if (data.scheduledAt !== undefined) updateFields.scheduledAt = data.scheduledAt;
  if (data.status !== undefined) {
    updateFields.status = data.status;
    if (data.status === "completed") updateFields.completedAt = new Date();
  }
  if (data.outcome !== undefined) updateFields.outcome = data.outcome || undefined;
  if (data.assignedTo !== undefined) {
    updateFields.assignedTo = data.assignedTo ? new mongoose.Types.ObjectId(data.assignedTo) : null;
  }

  if (Object.keys(updateFields).length === 0) {
    return getFollowUp(ctx, followUpId);
  }

  updateFields.updatedBy = resolveUserId(ctx);

  const updated = await FollowUpModel.findOneAndUpdate(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(followUpId) }),
    { $set: updateFields },
    { returnDocument: "after" }
  )
    .populate("assignedTo", "name")
    .populate("createdBy", "name")
    .lean()
    .exec();

  if (!updated) throw ApiError.NotFound("Follow-up not found.");

  logger.info("Follow-up updated", {
    instituteId: ctx.institute._id.toString(),
    followUpId,
    userId: ctx.user._id.toString(),
  });

  return toPublicFollowUp(updated);
}

export async function deleteFollowUp(
  ctx: AuthenticatedContext,
  followUpId: string
): Promise<void> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(followUpId)) {
    throw ApiError.NotFound("Follow-up not found.");
  }

  const deleted = await FollowUpModel.findOneAndDelete(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(followUpId) })
  ).exec();

  if (!deleted) throw ApiError.NotFound("Follow-up not found.");

  logger.info("Follow-up deleted", {
    instituteId: ctx.institute._id.toString(),
    followUpId,
    userId: ctx.user._id.toString(),
  });
}

export async function getUpcomingFollowUps(
  ctx: AuthenticatedContext,
  limit: number = 10
): Promise<PublicFollowUp[]> {
  await ensureMongoConnected();

  const docs = await FollowUpModel.find(
    withInstituteScope(ctx, {
      status: "pending",
      scheduledAt: { $gte: new Date() },
    })
  )
    .populate("assignedTo", "name")
    .sort({ scheduledAt: 1 })
    .limit(limit)
    .lean()
    .exec();

  return docs.map(toPublicFollowUp);
}

export async function getOverdueFollowUps(
  ctx: AuthenticatedContext,
  limit: number = 10
): Promise<PublicFollowUp[]> {
  await ensureMongoConnected();

  const docs = await FollowUpModel.find(
    withInstituteScope(ctx, {
      status: "pending",
      scheduledAt: { $lt: new Date() },
    })
  )
    .populate("assignedTo", "name")
    .sort({ scheduledAt: 1 })
    .limit(limit)
    .lean()
    .exec();

  return docs.map(toPublicFollowUp);
}
