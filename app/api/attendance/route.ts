import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { attendanceSaveSchema } from "@/lib/server/validation";
import { getAttendanceByDate, saveBatchAttendance } from "@/lib/server/attendance-service";

const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "super_admin"];
const WRITE_ROLES = ["institute_owner", "admin", "teacher", "super_admin"];

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view attendance.");
    }
    const { searchParams } = new URL(req.url);
    const batchId = searchParams.get("batchId");
    const date = searchParams.get("date") || new Date().toISOString().slice(0, 10);

    if (!batchId) {
      throw ApiError.BadRequest("batchId query parameter is required.");
    }

    return getAttendanceByDate(ctx, batchId, date);
  });
}

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to mark attendance.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = attendanceSaveSchema.parse(body);
    return saveBatchAttendance(ctx, parsed);
  });
}
