import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { examMarksSubmitSchema } from "@/lib/server/validation";
import { submitExamMarks } from "@/lib/server/exam-service";

const WRITE_ROLES = ["institute_owner", "admin", "teacher", "super_admin"];

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to enter marks.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = examMarksSubmitSchema.parse(body);
    const { id } = await params;
    return submitExamMarks(ctx, id, parsed);
  });
}
