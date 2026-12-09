/**
 * app/api/upload/route.ts
 * Cloudinary upload endpoint with file type, size, and folder validation.
 *
 * POST /api/upload
 * Body (JSON):
 * {
 *   file: "<base64 data URI>",
 *   folder: "students/avatars" | "students/documents",
 *   publicId?: string,
 *   studentId?: string,
 *   docType?: string,
 * }
 *
 * Returns:
 * { success: true, data: { secure_url, public_id, bytes, format, ... } }
 */

import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuth } from "@/lib/server/auth";
import { uploadToCloudinary } from "@/lib/server/cloudinary";
import { assertStorageQuota, incrementStorage } from "@/lib/server/storage";

// ── Allowlists ────────────────────────────────────────────────────────────────

/** Only these Cloudinary folders are permitted — prevents path traversal */
const ALLOWED_FOLDERS = new Set(["students/avatars", "students/documents", "institutes/logos"]);

/** Folders that are infrastructure uploads — skip storage quota */
const INFRASTRUCTURE_FOLDERS = new Set(["students/avatars", "institutes/logos"]);

/** Only these MIME types are permitted — no executables, scripts, or unknown types */
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

/** Max raw base64 string length ≈ 5 MB decoded (~6.7 MB base64 chars) */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_BASE64_CHARS = Math.ceil((MAX_FILE_BYTES * 4) / 3) + 100;

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Extract the MIME type from a data URI.
 * e.g. "data:image/png;base64,..." → "image/png"
 */
function extractMimeType(dataUri: string): string | null {
  const match = dataUri.match(/^data:([a-zA-Z0-9][a-zA-Z0-9!#$&\-^_]+\/[a-zA-Z0-9][a-zA-Z0-9!#$&\-^_.+]+);base64,/);
  return match ? match[1].toLowerCase() : null;
}

/**
 * Estimate the decoded byte size from a base64 data URI.
 * Avoids allocating the full Buffer just for a size check.
 */
function estimateDecodedBytes(dataUri: string): number {
  const commaIdx = dataUri.indexOf(",");
  if (commaIdx === -1) return 0;
  const b64 = dataUri.slice(commaIdx + 1);
  const padding = (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0);
  return Math.floor((b64.length * 3) / 4) - padding;
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuth();

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }

    const { file, folder, publicId, studentId, docType } =
      body as Record<string, unknown>;

    // ── Validate: file ────────────────────────────────────────────────────
    if (!file || typeof file !== "string") {
      throw ApiError.BadRequest("Missing required field: file (base64 data URI).");
    }
    if (!file.startsWith("data:")) {
      throw ApiError.BadRequest("File must be a base64 data URI (e.g. data:image/png;base64,...).");
    }

    // ── Validate: MIME type ───────────────────────────────────────────────
    const mimeType = extractMimeType(file);
    if (!mimeType) {
      throw ApiError.BadRequest("Could not determine file type. Ensure the data URI is correctly formatted.");
    }
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw ApiError.BadRequest(
        `File type '${mimeType}' is not allowed. Accepted types: JPEG, PNG, WebP, GIF, PDF.`,
        { code: "E_INVALID_FILE_TYPE" }
      );
    }

    // ── Validate: file size ───────────────────────────────────────────────
    if (file.length > MAX_BASE64_CHARS) {
      throw ApiError.BadRequest(
        "File is too large. Maximum allowed size is 5 MB.",
        { code: "E_FILE_TOO_LARGE" }
      );
    }
    const estimatedBytes = estimateDecodedBytes(file);
    if (estimatedBytes > MAX_FILE_BYTES) {
      throw ApiError.BadRequest(
        "File is too large. Maximum allowed size is 5 MB.",
        { code: "E_FILE_TOO_LARGE" }
      );
    }

    // ── Validate: folder (allowlist — prevents path traversal) ───────────
    if (!folder || typeof folder !== "string") {
      throw ApiError.BadRequest("Missing required field: folder.");
    }
    if (!ALLOWED_FOLDERS.has(folder)) {
      throw ApiError.BadRequest(
        `Invalid folder '${folder}'. Allowed folders: ${[...ALLOWED_FOLDERS].join(", ")}.`,
        { code: "E_INVALID_FOLDER" }
      );
    }

    // ── Validate: publicId / studentId / docType (strings only) ──────────
    if (publicId !== undefined && typeof publicId !== "string") {
      throw ApiError.BadRequest("publicId must be a string.");
    }
    if (studentId !== undefined && typeof studentId !== "string") {
      throw ApiError.BadRequest("studentId must be a string.");
    }
    if (docType !== undefined && typeof docType !== "string") {
      throw ApiError.BadRequest("docType must be a string.");
    }

    // ── Build deterministic public_id ─────────────────────────────────────
    let pid = typeof publicId === "string" ? publicId : undefined;
    if (!pid && typeof studentId === "string") {
      pid = docType
        ? `student_${studentId}_${docType}_${Date.now()}`
        : `student_${studentId}`;
    }

    // ── Quota check for content uploads (not infrastructure folders) ──────
    const isContentUpload = !INFRASTRUCTURE_FOLDERS.has(folder as string);
    if (isContentUpload && ctx.institute && (ctx.institute as any)._id !== "super_admin") {
      const estimatedUploadBytes = estimateDecodedBytes(file as string);
      await assertStorageQuota(
        ctx.institute._id.toString(),
        estimatedUploadBytes,
        ctx.institute
      );
    }

    // ── Upload to Cloudinary ──────────────────────────────────────────────
    const isAvatar = folder === "students/avatars";
    const isLogo = folder === "institutes/logos";

    const result = await uploadToCloudinary(file, {
      folder,
      publicId: pid,
      resourceType: "auto",
      transformation: isAvatar
        ? [{ width: 400, height: 400, crop: "fill", gravity: "face", fetch_format: "webp", quality: "auto" }]
        : isLogo
        ? [{ width: 400, height: 400, crop: "pad", background: "transparent", fetch_format: "webp", quality: "auto" }]
        : undefined,
    });

    // ── Increment storage counter for content uploads ─────────────────────
    if (isContentUpload && ctx.institute && (ctx.institute as any)._id !== "super_admin") {
      await incrementStorage(ctx.institute._id.toString(), result.bytes);
    }

    return result;
  });
}
