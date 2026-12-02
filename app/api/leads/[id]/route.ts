import { NextRequest, NextResponse } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import type { MembershipRole } from "@/lib/server/roles";
import { leadUpdateSchema } from "@/lib/server/validation";
import { getLead, updateLead, deleteLead } from "@/lib/server/lead-service";

const LEAD_READ_ROLES: readonly MembershipRole[] = [
  "institute_owner",
  "admin",
  "counselor",
  "super_admin",
  "teacher",
  "accountant",
];

const LEAD_WRITE_ROLES: readonly MembershipRole[] = [
  "institute_owner",
  "admin",
  "counselor",
  "super_admin",
];

const LEAD_DELETE_ROLES: readonly MembershipRole[] = [
  "institute_owner",
  "admin",
  "super_admin",
];

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/leads/[id]
 * Get a single lead by ID — tenant-scoped.
 */
export async function GET(req: NextRequest, { params }: RouteParams) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!LEAD_READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("Role not permitted for this action.");
    }

    const { id } = await params;
    return getLead(ctx, id);
  });
}

/**
 * PATCH /api/leads/[id]
 * Update a lead — only allowed fields, tenant-scoped.
 * instituteId cannot be changed.
 */
export async function PATCH(req: NextRequest, { params }: RouteParams) {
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
    const ctx = await requireAuthWithOnboarding();
    if (!LEAD_WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("Role not permitted for this action.");
    }

    const { id } = await params;
    const parsed = leadUpdateSchema.parse(body);
    return updateLead(ctx, id, parsed);
  });
}

/**
 * DELETE /api/leads/[id]
 * Delete a lead — tenant-scoped hard delete.
 */
export async function DELETE(req: NextRequest, { params }: RouteParams) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!LEAD_DELETE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("Role not permitted to delete leads.");
    }

    const { id } = await params;
    await deleteLead(ctx, id);
    return { deleted: true };
  });
}
