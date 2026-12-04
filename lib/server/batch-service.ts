import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { BatchModel, IBatch, BatchStatusType, StudentModel, UserModel } from "./models";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { logger } from "./logger";
import { ensureMongoConnected } from "./db";
import { BatchCreateInput, BatchUpdateInput, BatchListQuery } from "./validation";
import { auditCreate, auditUpdate, auditDelete } from "./audit";
import { getPlanConfig } from "@/lib/plans";

export interface PublicBatch {
  id: string;
  name: string;
  code: string | null;
  course: string;
  stream: string | null;
  subject: string | null;
  timing: string | null;
  daysOfWeek: string[];
  roomNumber: string | null;
  maxCapacity: number;
  startDate: string | null;
  endDate: string | null;
  status: string;
  facultyId: string | null;
  facultyName?: string | null;
  studentCount: number;
  students?: Array<{ id: string; name: string; phone: string; admissionNumber: string; photoUrl?: string | null }>;
  createdAt: string;
  updatedAt: string;
}

function toPublicBatch(doc: any): PublicBatch {
  const students = Array.isArray(doc.studentIds)
    ? doc.studentIds.map((s: any) => {
        if (typeof s === "object" && s !== null && s._id) {
          return {
            id: s._id.toString(),
            name: `${s.firstName || ""} ${s.lastName || ""}`.trim() || s.name || "Student",
            phone: s.phone || "",
            admissionNumber: s.admissionNumber || "",
            photoUrl: s.photoUrl || null,
          };
        }
        return null;
      }).filter(Boolean)
    : [];

  return {
    id: doc._id.toString(),
    name: doc.name,
    code: doc.code ?? null,
    course: doc.course,
    stream: doc.stream ?? null,
    subject: doc.subject ?? null,
    timing: doc.timing ?? null,
    daysOfWeek: doc.daysOfWeek ?? [],
    roomNumber: doc.roomNumber ?? null,
    maxCapacity: doc.maxCapacity ?? 40,
    startDate: doc.startDate ? new Date(doc.startDate).toISOString() : null,
    endDate: doc.endDate ? new Date(doc.endDate).toISOString() : null,
    status: doc.status ?? "active",
    facultyId: doc.facultyId ? (doc.facultyId._id ? doc.facultyId._id.toString() : doc.facultyId.toString()) : null,
    facultyName: doc.facultyId && typeof doc.facultyId === "object" ? doc.facultyId.name : null,
    studentCount: Array.isArray(doc.studentIds) ? doc.studentIds.length : 0,
    students: students.length > 0 ? students : undefined,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export async function listBatches(
  ctx: AuthenticatedContext,
  query: BatchListQuery
): Promise<{ data: PublicBatch[]; total: number }> {
  await ensureMongoConnected();

  const filter: Record<string, unknown> = {};
  if (query.status) {
    filter.status = query.status;
  }
  if (query.search) {
    filter.$or = [
      { name: { $regex: query.search, $options: "i" } },
      { code: { $regex: query.search, $options: "i" } },
      { course: { $regex: query.search, $options: "i" } },
      { subject: { $regex: query.search, $options: "i" } },
    ];
  }

  const scopedFilter = withInstituteScope(ctx, filter);

  const [total, docs] = await Promise.all([
    BatchModel.countDocuments(scopedFilter),
    BatchModel.find(scopedFilter)
      .populate("facultyId", "name email")
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean()
      .exec(),
  ]);

  return {
    data: docs.map(toPublicBatch),
    total,
  };
}

export async function getBatch(
  ctx: AuthenticatedContext,
  batchId: string
): Promise<PublicBatch> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(batchId)) {
    throw ApiError.NotFound("Batch not found.");
  }

  const doc = await BatchModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(batchId) })
  )
    .populate("facultyId", "name email")
    .populate("studentIds", "firstName lastName phone admissionNumber stream status photoUrl")
    .lean()
    .exec();

  if (!doc) {
    throw ApiError.NotFound("Batch not found.");
  }

  return toPublicBatch(doc);
}

export async function createBatch(
  ctx: AuthenticatedContext,
  data: BatchCreateInput
): Promise<PublicBatch> {
  await ensureMongoConnected();

  const instituteId = resolveInstituteId(ctx);
  const userId = resolveUserId(ctx);

  const planConfig = getPlanConfig(ctx.institute.subscriptionPlan, ctx.institute.subscriptionStatus);
  const currentBatchCount = await BatchModel.countDocuments({
    instituteId,
    status: { $ne: "archived" },
  }).exec();

  if (currentBatchCount >= planConfig.maxBatches) {
    throw ApiError.Forbidden(
      `You have reached the maximum batch limit (${planConfig.maxBatches}) on your ${planConfig.name} plan. Upgrade to Growth or Pro to create more batches.`,
      { code: "E_PLAN_LIMIT_REACHED" }
    );
  }

  const batch = (await BatchModel.create({
    name: data.name,
    code: data.code || undefined,
    course: data.course,
    stream: data.stream || undefined,
    subject: data.subject || undefined,
    timing: data.timing || undefined,
    daysOfWeek: data.daysOfWeek || [],
    roomNumber: data.roomNumber || undefined,
    maxCapacity: data.maxCapacity || 40,
    startDate: data.startDate,
    endDate: data.endDate,
    status: (data.status as BatchStatusType) || "active",
    facultyId: data.facultyId ? new mongoose.Types.ObjectId(data.facultyId) : undefined,
    studentIds: [],
    instituteId,
    createdBy: userId,
    updatedBy: userId,
  })) as unknown as IBatch;

  logger.info("Batch created", { instituteId: instituteId.toString(), batchId: batch._id.toString() });

  auditCreate(ctx, "batch", batch._id.toString(), data.name, {
    course: data.course,
    stream: data.stream,
    maxCapacity: data.maxCapacity,
  }).catch(() => {});

  return toPublicBatch(batch.toObject());
}

export async function updateBatch(
  ctx: AuthenticatedContext,
  batchId: string,
  data: BatchUpdateInput
): Promise<PublicBatch> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(batchId)) {
    throw ApiError.NotFound("Batch not found.");
  }

  const updatePayload: Record<string, unknown> = {
    updatedBy: resolveUserId(ctx),
  };

  const fields = [
    "name", "code", "course", "stream", "subject", "timing", "daysOfWeek",
    "roomNumber", "maxCapacity", "startDate", "endDate", "status"
  ] as const;

  fields.forEach(f => {
    if (data[f] !== undefined) updatePayload[f] = data[f];
  });

  if (data.facultyId !== undefined) {
    updatePayload.facultyId = data.facultyId ? new mongoose.Types.ObjectId(data.facultyId) : null;
  }

  const updated = await BatchModel.findOneAndUpdate(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(batchId) }),
    { $set: updatePayload },
    { new: true, runValidators: true }
  )
    .populate("facultyId", "name email")
    .lean()
    .exec();

  if (!updated) {
    throw ApiError.NotFound("Batch not found.");
  }

  auditUpdate(ctx, "batch", batchId, updated.name, {}, updatePayload).catch(() => {});

  return toPublicBatch(updated);
}

export async function deleteBatch(
  ctx: AuthenticatedContext,
  batchId: string
): Promise<void> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(batchId)) {
    throw ApiError.NotFound("Batch not found.");
  }

  const res = await BatchModel.findOneAndDelete(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(batchId) })
  ).exec();

  if (!res) {
    throw ApiError.NotFound("Batch not found.");
  }

  auditDelete(ctx, "batch", batchId, res.name).catch(() => {});
}

export async function enrollStudentsInBatch(
  ctx: AuthenticatedContext,
  batchId: string,
  studentIds: string[]
): Promise<PublicBatch> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(batchId)) {
    throw ApiError.NotFound("Batch not found.");
  }

  const studentObjectIds = studentIds
    .filter(id => mongoose.Types.ObjectId.isValid(id))
    .map(id => new mongoose.Types.ObjectId(id));

  if (studentObjectIds.length === 0) {
    throw ApiError.BadRequest("No valid student IDs provided.");
  }

  // Capacity check — read current batch to verify space
  const batch = await BatchModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(batchId) })
  ).lean().exec();

  if (!batch) {
    throw ApiError.NotFound("Batch not found.");
  }

  // Filter out students already in the batch
  const currentIds = (batch.studentIds || []).map((id: any) => id.toString());
  const newStudentIds = studentObjectIds.filter(id => !currentIds.includes(id.toString()));
  const alreadyEnrolled = studentObjectIds.length - newStudentIds.length;

  if (newStudentIds.length === 0) {
    throw ApiError.BadRequest("All selected students are already enrolled in this batch.");
  }

  if (batch.maxCapacity && batch.maxCapacity > 0) {
    const available = batch.maxCapacity - currentIds.length;
    if (newStudentIds.length > available) {
      throw ApiError.BadRequest(
        `Batch capacity exceeded. Max: ${batch.maxCapacity}, Current: ${currentIds.length}, Requesting: ${newStudentIds.length} new (only ${available} spots available).`,
        { code: "E_CAPACITY_EXCEEDED" }
      );
    }
  }

  // Verify all studentIds belong to this institute
  const validStudents = await StudentModel.find(
    withInstituteScope(ctx, { _id: { $in: studentObjectIds } })
  ).select("_id").lean().exec();

  const validIds = new Set(validStudents.map((s: any) => s._id.toString()));
  const invalidIds = studentObjectIds.filter(id => !validIds.has(id.toString()));
  if (invalidIds.length > 0) {
    throw ApiError.BadRequest(
      `${invalidIds.length} student(s) do not belong to this institute.`,
      { code: "E_INVALID_STUDENTS" }
    );
  }

  const updated = await BatchModel.findOneAndUpdate(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(batchId) }),
    { $addToSet: { studentIds: { $each: newStudentIds } } },
    { new: true }
  )
    .populate("facultyId", "name email")
    .populate("studentIds", "firstName lastName phone admissionNumber")
    .lean()
    .exec();

  if (!updated) {
    throw ApiError.NotFound("Batch not found.");
  }

  return toPublicBatch(updated);
}

export async function removeStudentFromBatch(
  ctx: AuthenticatedContext,
  batchId: string,
  studentId: string
): Promise<PublicBatch> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(batchId) || !mongoose.Types.ObjectId.isValid(studentId)) {
    throw ApiError.NotFound("Resource not found.");
  }

  const updated = await BatchModel.findOneAndUpdate(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(batchId) }),
    { $pull: { studentIds: new mongoose.Types.ObjectId(studentId) } },
    { new: true }
  )
    .populate("facultyId", "name email")
    .populate("studentIds", "firstName lastName phone admissionNumber")
    .lean()
    .exec();

  if (!updated) {
    throw ApiError.NotFound("Batch not found.");
  }

  return toPublicBatch(updated);
}
