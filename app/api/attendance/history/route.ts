import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { getInstituteAttendanceCalendar } from "@/lib/server/attendance-service";

const READ_ROLES = ["institute_owner", "admin", "accountant", "counselor", "teacher", "super_admin"];

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) throw ApiError.Forbidden("You do not have permission to view attendance history.");
    const month = new URL(req.url).searchParams.get("month") || new Date().toISOString().slice(0, 7);
    return getInstituteAttendanceCalendar(ctx, month);
  });
}
