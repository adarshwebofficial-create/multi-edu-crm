import { AuthenticatedContext } from "./auth";
import { StudyMaterialModel, IStudyMaterial } from "./models";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { ensureMongoConnected } from "./db";
import { MaterialCreateInput } from "./validation";
import { uploadFileToCloudinary } from "./cloudinary";
import { logger } from "./logger";
import { assertStorageQuota, incrementStorage, decrementStorage } from "./storage";

type LeanDoc = any;

function toPublicMaterial(doc: LeanDoc) {
  return {
    id: String(doc._id),
    title:       doc.title       as string,
    description: (doc.description as string | null | undefined) ?? "",
    type:        doc.type        as string,
    subject:     (doc.subject    as string | null | undefined) ?? "",
    batchId:     doc.batchId  ? String(doc.batchId)  : null,
    fileUrl:     (doc.fileUrl    as string | null | undefined) ?? null,
    youtubeUrl:  (doc.youtubeUrl as string | null | undefined) ?? null,
    textContent: (doc.textContent as string | null | undefined) ?? null,
    fileName:    (doc.fileName   as string | null | undefined) ?? null,
    fileSize:    (doc.fileSize   as number | null | undefined) ?? null,
    uploadedBy:  doc.uploadedBy ? String(doc.uploadedBy) : null,
    createdAt:   new Date(doc.createdAt as string).toISOString(),
    updatedAt:   new Date(doc.updatedAt as string).toISOString(),
  };
}

function extractYoutubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/live\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
    /youtube\.com\/watch\?.*v=([A-Za-z0-9_-]{11})/,
    /youtube\.com\/live\/([A-Za-z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  // Fallback: try to find any 11-char id param
  try {
    const u = new URL(url);
    const v = u.searchParams.get("v");
    if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
  } catch {}
  return null;
}

export async function listMaterials(ctx: AuthenticatedContext): Promise<any[]> {
  await ensureMongoConnected();
  const docs = await StudyMaterialModel.find(withInstituteScope(ctx, {}))
    .sort({ createdAt: -1 })
    .lean()
    .exec();
  return docs.map(toPublicMaterial);
}

export async function createMaterial(ctx: AuthenticatedContext, data: MaterialCreateInput, file?: File | null): Promise<any> {
  await ensureMongoConnected();
  const instituteId = resolveInstituteId(ctx);
  const uploadedBy = resolveUserId(ctx);

  let fileUrl: string | undefined = data.fileUrl || undefined;
  let fileName = data.fileName || undefined;
  let fileSize = data.fileSize || undefined;
  let fileSizeBytesVal: number | undefined = undefined;

  // If file provided via multipart, upload to Cloudinary
  if (file && file.size > 0) {
    try {
      // ── Quota check BEFORE upload ──
      await assertStorageQuota(instituteId.toString(), file.size, ctx.institute);

      const res = await uploadFileToCloudinary(file, { folder: "study-materials", resourceType: "auto" });
      if (res?.secure_url) {
        fileUrl = res.secure_url;
        fileName = file.name;
        fileSize = Math.round(file.size / 1024) + " KB";
        fileSizeBytesVal = res.bytes ?? file.size;
        logger.info("Study material uploaded", { url: res.secure_url });
      }
    } catch (err) {
      logger.warn("Material upload failed", { error: (err as Error).message });
      throw err;
    }
  }

  // Validate youtube
  if (data.type === "video" && data.youtubeUrl) {
    const vid = extractYoutubeId(data.youtubeUrl);
    if (!vid) throw ApiError.BadRequest("Invalid YouTube URL. Use youtube.com/watch?v=, youtu.be, live or shorts link.");
  }

  // For file-based types, ensure fileUrl exists after multipart handling
  if (["pdf", "ppt", "image", "other"].includes(data.type || "") && !fileUrl) {
    throw ApiError.BadRequest("File is required. Please select a file.");
  }

  const doc = await StudyMaterialModel.create({
    instituteId,
    title: data.title,
    description: data.description || undefined,
    type: data.type as any,
    subject: data.subject || undefined,
    batchId: data.batchId ? new (await import("mongoose")).default.Types.ObjectId(data.batchId as string) : undefined,
    fileUrl: fileUrl || undefined,
    youtubeUrl: data.youtubeUrl || undefined,
    textContent: data.textContent || undefined,
    fileName: fileName || undefined,
    fileSize: fileSize || undefined,
    fileSizeBytes: fileSizeBytesVal ?? 0,
    uploadedBy,
  } as any);

  // ── Increment storage counter after successful save ──
  if (fileSizeBytesVal && fileSizeBytesVal > 0) {
    await incrementStorage(instituteId.toString(), fileSizeBytesVal);
  }

  return toPublicMaterial(doc);
}

export async function deleteMaterial(ctx: AuthenticatedContext, materialId: string): Promise<void> {
  await ensureMongoConnected();
  const doc = await StudyMaterialModel.findOneAndDelete(
    withInstituteScope(ctx, { _id: materialId } as any)
  ).exec();
  if (!doc) throw ApiError.NotFound("Study material not found.");

  // ── Decrement storage counter ──
  const fileSizeBytes = (doc as any).fileSizeBytes as number | undefined;
  if (fileSizeBytes && fileSizeBytes > 0) {
    await decrementStorage(ctx.institute._id.toString(), fileSizeBytes);
  }

  logger.info("Material deleted", { instituteId: ctx.institute._id.toString(), materialId });
}

export async function listPortalMaterials(ctx: AuthenticatedContext): Promise<any[]> {
  await ensureMongoConnected();
  // For now, all institute materials visible to student. Future: filter by batchId if student has batch.
  // We can try to get student's batch to filter, but keep simple: all
  const docs = await StudyMaterialModel.find(withInstituteScope(ctx, {}))
    .sort({ createdAt: -1 })
    .lean()
    .exec();
  return docs.map(toPublicMaterial);
}

export function getYoutubeEmbedUrl(youtubeUrl: string): string | null {
  const id = extractYoutubeId(youtubeUrl);
  if (!id) return null;
  return `https://www.youtube.com/embed/${id}`;
}
