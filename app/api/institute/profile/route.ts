import { NextResponse } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireAuth, requireRole } from "@/lib/server/auth";
import { instituteProfileUpdateSchema } from "@/lib/server/validation";
import {
  getCurrentInstituteProfile,
  updateCurrentInstituteProfile,
} from "@/lib/server/institute-service";

/**
 * GET /api/institute/profile
 * Returns the current authenticated institute's profile.
 * Institute is always resolved from the authenticated session/membership.
 */
export async function GET() {
  return withApiHandler(async () => {
    const ctx = await requireAuth();
    return getCurrentInstituteProfile(ctx);
  });
}

/**
 * PATCH /api/institute/profile
 * Updates the current authenticated institute's profile.
 * Only institute_owner, admin, and super_admin roles can update.
 * Institute is always resolved from the authenticated session/membership —
 * client-provided instituteId is NEVER accepted.
 */
export async function PATCH(req: Request) {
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
    const ctx = await requireRole(["institute_owner", "admin", "super_admin"]);
    const parsed = instituteProfileUpdateSchema.parse(body);
    return updateCurrentInstituteProfile(ctx, parsed);
  });
}
