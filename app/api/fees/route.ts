import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { feeListQuerySchema } from "@/lib/server/validation";
import { listFees } from "@/lib/server/fee-service";

const READ_ROLES = ["institute_owner", "admin", "accountant", "super_admin"];

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view fees.");
    }
    const query = feeListQuerySchema.parse(
      Object.fromEntries(new URL(req.url).searchParams)
    );
    return listFees(ctx, query);
  });
}
