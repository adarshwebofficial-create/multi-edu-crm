import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { followupCreateSchema, followupListQuerySchema } from "@/lib/server/validation";
import { createFollowUp, listFollowUps } from "@/lib/server/followup-service";

const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "accountant", "super_admin"];
const WRITE_ROLES = ["institute_owner", "admin", "counselor", "super_admin"];

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view follow-ups.");
    }
    const query = followupListQuerySchema.parse(
      Object.fromEntries(new URL(req.url).searchParams)
    );
    return listFollowUps(ctx, query);
  });
}

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to create follow-ups.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = followupCreateSchema.parse(body);
    return createFollowUp(ctx, parsed);
  });
}
