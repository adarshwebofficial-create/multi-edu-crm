import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { rejoinSchema } from "@/lib/server/validation";
import { rejoinStudent } from "@/lib/server/dropout-service";

const WRITE_ROLES = ["institute_owner", "admin", "counselor", "super_admin"];

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to reactivate students.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = rejoinSchema.parse(body);
    const { studentId } = Object.fromEntries(new URL(req.url).searchParams);
    if (!studentId) {
      throw ApiError.BadRequest("studentId query parameter is required.");
    }
    return rejoinStudent(ctx, studentId, parsed.batchId || undefined, parsed.notes || undefined);
  });
}
