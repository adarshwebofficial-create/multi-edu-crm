import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { studentCreateSchema, studentListQuerySchema } from "@/lib/server/validation";
import { createStudent, listStudents } from "@/lib/server/student-service";
import { uploadFileToCloudinary } from "@/lib/server/cloudinary";
import { logger } from "@/lib/server/logger";
import { StudentModel } from "@/lib/server/models";
import { withInstituteScope } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import { getPlanConfig } from "@/lib/plans";
import { assertStorageQuota, incrementStorage } from "@/lib/server/storage";

const STUDENT_READ_ROLES = [
  "institute_owner",
  "admin",
  "counselor",
  "teacher",
  "accountant",
  "super_admin",
];

const STUDENT_WRITE_ROLES = [
  "institute_owner",
  "admin",
  "counselor",
  "super_admin",
];

async function safeUploadFile(
  file: File,
  options: {
    folder: string;
    resourceType?: "image" | "video" | "raw" | "auto";
    transformation?: object[];
  }
): Promise<{ url: string; bytes: number }> {
  try {
    const uploadRes = await uploadFileToCloudinary(file, options);
    if (uploadRes?.secure_url) {
      logger.info("Cloudinary upload successful", { url: uploadRes.secure_url });
      return { url: uploadRes.secure_url, bytes: uploadRes.bytes };
    }
  } catch (err) {
    logger.warn("Cloudinary upload failed, falling back to data URL", {
      error: (err as Error)?.message || String(err),
    });
  }

  // Graceful fallback: convert to base64 Data URL so enrollment NEVER fails!
  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);
  return {
    url: `data:${file.type || "application/octet-stream"};base64,${buffer.toString("base64")}`,
    bytes: file.size,
  };
}

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!STUDENT_READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view students.");
    }
    const query = studentListQuerySchema.parse(
      Object.fromEntries(new URL(req.url).searchParams)
    );
    return listStudents(ctx, query);
  });
}

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!STUDENT_WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to create students.");
    }

    const contentType = req.headers.get("content-type") || "";
    let body: Record<string, unknown> = {};

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const fields: Record<string, unknown> = {};
      const documents: any[] = [];

      // Extract all text form entries
      for (const [key, value] of formData.entries()) {
        if (typeof value === "string") {
          if (value === "true") fields[key] = true;
          else if (value === "false") fields[key] = false;
          else fields[key] = value;
        }
      }

      // ⚡ Subscription Plan Quota check
      await ensureMongoConnected();
      const planConfig = getPlanConfig(ctx.institute.subscriptionPlan, ctx.institute.subscriptionStatus);
      const currentCount = await StudentModel.countDocuments(
        withInstituteScope(ctx, { status: { $ne: "dropped_out" } })
      ).exec();

      if (currentCount >= planConfig.maxStudents) {
        throw ApiError.Forbidden(
          `You have reached the maximum student limit (${planConfig.maxStudents}) on your ${planConfig.name} plan. Please upgrade your subscription to add more students.`,
          { code: "E_PLAN_LIMIT_REACHED" }
        );
      }

      // ⚡ Early duplicate check BEFORE any Cloudinary upload (save bandwidth/cost)
      const phoneToCheck = String(fields.phone || "").trim();
      if (phoneToCheck) {
        const dup = await StudentModel.findOne(
          withInstituteScope(ctx, { phone: phoneToCheck })
        ).lean().exec();
        if (dup) {
          throw ApiError.Conflict(
            "A student with this phone number already exists in your institute.",
            { code: "E_DUPLICATE_STUDENT" }
          );
        }
      }

      // 1. Profile Photo / Avatar -> Cloudinary students/avatars (with fallback)
      const profilePhoto = formData.get("profile_photo") || formData.get("avatar") || formData.get("photo");
      if (
        profilePhoto &&
        typeof profilePhoto === "object" &&
        "arrayBuffer" in profilePhoto &&
        (profilePhoto as File).size > 0
      ) {
        const file = profilePhoto as File;
        const uploadResult = await safeUploadFile(file, {
          folder: "students/avatars",
          resourceType: "image",
          transformation: [
            { width: 400, height: 400, crop: "fill", gravity: "face", fetch_format: "webp", quality: "auto" },
          ],
        });
        const photoUrl = uploadResult.url;
        fields.photoUrl = photoUrl;
        fields.avatar = photoUrl;
        fields.avatarUrl = photoUrl;
        fields.profileImage = photoUrl;
        fields.profilePictureUrl = photoUrl;
        // avatars are infrastructure uploads — no storage quota increment
      }

      // 2. Student Aadhaar Card -> Cloudinary students/documents (with fallback)
      const aadhaarCard = formData.get("aadhaar_card");
      if (
        aadhaarCard &&
        typeof aadhaarCard === "object" &&
        "arrayBuffer" in aadhaarCard &&
        (aadhaarCard as File).size > 0
      ) {
        const file = aadhaarCard as File;
        await assertStorageQuota(ctx.institute._id.toString(), file.size, ctx.institute);
        const uploadResult = await safeUploadFile(file, {
          folder: "students/documents",
          resourceType: "auto",
        });
        await incrementStorage(ctx.institute._id.toString(), uploadResult.bytes);
        documents.push({
          id: "doc_aadhaar_" + Date.now(),
          title: "Student Aadhaar Card",
          name: "Student Aadhaar Card",
          type: "aadhaar_student",
          fileType: "aadhaar_student",
          fileUrl: uploadResult.url,
          url: uploadResult.url,
          fileSize: Math.round(file.size / 1024) + " KB",
          uploadedAt: new Date(),
        });
      }

      // 3. Parents' Aadhaar Card -> Cloudinary students/documents (with fallback)
      const parentsAadhaar = formData.get("parents_aadhaar");
      if (
        parentsAadhaar &&
        typeof parentsAadhaar === "object" &&
        "arrayBuffer" in parentsAadhaar &&
        (parentsAadhaar as File).size > 0
      ) {
        const file = parentsAadhaar as File;
        await assertStorageQuota(ctx.institute._id.toString(), file.size, ctx.institute);
        const uploadResult = await safeUploadFile(file, {
          folder: "students/documents",
          resourceType: "auto",
        });
        await incrementStorage(ctx.institute._id.toString(), uploadResult.bytes);
        documents.push({
          id: "doc_parent_aadhaar_" + Date.now(),
          title: "Parent / Guardian Aadhaar",
          name: "Parent / Guardian Aadhaar",
          type: "aadhaar_guardian",
          fileType: "aadhaar_guardian",
          fileUrl: uploadResult.url,
          url: uploadResult.url,
          fileSize: Math.round(file.size / 1024) + " KB",
          uploadedAt: new Date(),
        });
      }

      // 4. Marksheet -> Cloudinary students/documents (with fallback)
      const marksheet = formData.get("marksheet");
      if (
        marksheet &&
        typeof marksheet === "object" &&
        "arrayBuffer" in marksheet &&
        (marksheet as File).size > 0
      ) {
        const file = marksheet as File;
        await assertStorageQuota(ctx.institute._id.toString(), file.size, ctx.institute);
        const uploadResult = await safeUploadFile(file, {
          folder: "students/documents",
          resourceType: "auto",
        });
        await incrementStorage(ctx.institute._id.toString(), uploadResult.bytes);
        documents.push({
          id: "doc_marksheet_" + Date.now(),
          title: "Marksheet",
          name: "Marksheet",
          type: "marksheet",
          fileType: "marksheet",
          fileUrl: uploadResult.url,
          url: uploadResult.url,
          fileSize: Math.round(file.size / 1024) + " KB",
          uploadedAt: new Date(),
        });
      }

      // Check if extra documents were provided via JSON string in form data
      if (formData.get("documents")) {
        try {
          const extra = JSON.parse(formData.get("documents") as string);
          if (Array.isArray(extra)) {
            documents.push(...extra);
          }
        } catch {
          // ignore
        }
      }

      if (documents.length > 0) {
        fields.documents = documents;
      }

      body = fields;
    } else {
      try {
        body = (await req.json()) as Record<string, unknown>;
      } catch {
        throw ApiError.BadRequest("Request body must be valid JSON or multipart/form-data.");
      }
    }

    const parsed = studentCreateSchema.parse(body);
    return createStudent(ctx, parsed);
  });
}
