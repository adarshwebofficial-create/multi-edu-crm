import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { PlanConfigModel } from "@/lib/server/models";
import { ApiError } from "@/lib/server/errors";
import { SUBSCRIPTION_PLANS, PlanId } from "@/lib/plans";

export const dynamic = "force-dynamic";

const VALID_PLAN_IDS: PlanId[] = ["starter", "growth", "enterprise"];

const FEATURE_KEYS: Array<keyof typeof SUBSCRIPTION_PLANS.starter.features> = [
  "examsAndResults",
  "studyMaterials",
  "announcements",
  "reports",
  "whatsAppAlerts",
  "whatsAppQueue",
  "idCardGenerator",
  "customLogoOnReceipts",
  "excelExport",
  "advancedAnalytics",
  "multipleStaffLogins",
];

export async function GET() {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const plans = await Promise.all(
      VALID_PLAN_IDS.map(async (planId) => {
        const doc = await PlanConfigModel.findOne({ planId }).lean().exec();
        const fallback = SUBSCRIPTION_PLANS[planId];
        return {
          planId,
          name: fallback.name,
          monthlyPrice: doc?.monthlyPrice ?? fallback.monthlyPrice,
          annualPrice: doc?.annualPrice ?? fallback.annualPrice,
          features: doc?.features ?? fallback.features,
        };
      })
    );

    return { plans };
  });
}

export async function PUT(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const body = await req.json().catch(() => ({}));

    const planId = (typeof body.planId === "string" ? body.planId.trim().toLowerCase() : "") as PlanId;
    if (!VALID_PLAN_IDS.includes(planId)) {
      throw ApiError.BadRequest("Invalid planId. Must be one of: starter, growth, enterprise.");
    }

    const monthlyPrice = Number(body.monthlyPrice);
    const annualPrice = Number(body.annualPrice);

    if (!isFinite(monthlyPrice) || monthlyPrice < 1) {
      throw ApiError.BadRequest("monthlyPrice must be a finite number >= 1.");
    }
    if (!isFinite(annualPrice) || annualPrice < 1) {
      throw ApiError.BadRequest("annualPrice must be a finite number >= 1.");
    }

    // Whitelist only the known 11 feature keys
    const rawFeatures: Record<string, unknown> = typeof body.features === "object" && body.features !== null
      ? body.features
      : {};
    const whitelistedFeatures = Object.fromEntries(
      FEATURE_KEYS.map((key) => [key, Boolean(rawFeatures[key])])
    ) as typeof SUBSCRIPTION_PLANS.starter.features;

    const doc = await PlanConfigModel.findOneAndUpdate(
      { planId },
      {
        planId,
        monthlyPrice,
        annualPrice,
        features: whitelistedFeatures,
        updatedBy: ctx.user.email,
      },
      { upsert: true, new: true }
    ).lean().exec();

    return { plan: doc };
  });
}
