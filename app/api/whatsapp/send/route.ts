import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { sendWhatsAppViaWorker } from "@/lib/server/whatsapp-worker";

const SEND_ROLES = [
  "institute_owner",
  "admin",
  "counselor",
  "teacher",
  "accountant",
];

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!SEND_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to send WhatsApp messages.");
    }

    let body: { phone?: string; message?: string };
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Invalid JSON body.");
    }

    const phone = String(body.phone || "").trim();
    const message = String(body.message || "").trim();
    if (!phone || !message) {
      throw ApiError.BadRequest("phone and message are required.");
    }

    try {
      return await sendWhatsAppViaWorker(
        ctx.institute._id.toString(),
        phone,
        message
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to send message";
      if (msg === "WA_WORKER_NOT_CONFIGURED") {
        throw new ApiError(503, "WhatsApp background worker is not configured.", {
          code: "E_SERVICE_UNAVAILABLE",
        });
      }
      throw ApiError.BadRequest(msg);
    }
  });
}
