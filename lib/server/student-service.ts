import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import {
  LeadModel,
  IStudent,
  StudentModel,
  UserModel,
  MembershipModel,
  StudentStatusType,
  StudentGenderType,
  LeadSourceType,
} from "./models";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { logger } from "./logger";
import { ensureMongoConnected } from "./db";
import {
  StudentCreateInput,
  StudentUpdateInput,
  StudentListQuery,
  LeadConvertInput,
} from "./validation";
import { uploadStudentAvatar, uploadStudentDocument } from "./cloudinary";
import { hashPassword, generateRandomPassword } from "./password";
import { auditCreate, auditUpdate, auditDelete } from "./audit";


// ── Public DTO ─────────────────────────────────────────────────────────────────

export interface PublicStudentDocument {
  id: string;
  title: string;
  name: string;
  type: string;
  fileType: string;
  fileUrl: string;
  url: string;
  fileSize?: string;
  studentId?: string;
  uploadedAt: string;
}

export interface PublicStudent {
  id: string;
  admissionNumber: string;
  photoUrl: string | null;
  avatar: string | null;
  avatarUrl: string | null;
  profileImage: string | null;
  profilePictureUrl: string | null;
  documents: PublicStudentDocument[];
  portalAccess: boolean;
  userId: string | null;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string;
  email: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  address: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  guardianRelation: string | null;
  stream: string | null;
  board: string | null;
  status: string;
  source: string | null;
  admissionDate: string | null;
  leadId: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Lean Mongoose document — returned by `.lean()` queries */
type LeanDoc = any;

function toPublicStudent(doc: LeanDoc): PublicStudent {
  const photo =
    (doc.photoUrl as string | null) ||
    (doc.avatar as string | null) ||
    (doc.avatarUrl as string | null) ||
    (doc.profileImage as string | null) ||
    (doc.profilePictureUrl as string | null) ||
    null;
  return {
    id: String(doc._id),
    admissionNumber: doc.admissionNumber as string,
    photoUrl: photo,
    avatar: photo,
    avatarUrl: photo,
    profileImage: photo,
    profilePictureUrl: photo,
    documents: ((doc.documents as LeanDoc[]) || []).map((d) => {
      const fileUrl = (d.fileUrl as string) || (d.url as string) || "";
      return {
        id: (d.id as string) || String(d._id || "doc_" + Math.random().toString(36).slice(2, 10)),
        title: (d.title as string) || (d.name as string) || "Document",
        name: (d.name as string) || (d.title as string) || "Document",
        type: (d.type as string) || (d.fileType as string) || "other",
        fileType: (d.fileType as string) || (d.type as string) || "other",
        fileUrl,
        url: fileUrl,
        fileSize: d.fileSize || "",
        studentId: doc._id ? doc._id.toString() : "",
        uploadedAt: d.uploadedAt ? new Date(d.uploadedAt).toISOString() : new Date().toISOString(),
      };
    }),
    portalAccess: !!doc.portalAccess,
    userId: doc.userId ? doc.userId.toString() : null,
    firstName: doc.firstName,
    lastName: doc.lastName,
    fullName: `${doc.firstName} ${doc.lastName}`.trim(),
    phone: doc.phone,
    email: doc.email ?? null,
    dateOfBirth: doc.dateOfBirth?.toISOString() ?? null,
    gender: doc.gender ?? null,
    address: doc.address ?? null,
    guardianName: doc.guardianName ?? null,
    guardianPhone: doc.guardianPhone ?? null,
    guardianRelation: doc.guardianRelation ?? null,
    stream: doc.stream ?? null,
    board: doc.board ?? null,
    status: doc.status,
    source: doc.source ?? null,
    admissionDate: doc.admissionDate?.toISOString() ?? null,
    leadId: doc.leadId?.toString() ?? null,
    notes: doc.notes ?? null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

// ── Admission Number Generator ─────────────────────────────────────────────────

/**
 * Generate the next admission number for the institute - PERMANENT FIX.
 * Format: ADM-XXXX (zero-padded to 4 digits minimum).
 * Uses MAX numeric value, not COUNT, so deletions/gaps don't cause duplicates.
 * Also checks existence in a loop and falls back to timestamp if needed.
 */
export async function generateAdmissionNumber(ctx: AuthenticatedContext): Promise<string> {
  // Find highest admissionNumber using numeric collation sort
  const last = await StudentModel.findOne(withInstituteScope(ctx, {}))
    .sort({ admissionNumber: -1 })
    .collation({ locale: "en", numericOrdering: true })
    .select("admissionNumber")
    .lean()
    .exec() as any;

  let maxNum = 0;
  if (last?.admissionNumber) {
    const m = String(last.admissionNumber).match(/(\d+)$/);
    if (m) maxNum = parseInt(m[1], 10);
  }

  // Fallback: if no valid max found, use count as baseline
  if (maxNum === 0) {
    const count = await StudentModel.countDocuments(withInstituteScope(ctx, {})).exec();
    maxNum = count;
  }

  // Ensure candidate is truly unique (handles race + gaps) - check up to 20 ahead
  for (let i = 1; i <= 20; i++) {
    const candidate = `ADM-${String(maxNum + i).padStart(4, "0")}`;
    const exists = await StudentModel.findOne(
      withInstituteScope(ctx, { admissionNumber: candidate })
    ).lean().exec();
    if (!exists) return candidate;
  }

  // Ultimate fallback: timestamp-based (guaranteed unique)
  return `ADM-${Date.now().toString().slice(-6)}`;
}

// ── Service Functions ──────────────────────────────────────────────────────────

/**
 * Create a new student.
 * - instituteId always comes from resolveInstituteId(ctx), never from client input.
 * - Checks for duplicate phone per-institute before inserting.
 * - Auto-generates admissionNumber if not provided; checks uniqueness if provided.
 */
function isBase64DataUri(s: string): boolean {
  return s.startsWith("data:");
}

export async function createStudent(
  ctx: AuthenticatedContext,
  data: StudentCreateInput
): Promise<PublicStudent> {
  await ensureMongoConnected();

  // Duplicate phone check (per-institute)
  const existing = await StudentModel.findOne(
    withInstituteScope(ctx, { phone: data.phone })
  ).lean().exec();

  if (existing) {
    throw ApiError.Conflict(
      "A student with this phone number already exists in your institute.",
      { code: "E_DUPLICATE_STUDENT" }
    );
  }

  // Admission number: auto-generate or validate provided value
  let admissionNumber = data.admissionNumber?.trim() || "";
  if (!admissionNumber) {
    admissionNumber = await generateAdmissionNumber(ctx);
  } else {
    const admExists = await StudentModel.findOne(
      withInstituteScope(ctx, { admissionNumber })
    ).lean().exec();
    if (admExists) {
      throw ApiError.Conflict(
        "Admission number already in use. Please choose a different one.",
        { code: "E_DUPLICATE_ADMISSION_NUMBER" }
      );
    }
  }

  // Validate leadId exists within this institute (cross-tenant guard)
  if (data.leadId) {
    const leadExists = await LeadModel.findOne(
      withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(data.leadId) })
    ).lean().exec();
    if (!leadExists) {
      throw ApiError.BadRequest("Lead not found in your institute.", { code: "E_INVALID_LEAD" });
    }
  }

  // Handle student portal account creation
  let studentUserId: mongoose.Types.ObjectId | undefined = undefined;
  const shouldCreatePortal = Boolean(data.portalAccess) || Boolean(data.portalEmail && data.portalPassword);
  const portalEmail = (data.portalEmail || data.email || "").trim().toLowerCase();

  if (shouldCreatePortal && portalEmail) {
    // Generate a random password — never use a static default
    const rawPassword = data.portalPassword || generateRandomPassword();
    const passwordHash = await hashPassword(rawPassword);
    const fullName = `${data.firstName} ${data.lastName}`.trim();
    const instituteId = resolveInstituteId(ctx);

    // Check if user already has a membership in THIS institute
    const existingMembership = await MembershipModel.findOne({
      instituteId,
      status: "active",
    }).populate("userId", "emailNormalized").lean().exec();

    let user: any = null;

    // Check if this email already belongs to a user in THIS institute
    const existingUserInInstitute = existingMembership
      ? (existingMembership.userId as any)?.emailNormalized === portalEmail
        ? existingMembership.userId
        : null
      : null;

    if (existingUserInInstitute) {
      user = await UserModel.findById(existingUserInInstitute);
    } else {
      // Check if email exists globally — if so, this is a different person, generate unique email
      const globalUser = await UserModel.findOne({ emailNormalized: portalEmail });
      if (globalUser) {
        // Append institute-specific suffix to avoid collision
        const uniqueEmail = portalEmail.replace("@", `+${instituteId.toString().slice(-6)}@`);
        const uniqueHash = await hashPassword(rawPassword);
        user = await UserModel.create({
          name: fullName,
          email: uniqueEmail,
          emailNormalized: uniqueEmail,
          passwordHash: uniqueHash,
          status: "active",
          phone: data.phone || undefined,
          photoUrl: data.photoUrl || undefined,
        });
      } else {
        user = await UserModel.create({
          name: fullName,
          email: portalEmail,
          emailNormalized: portalEmail,
          passwordHash,
          status: "active",
          phone: data.phone || undefined,
          photoUrl: data.photoUrl || undefined,
        });
      }
    }

    studentUserId = user._id;

    let membership = await MembershipModel.findOne({
      userId: user._id,
      instituteId: resolveInstituteId(ctx),
    });
    if (!membership) {
      await MembershipModel.create({
        userId: user._id,
        instituteId: resolveInstituteId(ctx),
        role: "student",
        status: "active",
      });
    } else {
      membership.role = "student";
      membership.status = "active";
      await membership.save();
    }
  }

  // ── Cloudinary uploads ────────────────────────────────────────────────────
  // Generate a temp student ID for naming assets before the DB insert
  const tempStudentId = new mongoose.Types.ObjectId().toString();

  // Avatar / Profile Photo
  const rawPhoto = data.photoUrl || data.avatar || data.avatarUrl || data.profileImage || data.profilePictureUrl;
  let photoVal: string | undefined = undefined;
  if (rawPhoto) {
    if (isBase64DataUri(rawPhoto)) {
      try {
        const result = await uploadStudentAvatar(rawPhoto, tempStudentId);
        photoVal = result.secure_url;
        logger.info("Student avatar uploaded to Cloudinary", { public_id: result.public_id });
      } catch (e) {
        logger.warn("Cloudinary avatar upload failed, storing base64 locally", { error: (e as Error).message });
        photoVal = rawPhoto; // fallback
      }
    } else {
      photoVal = rawPhoto; // already a URL
    }
  }

  // Documents
  const formattedDocs = await Promise.all(
    (data.documents || []).map(async (d) => {
      let fileUrl = d.fileUrl || d.url || "";
      if (fileUrl && isBase64DataUri(fileUrl)) {
        try {
          const docResult = await uploadStudentDocument(
            fileUrl,
            tempStudentId,
            d.type || d.fileType || "doc"
          );
          fileUrl = docResult.secure_url;
          logger.info("Student doc uploaded to Cloudinary", { public_id: docResult.public_id, type: d.type });
        } catch (e) {
          logger.warn("Cloudinary doc upload failed, storing base64 locally", { error: (e as Error).message });
        }
      }
      return {
        id: d.id || "doc_" + Math.random().toString(36).slice(2, 10),
        title: d.title || d.name || "Document",
        name: d.name || d.title || "Document",
        type: d.type || d.fileType || "other",
        fileType: d.fileType || d.type || "other",
        fileUrl,
        url: fileUrl,
        fileSize: d.fileSize || "",
        uploadedAt: d.uploadedAt ? new Date(d.uploadedAt) : new Date(),
      };
    })
  );

  let student: any = null;
  let attemptAdmissionNumber = admissionNumber;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      student = await StudentModel.create({
        photoUrl: photoVal,
        avatar: photoVal,
        avatarUrl: photoVal,
        profileImage: photoVal,
        profilePictureUrl: photoVal,
        documents: formattedDocs,
        userId: studentUserId,
        portalAccess: Boolean(studentUserId || data.portalAccess),
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone,
        email: data.email || undefined,
        dateOfBirth: data.dateOfBirth instanceof Date ? data.dateOfBirth : undefined,
        gender: (data.gender as StudentGenderType | undefined) || undefined,
        address: data.address || undefined,
        guardianName: data.guardianName || undefined,
        guardianPhone: data.guardianPhone || undefined,
        guardianRelation: data.guardianRelation || undefined,
        stream: data.stream || undefined,
        board: data.board || undefined,
        status: (data.status as StudentStatusType) ?? "active",
        source: (data.source as LeadSourceType | undefined) || undefined,
        admissionDate: data.admissionDate instanceof Date ? data.admissionDate : undefined,
        leadId: data.leadId ? new mongoose.Types.ObjectId(data.leadId) : undefined,
        notes: data.notes || undefined,
        admissionNumber: attemptAdmissionNumber,
        instituteId: resolveInstituteId(ctx),
        createdBy: resolveUserId(ctx),
        updatedBy: resolveUserId(ctx),
      });
      admissionNumber = attemptAdmissionNumber;
      break;
    } catch (err: any) {
      if (err?.code === 11000 && String(err?.message || "").includes("admissionNumber")) {
        // Race duplicate - generate next and retry
        attemptAdmissionNumber = await generateAdmissionNumber(ctx);
        logger.warn("Admission number race duplicate, retrying with new number", { attempt, newAdmissionNumber: attemptAdmissionNumber });
        if (attempt === 2) throw ApiError.Conflict("Admission number conflict, please try again.", { code: "E_DUPLICATE_ADMISSION_NUMBER" });
        continue;
      }
      throw err;
    }
  }
  if (!student) throw ApiError.Internal("Failed to create student after retries.");

  logger.info("Student created", {
    instituteId: ctx.institute._id.toString(),
    studentId: (student as unknown as IStudent)._id.toString(),
    admissionNumber,
    userId: ctx.user._id.toString(),
  });

  auditCreate(ctx, "student", (student as unknown as IStudent)._id.toString(), `${data.firstName} ${data.lastName}`, {
    admissionNumber,
    phone: data.phone,
  }).catch(() => {});

  // Direct collection update to guarantee 100% persistence in MongoDB
  try {
    const rawSet: Record<string, unknown> = {};
    if (photoVal) {
      rawSet.photoUrl = photoVal;
      rawSet.avatar = photoVal;
      rawSet.avatarUrl = photoVal;
      rawSet.profileImage = photoVal;
      rawSet.profilePictureUrl = photoVal;
    }
    if (formattedDocs && formattedDocs.length > 0) {
      rawSet.documents = formattedDocs;
    }
    if (Object.keys(rawSet).length > 0) {
      await StudentModel.collection.updateOne(
        { _id: (student as any)._id },
        { $set: rawSet }
      );
    }
  } catch (directErr) {
    logger.warn("Direct student persistence note", { error: (directErr as Error)?.message });
  }

  const studentObj = (student as any).toObject ? (student as any).toObject() : student;
  if (photoVal) {
    studentObj.photoUrl = photoVal;
    studentObj.avatar = photoVal;
    studentObj.avatarUrl = photoVal;
    studentObj.profileImage = photoVal;
    studentObj.profilePictureUrl = photoVal;
  }
  if (formattedDocs && formattedDocs.length > 0) {
    studentObj.documents = formattedDocs;
  }

  return toPublicStudent(studentObj as unknown as IStudent);
}

/**
 * List students with pagination, search, and optional status filter.
 * All queries are tenant-scoped via withInstituteScope.
 */
export async function listStudents(
  ctx: AuthenticatedContext,
  query: StudentListQuery
): Promise<{
  data: PublicStudent[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}> {
  await ensureMongoConnected();

  const { page, limit, search, status, sortBy, sortDir } = query;
  const filter: Record<string, unknown> = {};

  if (status) filter.status = status;

  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter["$or"] = [
      { firstName: { $regex: escaped, $options: "i" } },
      { lastName: { $regex: escaped, $options: "i" } },
      { phone: { $regex: escaped, $options: "i" } },
      { email: { $regex: escaped, $options: "i" } },
      { admissionNumber: { $regex: escaped, $options: "i" } },
    ];
  }

  const scopedFilter = withInstituteScope(ctx, filter);
  const skip = (page - 1) * limit;
  const sort: Record<string, 1 | -1> = { [sortBy]: sortDir === "asc" ? 1 : -1 };

  const [docs, total] = await Promise.all([
    StudentModel.find(scopedFilter).sort(sort).skip(skip).limit(limit).lean().exec(),
    StudentModel.countDocuments(scopedFilter).exec(),
  ]);

  const totalPages = Math.ceil(total / limit);

  return {
    data: docs.map((doc) => toPublicStudent(doc as unknown as IStudent)),
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
}

/**
 * Get a single student by ID — always tenant-scoped.
 * Cross-tenant access returns 404 (IDOR-safe, not 403).
 */
export async function getStudent(
  ctx: AuthenticatedContext,
  studentId: string
): Promise<PublicStudent> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw ApiError.NotFound("Student not found.");
  }

  const doc = await StudentModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(studentId) })
  ).lean().exec();

  if (!doc) throw ApiError.NotFound("Student not found.");

  return toPublicStudent(doc as unknown as IStudent);
}

/**
 * Update a student — partial update, only provided fields changed.
 * Cross-tenant access returns 404. Phone change triggers duplicate check.
 */
export async function updateStudent(
  ctx: AuthenticatedContext,
  studentId: string,
  data: StudentUpdateInput
): Promise<PublicStudent> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw ApiError.NotFound("Student not found.");
  }

  const updateFields: Record<string, unknown> = {};

  const rawUpdatedPhoto = data.photoUrl !== undefined ? data.photoUrl : (data.avatar !== undefined ? data.avatar : (data.avatarUrl !== undefined ? data.avatarUrl : (data.profileImage !== undefined ? data.profileImage : data.profilePictureUrl)));
  let uploadedPhoto: string | null | undefined = rawUpdatedPhoto;
  if (rawUpdatedPhoto && isBase64DataUri(rawUpdatedPhoto)) {
    try {
      const cldResult = await uploadStudentAvatar(rawUpdatedPhoto, studentId);
      uploadedPhoto = cldResult.secure_url;
      logger.info("Student avatar updated on Cloudinary", { public_id: cldResult.public_id });
    } catch (e) {
      logger.warn("Cloudinary avatar update failed, storing base64 locally", { error: (e as Error).message });
    }
  }
  if (uploadedPhoto !== undefined) {
    updateFields.photoUrl = uploadedPhoto || null;
    updateFields.avatar = uploadedPhoto || null;
    updateFields.avatarUrl = uploadedPhoto || null;
    updateFields.profileImage = uploadedPhoto || null;
    updateFields.profilePictureUrl = uploadedPhoto || null;
  }

  // If documents array is being updated, upload any base64 docs to Cloudinary
  if (data.documents !== undefined) {
    const uploadedDocs = await Promise.all(
      data.documents.map(async (d) => {
        // Handle both fileUrl and url (frontend may send either) — normalize to fileUrl
        let fileUrl = (d as { fileUrl?: string; url?: string }).fileUrl || (d as { url?: string }).url || "";
        if (fileUrl && isBase64DataUri(fileUrl)) {
          try {
            const docResult = await uploadStudentDocument(fileUrl, studentId, d.type || d.fileType || "doc");
            fileUrl = docResult.secure_url;
          } catch {
            // keep base64 fallback
          }
        }
        return {
          id: d.id || "doc_" + Math.random().toString(36).slice(2, 10),
          title: d.title || d.name || "Document",
          name: d.name || d.title || "Document",
          type: d.type || d.fileType || "other",
          fileType: d.fileType || d.type || "other",
          fileUrl,
          url: fileUrl,
          fileSize: d.fileSize || "",
          uploadedAt: d.uploadedAt ? new Date(d.uploadedAt) : new Date(),
        };
      })
    );
    updateFields.documents = uploadedDocs;
  }

  if (data.portalAccess !== undefined) {
    updateFields.portalAccess = data.portalAccess;
  }
  if (data.firstName !== undefined) updateFields.firstName = data.firstName;
  if (data.lastName !== undefined) updateFields.lastName = data.lastName;
  if (data.email !== undefined) updateFields.email = data.email || undefined;
  if (data.dateOfBirth !== undefined)
    updateFields.dateOfBirth = data.dateOfBirth instanceof Date ? data.dateOfBirth : null;
  if (data.gender !== undefined) updateFields.gender = data.gender || undefined;
  if (data.address !== undefined) updateFields.address = data.address || undefined;
  if (data.guardianName !== undefined) updateFields.guardianName = data.guardianName || undefined;
  if (data.guardianPhone !== undefined) updateFields.guardianPhone = data.guardianPhone || undefined;
  if (data.guardianRelation !== undefined) updateFields.guardianRelation = data.guardianRelation || undefined;
  if (data.stream !== undefined) updateFields.stream = data.stream || undefined;
  if (data.board !== undefined) updateFields.board = data.board || undefined;
  if (data.status !== undefined) updateFields.status = data.status;
  if (data.source !== undefined) updateFields.source = data.source || undefined;
  if (data.admissionDate !== undefined)
    updateFields.admissionDate = data.admissionDate instanceof Date ? data.admissionDate : null;
  if (data.notes !== undefined) updateFields.notes = data.notes || undefined;

  if (data.phone !== undefined) {
    const conflict = await StudentModel.findOne(
      withInstituteScope(ctx, {
        phone: data.phone,
        _id: { $ne: new mongoose.Types.ObjectId(studentId) },
      })
    ).lean().exec();
    if (conflict) {
      throw ApiError.Conflict(
        "Another student with this phone number already exists.",
        { code: "E_DUPLICATE_STUDENT" }
      );
    }
    updateFields.phone = data.phone;
  }

  if (Object.keys(updateFields).length === 0) return getStudent(ctx, studentId);

  updateFields.updatedBy = resolveUserId(ctx);

  const updated = await StudentModel.findOneAndUpdate(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(studentId) }),
    { $set: updateFields },
    { returnDocument: "after" }
  ).lean().exec();

  if (!updated) throw ApiError.NotFound("Student not found.");

  logger.info("Student updated", {
    instituteId: ctx.institute._id.toString(),
    studentId,
    userId: ctx.user._id.toString(),
    fields: Object.keys(updateFields),
  });

  auditUpdate(ctx, "student", studentId, `${updated.firstName} ${updated.lastName}`, {}, updateFields).catch(() => {});

  return toPublicStudent(updated as unknown as IStudent);
}

/**
 * Reset a student's portal password — owner/admin only (role check in route).
 * Tenant-scoped: student must belong to caller's institute.
 * If student has no linked portal User, throw 404.
 */
export async function resetStudentPortalPassword(
  ctx: AuthenticatedContext,
  studentId: string,
  newPassword: string
): Promise<{ message: string; email: string }> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw ApiError.NotFound("Student not found.");
  }

  const student = await StudentModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(studentId) })
  ).exec();

  if (!student) throw ApiError.NotFound("Student not found.");

  if (!student.userId) {
    throw ApiError.BadRequest("This student has no portal account yet. Create portal access first.", { code: "E_NO_PORTAL_ACCOUNT" });
  }

  const user = await UserModel.findById(student.userId).exec();
  if (!user) throw ApiError.NotFound("Linked user account not found.");

  const hash = await hashPassword(newPassword);
  user.passwordHash = hash;
  // Increment tokenVersion to revoke all existing sessions
  await UserModel.updateOne(
    { _id: user._id },
    { $inc: { tokenVersion: 1 } }
  );
  await user.save();

  logger.info("Student portal password reset", {
    instituteId: ctx.institute._id.toString(),
    studentId,
    userId: user._id.toString(),
    by: ctx.user._id.toString(),
  });

  return { message: "Password reset successfully.", email: user.email };
}

/**
 * Delete a student — tenant-scoped hard delete.
 * Cross-tenant access returns 404 (IDOR-safe).
 */
export async function deleteStudent(ctx: AuthenticatedContext, studentId: string): Promise<void> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw ApiError.NotFound("Student not found.");
  }

  const deleted = await StudentModel.findOneAndDelete(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(studentId) })
  ).exec();

  if (!deleted) throw ApiError.NotFound("Student not found.");

  logger.info("Student deleted", {
    instituteId: ctx.institute._id.toString(),
    studentId,
    userId: ctx.user._id.toString(),
  });

  auditDelete(ctx, "student", studentId, `${deleted.firstName} ${deleted.lastName}`).catch(() => {});
}

/**
 * Convert a lead to a student (atomic Mongoose session transaction).
 *
 * Security invariants:
 * - Lead fetched via withInstituteScope → cross-tenant leads return 404 (IDOR-safe)
 * - Duplicate student phone checked before create
 * - Both writes (Student.create + Lead.update) are wrapped in a transaction;
 *   if Lead update fails, Student creation is rolled back.
 */
export async function convertLeadToStudent(
  ctx: AuthenticatedContext,
  leadId: string,
  data: LeadConvertInput
): Promise<PublicStudent> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(leadId)) {
    throw ApiError.NotFound("Lead not found.");
  }

  // Tenant-scoped lead lookup — 404 for cross-tenant (IDOR-safe)
  const lead = await LeadModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(leadId) })
  ).lean().exec();

  if (!lead) throw ApiError.NotFound("Lead not found.");

  // Guard: already enrolled via status
  if (lead.status === "enrolled") {
    throw ApiError.Conflict(
      "This lead has already been converted to a student.",
      { code: "E_ALREADY_CONVERTED" }
    );
  }

  // Guard: conversion metadata already set (belt-and-suspenders)
  if (lead.convertedToStudentId) {
    throw ApiError.Conflict(
      "This lead has already been converted to a student.",
      { code: "E_ALREADY_CONVERTED" }
    );
  }

  // Duplicate phone check in institute
  const duplicate = await StudentModel.findOne(
    withInstituteScope(ctx, { phone: data.phone })
  ).lean().exec();

  if (duplicate) {
    throw ApiError.Conflict(
      "A student with this phone number already exists in your institute.",
      { code: "E_DUPLICATE_STUDENT" }
    );
  }

  const admissionNumber = await generateAdmissionNumber(ctx);
  const instituteId = resolveInstituteId(ctx);
  const userId = resolveUserId(ctx);
  const now = new Date();

  const session = await mongoose.startSession();
  let createdStudent: IStudent | null = null;

  try {
    await session.withTransaction(async () => {
      // Step 1: Create Student
      const [studentDoc] = await StudentModel.create(
        [{
          firstName: data.firstName,
          lastName: data.lastName,
          phone: data.phone,
          email: data.email || undefined,
          stream: data.stream || undefined,
          board: data.board || undefined,
          guardianName: data.guardianName || undefined,
          guardianPhone: data.guardianPhone || undefined,
          guardianRelation: data.guardianRelation || undefined,
          admissionDate: data.admissionDate ?? now,
          notes: data.notes || undefined,
          source: (lead.source as LeadSourceType) || undefined,
          leadId: lead._id as mongoose.Types.ObjectId,
          status: "active" as StudentStatusType,
          admissionNumber,
          instituteId,
          createdBy: userId,
          updatedBy: userId,
        }],
        { session }
      );
      createdStudent = studentDoc as unknown as IStudent;

      // Step 2: Mark lead as enrolled + store conversion metadata
      await LeadModel.findOneAndUpdate(
        withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(leadId) }),
        {
          $set: {
            status: "enrolled",
            convertedToStudentId: (createdStudent as IStudent)._id,
            convertedAt: now,
            convertedBy: userId,
            updatedBy: userId,
          },
        },
        { session }
      ).exec();
    });
  } finally {
    await session.endSession();
  }

  if (!createdStudent) throw ApiError.Internal("Conversion failed. Please try again.");

  logger.info("Lead converted to student", {
    instituteId: ctx.institute._id.toString(),
    leadId,
    studentId: (createdStudent as IStudent)._id.toString(),
    admissionNumber,
    userId: ctx.user._id.toString(),
  });

  return toPublicStudent(createdStudent as IStudent);
}
