import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { courseCreateSchema, courseListQuerySchema } from "@/lib/server/validation";
import { createCourse, listCourses } from "@/lib/server/course-service";

const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "accountant", "super_admin"];
const WRITE_ROLES = ["institute_owner", "admin", "super_admin"];

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view courses.");
    }
    const query = courseListQuerySchema.parse(
      Object.fromEntries(new URL(req.url).searchParams)
    );
    return listCourses(ctx, query);
  });
}

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to create courses.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = courseCreateSchema.parse(body);
    return createCourse(ctx, parsed);
  });
}
