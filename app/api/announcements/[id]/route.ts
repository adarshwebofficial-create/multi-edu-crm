import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { announcementUpdateSchema } from "@/lib/server/validation";
import { getAnnouncement, updateAnnouncement, deleteAnnouncement } from "@/lib/server/announcement-service";

const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "accountant", "super_admin", "student"];
const WRITE_ROLES = ["institute_owner", "admin", "super_admin"];

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view announcements.");
    }
    const { id } = await params;
    return getAnnouncement(ctx, id);
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to update announcements.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = announcementUpdateSchema.parse(body);
    const { id } = await params;
    return updateAnnouncement(ctx, id, parsed);
  });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to delete announcements.");
    }
    const { id } = await params;
    await deleteAnnouncement(ctx, id);
    return { deleted: true };
  });
}
