import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { BatchModel, StudentModel, BatchTransferHistoryModel } from "./models";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { logger } from "./logger";
import { ensureMongoConnected } from "./db";
import { createNotification } from "./notification-service";

export interface PublicTransferHistory {
  id: string;
  studentId: string;
  studentName: string;
  fromBatchId: string;
  fromBatchName: string;
  toBatchId: string;
  toBatchName: string;
  reason: string | null;
  transferredBy: string | null;
  createdAt: string;
}

export async function transferStudent(
  ctx: AuthenticatedContext,
  studentId: string,
  toBatchId: string,
  reason?: string
): Promise<{ success: boolean; message: string }> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw ApiError.BadRequest("Invalid student ID.");
  }
  if (!mongoose.Types.ObjectId.isValid(toBatchId)) {
    throw ApiError.BadRequest("Invalid target batch ID.");
  }

  const instituteId = resolveInstituteId(ctx);

  // Get student
  const student = await StudentModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(studentId) })
  ).lean().exec();

  if (!student) throw ApiError.NotFound("Student not found.");

  // Get target batch
  const targetBatch = await BatchModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(toBatchId) })
  ).lean().exec();

  if (!targetBatch) throw ApiError.NotFound("Target batch not found.");

  // Find current batch (the one where student is enrolled)
  const currentBatch = await BatchModel.findOne(
    withInstituteScope(ctx, { studentIds: new mongoose.Types.ObjectId(studentId) })
  ).lean().exec();

  if (!currentBatch) {
    throw ApiError.BadRequest("Student is not enrolled in any batch.", { code: "E_NOT_ENROLLED" });
  }

  if (currentBatch._id.toString() === toBatchId) {
    throw ApiError.BadRequest("Student is already in this batch.", { code: "E_SAME_BATCH" });
  }

  // Atomic transfer with capacity check inside transaction
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Re-read target batch INSIDE transaction for fresh snapshot
    const targetBatchFresh = await BatchModel.findOne(
      withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(toBatchId) })
    ).session(session).lean().exec();

    if (!targetBatchFresh) throw ApiError.NotFound("Target batch not found.");

    // Capacity check on fresh data
    if (targetBatchFresh.maxCapacity && targetBatchFresh.studentIds.length >= targetBatchFresh.maxCapacity) {
      throw ApiError.BadRequest(
        `Target batch "${targetBatchFresh.name}" is at full capacity (${targetBatchFresh.maxCapacity}).`,
        { code: "E_BATCH_FULL" }
      );
    }

    // Remove from old batch
    await BatchModel.updateOne(
      { _id: currentBatch._id, instituteId },
      { $pull: { studentIds: new mongoose.Types.ObjectId(studentId) } },
      { session }
    );

    // Add to new batch
    await BatchModel.updateOne(
      { _id: targetBatch._id, instituteId },
      { $addToSet: { studentIds: new mongoose.Types.ObjectId(studentId) } },
      { session }
    );

    // Update student's batchHistory
    await StudentModel.updateOne(
      { _id: new mongoose.Types.ObjectId(studentId), instituteId },
      {
        $push: {
          batchHistory: {
            batchId: currentBatch._id,
            leftAt: new Date(),
            reason: reason || "Transferred",
          },
        },
      },
      { session }
    );

    // Create transfer history record
    await BatchTransferHistoryModel.create(
      [{
        instituteId,
        studentId: new mongoose.Types.ObjectId(studentId),
        fromBatchId: currentBatch._id,
        toBatchId: targetBatch._id,
        reason: reason || undefined,
        transferredBy: resolveUserId(ctx),
      }],
      { session }
    );

    await session.commitTransaction();

    // Fire-and-forget: tell the student about their new batch.
    if (student.userId) {
      void createNotification({
        instituteId,
        recipientUserId: student.userId,
        type: "batch_transferred",
        title: "Batch Changed",
        message: `You have been moved to ${targetBatch.name}`,
        link: "/portal?tab=attendance",
        severity: "info",
      }).catch(() => {});
    }

    logger.info("Student transferred between batches", {
      instituteId: instituteId.toString(),
      studentId,
      fromBatch: currentBatch.name,
      toBatch: targetBatch.name,
      userId: ctx.user._id.toString(),
    });

    return {
      success: true,
      message: `Student transferred from "${currentBatch.name}" to "${targetBatch.name}" successfully.`,
    };
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
}

export async function getTransferHistory(
  ctx: AuthenticatedContext,
  studentId?: string,
  page: number = 1,
  limit: number = 20
) {
  await ensureMongoConnected();

  const filter: Record<string, unknown> = {};
  if (studentId && mongoose.Types.ObjectId.isValid(studentId)) {
    filter.studentId = new mongoose.Types.ObjectId(studentId);
  }

  const scopedFilter = withInstituteScope(ctx, filter);
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    BatchTransferHistoryModel.find(scopedFilter)
      .populate("studentId", "firstName lastName admissionNumber")
      .populate("fromBatchId", "name course")
      .populate("toBatchId", "name course")
      .populate("transferredBy", "name")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()
      .exec(),
    BatchTransferHistoryModel.countDocuments(scopedFilter),
  ]);

  const data: PublicTransferHistory[] = docs.map((doc: any) => ({
    id: doc._id.toString(),
    studentId: doc.studentId?._id?.toString() || doc.studentId.toString(),
    studentName: doc.studentId
      ? `${doc.studentId.firstName || ""} ${doc.studentId.lastName || ""}`.trim()
      : "Student",
    fromBatchId: doc.fromBatchId?._id?.toString() || doc.fromBatchId.toString(),
    fromBatchName: doc.fromBatchId?.name || "Unknown Batch",
    toBatchId: doc.toBatchId?._id?.toString() || doc.toBatchId.toString(),
    toBatchName: doc.toBatchId?.name || "Unknown Batch",
    reason: doc.reason ?? null,
    transferredBy: doc.transferredBy?.name ?? null,
    createdAt: new Date(doc.createdAt).toISOString(),
  }));

  return {
    data,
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
