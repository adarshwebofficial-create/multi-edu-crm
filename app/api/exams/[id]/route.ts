import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { getExam, deleteExam } from "@/lib/server/exam-service";

const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "super_admin"];
const DELETE_ROLES = ["institute_owner", "admin", "super_admin"];

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view exam.");
    }
    const { id } = await params;
    return getExam(ctx, id);
  });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!DELETE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to delete exam.");
    }
    const { id } = await params;
    await deleteExam(ctx, id);
    return { deleted: true };
  });
}
