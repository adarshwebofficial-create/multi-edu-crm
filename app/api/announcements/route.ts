import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { announcementCreateSchema } from "@/lib/server/validation";
import { createAnnouncement, listAnnouncements } from "@/lib/server/announcement-service";
import { hasPlanFeature } from "@/lib/plans";

const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "accountant", "super_admin", "student"];
const WRITE_ROLES = ["institute_owner", "admin", "super_admin"];

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view announcements.");
    }
    const url = new URL(req.url);
    const page = parseInt(url.searchParams.get("page") || "1");
    const limit = parseInt(url.searchParams.get("limit") || "20");
    return listAnnouncements(ctx, page, limit);
  });
}

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to create announcements.");
    }
    if (
      !hasPlanFeature(
        ctx.institute.subscriptionPlan,
        ctx.institute.subscriptionStatus,
        ctx.institute.subscriptionExpiresAt,
        "announcements"
      )
    ) {
      throw ApiError.Forbidden(
        "Announcements are unlocked on the Starter plan (₹50/mo) and above. Upgrade your plan to broadcast notices.",
        { code: "E_PLAN_LIMIT_REACHED" }
      );
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = announcementCreateSchema.parse(body);
    return createAnnouncement(ctx, parsed);
  });
}
