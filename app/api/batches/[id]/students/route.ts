import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { batchEnrollStudentSchema } from "@/lib/server/validation";
import { enrollStudentsInBatch, removeStudentFromBatch } from "@/lib/server/batch-service";

const WRITE_ROLES = ["institute_owner", "admin", "counselor", "super_admin"];

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to modify batch enrollments.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = batchEnrollStudentSchema.parse(body);
    const { id } = await params;
    return enrollStudentsInBatch(ctx, id, parsed.studentIds);
  });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to remove students from batch.");
    }
    const { id } = await params;
    const studentId = new URL(req.url).searchParams.get("studentId");
    if (!studentId) {
      throw ApiError.BadRequest("studentId query parameter is required.");
    }
    return removeStudentFromBatch(ctx, id, studentId);
  });
}
