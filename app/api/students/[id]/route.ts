import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { studentUpdateSchema } from "@/lib/server/validation";
import { getStudent, updateStudent, deleteStudent } from "@/lib/server/student-service";

const STUDENT_READ_ROLES = [
  "institute_owner",
  "admin",
  "counselor",
  "teacher",
  "accountant",
  "super_admin",
];

const STUDENT_WRITE_ROLES = [
  "institute_owner",
  "admin",
  "counselor",
  "super_admin",
];

const STUDENT_DELETE_ROLES = [
  "institute_owner",
  "admin",
  "super_admin",
];

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!STUDENT_READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view students.");
    }
    const { id } = await params;
    return getStudent(ctx, id);
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!STUDENT_WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to update students.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = studentUpdateSchema.parse(body);
    const { id } = await params;
    return updateStudent(ctx, id, parsed);
  });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!STUDENT_DELETE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to delete students.");
    }
    const { id } = await params;
    await deleteStudent(ctx, id);
    return { deleted: true };
  });
}
