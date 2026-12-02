import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { StudentModel, BatchModel, IStudent } from "./models";
import { withInstituteScope, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { logger } from "./logger";
import { ensureMongoConnected } from "./db";

export async function markDropout(
  ctx: AuthenticatedContext,
  studentId: string,
  reason: string,
  notes?: string
): Promise<{ success: boolean; message: string }> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw ApiError.BadRequest("Invalid student ID.");
  }

  const student = await StudentModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(studentId) })
  ).lean().exec();

  if (!student) throw ApiError.NotFound("Student not found.");

  if (student.status === "dropped") {
    throw ApiError.BadRequest("Student is already marked as dropped.", { code: "E_ALREADY_DROPPED" });
  }

  const instituteId = ctx.institute._id;

  // Remove student from all batches and record batch history
  const enrolledBatches = await BatchModel.find(
    withInstituteScope(ctx, { studentIds: new mongoose.Types.ObjectId(studentId) })
  ).lean().exec();

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    for (const batch of enrolledBatches) {
      await BatchModel.updateOne(
        { _id: batch._id, instituteId },
        { $pull: { studentIds: new mongoose.Types.ObjectId(studentId) } },
        { session }
      );
    }

    const batchHistoryEntries = enrolledBatches.map((batch) => ({
      batchId: batch._id,
      leftAt: new Date(),
      reason: `Dropped: ${reason}`,
    }));

    await StudentModel.updateOne(
      { _id: new mongoose.Types.ObjectId(studentId), instituteId },
      {
        $set: {
          status: "dropped",
          dropoutReason: reason,
          dropoutDate: new Date(),
          dropoutNotes: notes || undefined,
          updatedBy: resolveUserId(ctx),
        },
        $push: {
          batchHistory: { $each: batchHistoryEntries },
        },
      },
      { session }
    );

    await session.commitTransaction();

    logger.info("Student marked as dropout", {
      instituteId: instituteId.toString(),
      studentId,
      reason,
      userId: ctx.user._id.toString(),
    });

    return {
      success: true,
      message: `Student "${student.firstName} ${student.lastName}" has been marked as dropped.`,
    };
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
}

export async function rejoinStudent(
  ctx: AuthenticatedContext,
  studentId: string,
  batchId?: string,
  notes?: string
): Promise<{ success: boolean; message: string }> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw ApiError.BadRequest("Invalid student ID.");
  }

  const student = await StudentModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(studentId) })
  ).lean().exec();

  if (!student) throw ApiError.NotFound("Student not found.");

  if (student.status !== "dropped") {
    throw ApiError.BadRequest("Student is not in dropped status.", { code: "E_NOT_DROPPED" });
  }

  const instituteId = ctx.institute._id;
  const updateFields: Record<string, unknown> = {
    status: "active",
    dropoutReason: null,
    dropoutDate: null,
    dropoutNotes: null,
    updatedBy: resolveUserId(ctx),
  };

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    if (batchId && mongoose.Types.ObjectId.isValid(batchId)) {
      const batch = await BatchModel.findOne(
        withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(batchId) })
      ).session(session).lean().exec();

      if (!batch) throw ApiError.NotFound("Batch not found.");

      // Atomic capacity check inside transaction
      const currentCount = batch.studentIds.length;
      if (batch.maxCapacity && currentCount >= batch.maxCapacity) {
        throw ApiError.BadRequest(`Batch "${batch.name}" is at full capacity.`, { code: "E_BATCH_FULL" });
      }

      await BatchModel.updateOne(
        { _id: batch._id, instituteId },
        { $addToSet: { studentIds: new mongoose.Types.ObjectId(studentId) } },
        { session }
      );

      await StudentModel.updateOne(
        { _id: new mongoose.Types.ObjectId(studentId), instituteId },
        {
          $set: updateFields,
          $push: {
            batchHistory: {
              batchId: batch._id,
              joinedAt: new Date(),
              reason: notes || "Rejoined",
            },
          },
        },
        { session }
      );
    } else {
      await StudentModel.updateOne(
        { _id: new mongoose.Types.ObjectId(studentId), instituteId },
        { $set: updateFields },
        { session }
      );
    }

    await session.commitTransaction();
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }

  logger.info("Student rejoined", {
    instituteId: instituteId.toString(),
    studentId,
    batchId: batchId || "none",
    userId: ctx.user._id.toString(),
  });

  return {
    success: true,
    message: `Student "${student.firstName} ${student.lastName}" has been reactivated.`,
  };
}

export async function getDropoutList(
  ctx: AuthenticatedContext,
  page: number = 1,
  limit: number = 20
) {
  await ensureMongoConnected();

  const scopedFilter = withInstituteScope(ctx, { status: "dropped" });
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    StudentModel.find(scopedFilter)
      .sort({ dropoutDate: -1 })
      .skip(skip)
      .limit(limit)
      .lean()
      .exec(),
    StudentModel.countDocuments(scopedFilter),
  ]);

  const data = docs.map((doc: any) => ({
    id: doc._id.toString(),
    firstName: doc.firstName,
    lastName: doc.lastName,
    admissionNumber: doc.admissionNumber,
    phone: doc.phone,
    dropoutReason: doc.dropoutReason ?? null,
    dropoutDate: doc.dropoutDate ? new Date(doc.dropoutDate).toISOString() : null,
    dropoutNotes: doc.dropoutNotes ?? null,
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
