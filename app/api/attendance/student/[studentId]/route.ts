import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { getStudentAttendanceHistory } from "@/lib/server/attendance-service";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!["institute_owner", "admin", "accountant", "counselor", "teacher"].includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view student attendance history.");
    }
    const { studentId } = await params;
    return getStudentAttendanceHistory(ctx, studentId);
  });
}
