import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { connectInstituteWhatsApp } from "@/lib/server/whatsapp-worker";

const MANAGE_ROLES = ["institute_owner", "admin"];

export async function POST() {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!MANAGE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden(
        "Only the institute owner or admin can connect WhatsApp."
      );
    }

    try {
      return await connectInstituteWhatsApp(ctx.institute._id.toString());
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to connect";
      if (msg === "WA_WORKER_NOT_CONFIGURED") {
        throw new ApiError(
          503,
          "WhatsApp worker server is not configured (missing WA_WORKER_URL / WA_WORKER_SECRET).",
          { code: "E_SERVICE_UNAVAILABLE" }
        );
      }
      throw ApiError.BadRequest(msg);
    }
  });
}
