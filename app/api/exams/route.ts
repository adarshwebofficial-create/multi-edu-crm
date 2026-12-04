import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { examCreateSchema } from "@/lib/server/validation";
import { createExam, listExams } from "@/lib/server/exam-service";
import { hasPlanFeature } from "@/lib/plans";

const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "super_admin"];
const WRITE_ROLES = ["institute_owner", "admin", "teacher", "super_admin"];

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view exams.");
    }
    const batchId = new URL(req.url).searchParams.get("batchId") || undefined;
    return listExams(ctx, batchId);
  });
}

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to create exams.");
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
        "Tests & Results is unlocked on the Starter plan (₹50/mo) and above. Upgrade your plan to schedule tests and publish results.",
        { code: "E_PLAN_LIMIT_REACHED" }
      );
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = examCreateSchema.parse(body);
    return createExam(ctx, parsed);
  });
}
