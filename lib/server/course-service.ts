import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { CourseModel } from "./models";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { ensureMongoConnected } from "./db";
import { CourseCreateInput, CourseUpdateInput, CourseListQuery } from "./validation";

export interface PublicCourse {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  subjects: string[];
  durationMonths: number | null;
  feeAmount: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

function toPublicCourse(doc: any): PublicCourse {
  return {
    id: String(doc._id),
    name: doc.name as string,
    code: (doc.code as string | undefined) ?? null,
    description: (doc.description as string | undefined) ?? null,
    subjects: (doc.subjects as string[] | undefined) ?? [],
    durationMonths: (doc.durationMonths as number | undefined) ?? null,
    feeAmount: (doc.feeAmount as number) ?? 0,
    status: (doc.status as string) ?? "active",
    createdAt: new Date(doc.createdAt as string).toISOString(),
    updatedAt: new Date(doc.updatedAt as string).toISOString(),
  };
}

export async function listCourses(
  ctx: AuthenticatedContext,
  query: CourseListQuery
): Promise<PublicCourse[]> {
  await ensureMongoConnected();

  const filter: Record<string, unknown> = {};

  if (query.status) {
    filter.status = query.status;
  }

  if (query.search) {
    filter.$or = [
      { name: { $regex: query.search, $options: "i" } },
      { code: { $regex: query.search, $options: "i" } },
    ];
  }

  const docs = await CourseModel.find(withInstituteScope(ctx, filter))
    .sort({ name: 1 })
    .lean()
    .exec();

  return docs.map(toPublicCourse);
}

export async function getCourse(
  ctx: AuthenticatedContext,
  id: string
): Promise<PublicCourse> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.NotFound("Course not found.");
  }

  const doc = await CourseModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(id) })
  )
    .lean()
    .exec();

  if (!doc) {
    throw ApiError.NotFound("Course not found.");
  }

  return toPublicCourse(doc);
}

export async function createCourse(
  ctx: AuthenticatedContext,
  input: CourseCreateInput
): Promise<PublicCourse> {
  await ensureMongoConnected();

  const instituteId = resolveInstituteId(ctx);
  const userId = resolveUserId(ctx);

  const course = await CourseModel.create({
    instituteId,
    name: input.name,
    code: input.code || undefined,
    description: input.description || undefined,
    subjects: input.subjects ?? [],
    durationMonths: input.durationMonths ?? undefined,
    feeAmount: input.feeAmount ?? 0,
    status: input.status ?? "active",
    createdBy: userId,
    updatedBy: userId,
  });

  return getCourse(ctx, course._id.toString());
}

export async function updateCourse(
  ctx: AuthenticatedContext,
  id: string,
  input: CourseUpdateInput
): Promise<PublicCourse> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.NotFound("Course not found.");
  }

  const updatePayload: Record<string, unknown> = {
    updatedBy: resolveUserId(ctx),
  };

  if (input.name !== undefined) updatePayload.name = input.name;
  if (input.code !== undefined) updatePayload.code = input.code || undefined;
  if (input.description !== undefined) updatePayload.description = input.description || undefined;
  if (input.subjects !== undefined) updatePayload.subjects = input.subjects;
  if (input.durationMonths !== undefined) updatePayload.durationMonths = input.durationMonths;
  if (input.feeAmount !== undefined) updatePayload.feeAmount = input.feeAmount;
  if (input.status !== undefined) updatePayload.status = input.status;

  const updated = await CourseModel.findOneAndUpdate(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(id) }),
    { $set: updatePayload },
    { new: true, runValidators: true }
  )
    .lean()
    .exec();

  if (!updated) {
    throw ApiError.NotFound("Course not found.");
  }

  return toPublicCourse(updated);
}

export async function deleteCourse(
  ctx: AuthenticatedContext,
  id: string
): Promise<void> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.NotFound("Course not found.");
  }

  const res = await CourseModel.findOneAndDelete(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(id) })
  ).exec();

  if (!res) {
    throw ApiError.NotFound("Course not found.");
  }
}
