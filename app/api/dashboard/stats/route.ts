import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { getDashboardMetrics } from "@/lib/server/dashboard-service";

export async function GET(_req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    return getDashboardMetrics(ctx);
  });
}
