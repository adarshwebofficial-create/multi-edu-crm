import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { dropoutSchema } from "@/lib/server/validation";
import { markDropout, getDropoutList } from "@/lib/server/dropout-service";

const WRITE_ROLES = ["institute_owner", "admin", "counselor", "super_admin"];
const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "accountant", "super_admin"];

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to mark dropouts.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = dropoutSchema.parse(body);
    const { studentId } = Object.fromEntries(new URL(req.url).searchParams);
    if (!studentId) {
      throw ApiError.BadRequest("studentId query parameter is required.");
    }
    return markDropout(ctx, studentId, parsed.reason, parsed.notes);
  });
}

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view dropout list.");
    }
    const url = new URL(req.url);
    const page = parseInt(url.searchParams.get("page") || "1");
    const limit = parseInt(url.searchParams.get("limit") || "20");
    return getDropoutList(ctx, page, limit);
  });
}
