import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { bulkStudentActionSchema } from "@/lib/server/validation";
import { bulkStudentAction } from "@/lib/server/bulk-service";

const WRITE_ROLES = ["institute_owner", "admin", "counselor", "super_admin"];

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to perform bulk actions.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = bulkStudentActionSchema.parse(body);
    return bulkStudentAction(ctx, parsed);
  });
}
