import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { leadConvertSchema } from "@/lib/server/validation";
import { convertLeadToStudent } from "@/lib/server/student-service";

const CONVERT_ROLES = [
  "institute_owner",
  "admin",
  "counselor",
  "super_admin",
];

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!CONVERT_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to convert leads to students.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = leadConvertSchema.parse(body);
    const { id } = await params;
    return convertLeadToStudent(ctx, id, parsed);
  });
}
