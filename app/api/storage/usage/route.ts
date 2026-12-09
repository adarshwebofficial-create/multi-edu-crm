/**
 * GET /api/storage/usage
 * Returns storage usage statistics for the authenticated institute.
 */

import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { InstituteModel } from "@/lib/server/models";
import { getStorageLimitBytes } from "@/lib/server/storage";
import { ensureMongoConnected } from "@/lib/server/db";

const ALLOWED_ROLES = [
  "institute_owner",
  "admin",
  "teacher",
  "super_admin",
];

export async function GET() {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();

    if (!ALLOWED_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view storage usage.");
    }

    await ensureMongoConnected();

    // Fetch fresh institute from DB — ctx.institute may be stale
    const institute = await InstituteModel.findById(ctx.institute._id).lean().exec();
    if (!institute) {
      throw ApiError.NotFound("Institute not found.");
    }

    const storageLimitBytes = getStorageLimitBytes(institute as any);
    const usedBytes = (institute as any).storageUsedBytes ?? 0;
    const percentUsed = storageLimitBytes > 0
      ? (usedBytes / storageLimitBytes) * 100
      : 100;

    return {
      usedBytes,
      usedMb: usedBytes / (1024 * 1024),
      limitBytes: storageLimitBytes,
      limitMb: storageLimitBytes / (1024 * 1024),
      percentUsed,
      planName: (institute as any).subscriptionPlan ?? "free_trial",
      isAtLimit: usedBytes >= storageLimitBytes,
    };
  });
}
