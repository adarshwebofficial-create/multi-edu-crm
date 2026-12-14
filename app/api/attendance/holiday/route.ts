import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { attendanceHolidayDeleteSchema, attendanceHolidaySchema } from "@/lib/server/validation";
import { clearBatchHoliday, saveBatchHoliday } from "@/lib/server/attendance-service";

const WRITE_ROLES = ["institute_owner", "admin", "teacher", "super_admin"];

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) throw ApiError.Forbidden("You do not have permission to mark a holiday.");
    let body: unknown;
    try { body = await req.json(); } catch { throw ApiError.BadRequest("Request body must be valid JSON."); }
    const input = attendanceHolidaySchema.parse(body);
    return saveBatchHoliday(ctx, input);
  });
}

export async function DELETE(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) throw ApiError.Forbidden("You do not have permission to clear a holiday.");
    const input = attendanceHolidayDeleteSchema.parse(Object.fromEntries(new URL(req.url).searchParams));
    return clearBatchHoliday(ctx, input);
  });
}
