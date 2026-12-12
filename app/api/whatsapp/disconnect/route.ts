import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { disconnectInstituteWhatsApp } from "@/lib/server/whatsapp-worker";

const MANAGE_ROLES = ["institute_owner", "admin"];

export async function POST() {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!MANAGE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden(
        "Only the institute owner or admin can disconnect WhatsApp."
      );
    }
    return disconnectInstituteWhatsApp(ctx.institute._id.toString());
  });
}
