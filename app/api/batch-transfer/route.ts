import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { batchTransferSchema } from "@/lib/server/validation";
import { transferStudent, getTransferHistory } from "@/lib/server/batch-transfer-service";

const WRITE_ROLES = ["institute_owner", "admin", "counselor", "super_admin"];
const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "accountant", "super_admin"];

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to transfer students.");
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }
    const parsed = batchTransferSchema.parse(body);
    return transferStudent(ctx, parsed.studentId, parsed.toBatchId, parsed.reason);
  });
}

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view transfer history.");
    }
    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId") || undefined;
    const page = parseInt(url.searchParams.get("page") || "1");
    const limit = parseInt(url.searchParams.get("limit") || "20");
    return getTransferHistory(ctx, studentId, page, limit);
  });
}
