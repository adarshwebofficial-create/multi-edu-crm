import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { feeAssignSchema } from "@/lib/server/validation";
import { assignFeePlan } from "@/lib/server/fee-service";

const WRITE_ROLES = ["institute_owner", "admin", "accountant", "super_admin"];

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to assign fees.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = feeAssignSchema.parse(body);
    return assignFeePlan(ctx, parsed);
  });
}
