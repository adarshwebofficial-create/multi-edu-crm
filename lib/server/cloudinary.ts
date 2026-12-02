/**
 * lib/server/cloudinary.ts
 * Cloudinary v2 SDK initialisation + typed upload helpers.
 * All uploads go server-side only — credentials never reach the browser.
 */

import { v2 as cloudinary } from "cloudinary";

let initialised = false;

function init() {
  if (initialised) return;
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key:    process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure:     true,
  });
  initialised = true;
}

export interface CloudinaryUploadResult {
  secure_url: string;
  public_id:  string;
  format:     string;
  width?:     number;
  height?:    number;
  bytes:      number;
  resource_type: string;
}

/**
 * Upload a base64 data-URI or remote URL to Cloudinary.
 * Returns the secure_url and other metadata.
 */
export async function uploadToCloudinary(
  dataUriOrUrl: string,
  options: {
    folder: string;
    publicId?: string;
    resourceType?: "image" | "video" | "raw" | "auto";
    transformation?: object[];
  }
): Promise<CloudinaryUploadResult> {
  init();

  const result = await cloudinary.uploader.upload(dataUriOrUrl, {
    folder:        options.folder,
    public_id:     options.publicId,
    resource_type: options.resourceType ?? "auto",
    overwrite:     true,
    transformation: options.transformation,
  });

  return {
    secure_url:    result.secure_url,
    public_id:     result.public_id,
    format:        result.format,
    width:         result.width,
    height:        result.height,
    bytes:         result.bytes,
    resource_type: result.resource_type,
  };
}

/**
 * Upload a student avatar — 400×400, auto-crop faces, WebP output.
 */
export async function uploadStudentAvatar(
  dataUri: string,
  studentId: string
): Promise<CloudinaryUploadResult> {
  return uploadToCloudinary(dataUri, {
    folder:       "students/avatars",
    publicId:     `student_${studentId}`,
    resourceType: "image",
    transformation: [
      { width: 400, height: 400, crop: "fill", gravity: "face", fetch_format: "webp", quality: "auto" },
    ],
  });
}

/**
 * Upload a student identity document (Aadhaar, marksheet, etc.)
 * PDFs and images both supported via resource_type:"auto".
 */
export async function uploadStudentDocument(
  dataUri: string,
  studentId: string,
  docType: string
): Promise<CloudinaryUploadResult> {
  return uploadToCloudinary(dataUri, {
    folder:       "students/documents",
    publicId:     `student_${studentId}_${docType}_${Date.now()}`,
    resourceType: "auto",
  });
}

/**
 * Delete an asset from Cloudinary by its public_id.
 * Fire-and-forget safe — swallows errors.
 */
export async function deleteFromCloudinary(publicId: string, resourceType: "image" | "video" | "raw" = "image") {
  init();
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
  } catch {
    // best-effort, non-critical
  }
}

/**
 * Upload a Node.js Buffer to Cloudinary by converting it to a data URI.
 */
export async function uploadBufferToCloudinary(
  buffer: Buffer,
  mimeType: string,
  options: {
    folder: string;
    publicId?: string;
    resourceType?: "image" | "video" | "raw" | "auto";
    transformation?: object[];
  }
): Promise<CloudinaryUploadResult> {
  const base64 = buffer.toString("base64");
  const dataUri = `data:${mimeType || "application/octet-stream"};base64,${base64}`;
  return uploadToCloudinary(dataUri, options);
}

/**
 * Upload a standard web File or Blob to Cloudinary.
 */
export async function uploadFileToCloudinary(
  file: File,
  options: {
    folder: string;
    publicId?: string;
    resourceType?: "image" | "video" | "raw" | "auto";
    transformation?: object[];
  }
): Promise<CloudinaryUploadResult> {
  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);
  return uploadBufferToCloudinary(buffer, file.type, options);
}

