import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { getInstituteWhatsAppStatus } from "@/lib/server/whatsapp-worker";

const ALLOWED_ROLES = [
  "institute_owner",
  "admin",
  "counselor",
  "teacher",
  "accountant",
];

export async function GET() {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!ALLOWED_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view WhatsApp status.");
    }
    return getInstituteWhatsAppStatus(ctx.institute._id.toString());
  });
}
