import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuth } from "@/lib/server/auth";
import { studentPasswordResetSchema } from "@/lib/server/validation";
import { resetStudentPortalPassword } from "@/lib/server/student-service";

export const dynamic = "force-dynamic";

// Only institute_owner / admin / super_admin can reset student passwords
const ALLOWED_ROLES = ["institute_owner", "admin", "super_admin"] as const;

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withApiHandler(async () => {
    const ctx = await requireAuth();
    if (!ALLOWED_ROLES.includes(ctx.role as any)) {
      throw ApiError.Forbidden("Only institute owner or admin can reset student passwords.");
    }
    const { id } = await params;
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = studentPasswordResetSchema.parse(body);
    const result = await resetStudentPortalPassword(ctx, id, parsed.newPassword);
    return result;
  });
}
