import { NextResponse } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { onboardingCompleteSchema } from "@/lib/server/validation";
import { completeInstituteOnboarding } from "@/lib/server/institute-service";

/**
 * POST /api/institute/onboarding
 * Completes the institute onboarding by setting required profile fields
 * and marking onboardingCompleted = true.
 *
 * Only the institute_owner can complete onboarding.
 * The institute is always resolved from the authenticated session.
 */
export async function POST(req: Request) {
  let body: unknown = undefined;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "E_INVALID_JSON",
          message: "Request body must be valid JSON.",
        },
      },
      { status: 400 }
    );
  }

  return withApiHandler(async () => {
    const ctx = await requireRole(["institute_owner"]);
    const parsed = onboardingCompleteSchema.parse(body);
    return completeInstituteOnboarding(ctx, parsed);
  });
}
