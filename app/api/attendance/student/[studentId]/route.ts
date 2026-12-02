import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { getStudentAttendanceHistory } from "@/lib/server/attendance-service";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    const { studentId } = await params;
    return getStudentAttendanceHistory(ctx, studentId);
  });
}
