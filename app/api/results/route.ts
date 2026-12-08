import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { getResults } from "@/lib/server/results-service";
import { hasPlanFeature } from "@/lib/plans";

const READ_ROLES = ["institute_owner", "admin", "teacher", "super_admin"];

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();

    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view results.");
    }

    if (
      !hasPlanFeature(
        ctx.institute.subscriptionPlan,
        ctx.institute.subscriptionStatus,
        ctx.institute.subscriptionExpiresAt,
        "examsAndResults"
      )
    ) {
      throw ApiError.Forbidden(
        "Tests & Results is unlocked on the Starter plan (₹50/mo) and above. Upgrade your plan to view results.",
        { code: "E_PLAN_LIMIT_REACHED" }
      );
    }

    const batchId =
      new URL(req.url).searchParams.get("batchId") || undefined;

    return getResults(ctx, batchId);
  });
}
