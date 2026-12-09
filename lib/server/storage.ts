/**
 * lib/server/storage.ts
 * Storage quota helpers — check, increment, decrement.
 */

import { InstituteModel } from "./models";
import { getPlanConfig } from "@/lib/plans";
import { ApiError } from "./errors";
import { ensureMongoConnected } from "./db";

/**
 * Returns the storage limit in bytes for the institute's current plan.
 * Returns 0 for free_trial (uploads blocked).
 */
export function getStorageLimitBytes(institute: {
  subscriptionPlan?: string;
  subscriptionStatus?: string;
}): number {
  const config = getPlanConfig(institute.subscriptionPlan, institute.subscriptionStatus);
  return config.storageMb * 1024 * 1024;
}

/**
 * Checks whether adding uploadBytes would exceed the plan limit.
 * Throws ApiError.Forbidden if over or if the plan has 0 storage (free trial).
 */
export async function assertStorageQuota(
  instituteId: string,
  uploadBytes: number,
  institute: {
    subscriptionPlan?: string;
    subscriptionStatus?: string;
    storageUsedBytes?: number;
  }
): Promise<void> {
  await ensureMongoConnected();
  const limitBytes = getStorageLimitBytes(institute);

  if (limitBytes === 0) {
    // free_trial: storageMb is 0 — no file uploads allowed
    throw ApiError.Forbidden(
      "File uploads are not available on the free trial. Please upgrade to a paid plan.",
      { code: "E_STORAGE_LIMIT" }
    );
  }

  const usedBytes = institute.storageUsedBytes ?? 0;
  if (usedBytes + uploadBytes > limitBytes) {
    const usedMb = (usedBytes / (1024 * 1024)).toFixed(1);
    const limitMb = (limitBytes / (1024 * 1024)).toFixed(0);
    throw ApiError.Forbidden(
      `Storage limit reached (${usedMb} MB used of ${limitMb} MB). Please delete unused files or upgrade your plan.`,
      { code: "E_STORAGE_LIMIT" }
    );
  }
}

/**
 * Atomically increments storageUsedBytes on an institute document.
 * Call this after a successful Cloudinary upload.
 */
export async function incrementStorage(
  instituteId: string,
  bytes: number
): Promise<void> {
  await ensureMongoConnected();
  await InstituteModel.findByIdAndUpdate(instituteId, {
    $inc: { storageUsedBytes: Math.max(0, bytes) },
  });
}

/**
 * Atomically decrements storageUsedBytes on an institute document.
 * Call this after a file is deleted. Clamps to 0 to prevent negative values.
 */
export async function decrementStorage(
  instituteId: string,
  bytes: number
): Promise<void> {
  await ensureMongoConnected();
  await InstituteModel.findByIdAndUpdate(instituteId, {
    $inc: { storageUsedBytes: -Math.max(0, bytes) },
  });
  // Clamp to 0 in case of inconsistency from old data
  await InstituteModel.updateOne(
    { _id: instituteId, storageUsedBytes: { $lt: 0 } },
    { $set: { storageUsedBytes: 0 } }
  );
}
