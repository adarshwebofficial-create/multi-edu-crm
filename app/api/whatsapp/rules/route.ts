import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { InstituteModel } from "@/lib/server/models";
import { ensureMongoConnected } from "@/lib/server/db";
import {
  getInstituteWhatsAppAlerts,
  normalizeWhatsAppAlerts,
  WhatsAppAlertRuleKey,
} from "@/lib/server/whatsapp-alerts";

const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "accountant"];
const WRITE_ROLES = ["institute_owner", "admin"];

export async function GET() {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view WhatsApp rules.");
    }
    const { alerts } = await getInstituteWhatsAppAlerts(ctx.institute._id.toString());
    return { rules: alerts };
  });
}

export async function PATCH(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("Only the institute owner or admin can update WhatsApp alert rules.");
    }

    let body: { rules?: Record<string, any> };
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Invalid JSON body.");
    }

    await ensureMongoConnected();
    const { alerts: current } = await getInstituteWhatsAppAlerts(ctx.institute._id.toString());
    const merged: Record<string, any> = { ...current };

    const validKeys: WhatsAppAlertRuleKey[] = [
      "absentAlert",
      "resultAlert",
      "feeReceiptAlert",
      "feeOverdueAlert",
      "leadWelcomeAlert",
    ];

    if (body.rules && typeof body.rules === "object") {
      for (const k of validKeys) {
        if (body.rules[k]) {
          merged[k] = {
            ...current[k],
            ...body.rules[k],
          };
        }
      }
    }

    const normalized = normalizeWhatsAppAlerts(merged);
    await InstituteModel.findByIdAndUpdate(
      ctx.institute._id,
      { $set: { whatsappAlerts: normalized } },
      { new: true }
    ).exec();

    return { rules: normalized };
  });
}
