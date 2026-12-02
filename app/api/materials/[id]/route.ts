import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { deleteMaterial } from "@/lib/server/material-service";

const ALLOWED_ROLES = ["institute_owner", "admin", "teacher", "super_admin"] as const;

export const dynamic = "force-dynamic";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!ALLOWED_ROLES.includes(ctx.role as any)) {
      throw ApiError.Forbidden("Only owner, admin or teacher can delete materials.");
    }
    const { id } = await params;
    await deleteMaterial(ctx, id);
    return { message: "Deleted" };
  });
}
