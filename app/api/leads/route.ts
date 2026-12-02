import { NextRequest, NextResponse } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import type { MembershipRole } from "@/lib/server/roles";
import {
  leadCreateSchema,
  leadListQuerySchema,
} from "@/lib/server/validation";
import { createLead, listLeads } from "@/lib/server/lead-service";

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

/**
 * GET /api/leads
 * List leads with pagination, search, and filters.
 * Always tenant-scoped.
 */
export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!LEAD_READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("Role not permitted for this action.");
    }

    const url = new URL(req.url);
    const rawQuery: Record<string, string> = {};
    url.searchParams.forEach((value, key) => {
      rawQuery[key] = value;
    });

    const query = leadListQuerySchema.parse(rawQuery);
    return listLeads(ctx, query);
  });
}

/**
 * POST /api/leads
 * Create a new lead.
 * instituteId is set server-side from authenticated context.
 */
export async function POST(req: NextRequest) {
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

    const parsed = leadCreateSchema.parse(body);
    return createLead(ctx, parsed);
  });
}
