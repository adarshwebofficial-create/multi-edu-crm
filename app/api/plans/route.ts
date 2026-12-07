import { withApiHandler } from "@/lib/server/errors";
import { ensureMongoConnected } from "@/lib/server/db";
import { PlanConfigModel } from "@/lib/server/models";
import { SUBSCRIPTION_PLANS, PlanId } from "@/lib/plans";

export const dynamic = "force-dynamic";

const PLAN_IDS: PlanId[] = ["starter", "growth", "enterprise"];

export async function GET() {
  return withApiHandler(async () => {
    await ensureMongoConnected();

    const plans = await Promise.all(
      PLAN_IDS.map(async (planId) => {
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
