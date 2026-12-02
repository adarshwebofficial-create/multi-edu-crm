import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { getNotifications, getNotificationCounts } from "@/lib/server/notification-service";

const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "accountant", "super_admin"];

export async function GET(_req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view notifications.");
    }
    const url = new URL(_req.url);
    const countsOnly = url.searchParams.get("counts") === "true";

    if (countsOnly) {
      return getNotificationCounts(ctx);
    }
    return getNotifications(ctx);
  });
}
