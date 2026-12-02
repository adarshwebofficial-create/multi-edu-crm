import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { followupUpdateSchema } from "@/lib/server/validation";
import { getFollowUp, updateFollowUp, deleteFollowUp } from "@/lib/server/followup-service";

const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "accountant", "super_admin"];
const WRITE_ROLES = ["institute_owner", "admin", "counselor", "super_admin"];

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view follow-ups.");
    }
    const { id } = await params;
    return getFollowUp(ctx, id);
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to update follow-ups.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = followupUpdateSchema.parse(body);
    const { id } = await params;
    return updateFollowUp(ctx, id, parsed);
  });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to delete follow-ups.");
    }
    const { id } = await params;
    await deleteFollowUp(ctx, id);
    return { deleted: true };
  });
}
