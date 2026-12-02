import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { removeFaculty } from "@/lib/server/faculty-service";

const WRITE_ROLES = ["institute_owner", "admin", "super_admin"];

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to remove staff members.");
    }
    const { id } = await params;
    await removeFaculty(ctx, id);
    return { success: true };
  });
}
