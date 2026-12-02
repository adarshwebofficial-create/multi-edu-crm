import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { StudentModel } from "@/lib/server/models";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import { logger } from "@/lib/server/logger";

const WRITE_ROLES = ["institute_owner", "admin", "counselor", "super_admin"];

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to import students.");
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }

    const { students } = body as { students?: Array<Record<string, string>> };
    if (!Array.isArray(students) || students.length === 0) {
      throw ApiError.BadRequest("Students array is required and must not be empty.");
    }
    if (students.length > 500) {
      throw ApiError.BadRequest("Maximum 500 students per import.");
    }

    await ensureMongoConnected();

    let imported = 0;
    let skipped = 0;
    const errors: Array<{ row: number; message: string }> = [];

    for (let i = 0; i < students.length; i++) {
      const row = students[i];
      const firstName = (row.firstName || row.first_name || row.name || "").trim();
      const lastName = (row.lastName || row.last_name || "").trim();
      const phone = (row.phone || row.mobile || "").trim();

      if (!firstName || !phone) {
        errors.push({ row: i + 1, message: "First name and phone are required." });
        skipped++;
        continue;
      }

      // Check duplicate phone
      const exists = await StudentModel.findOne(
        withInstituteScope(ctx, { phone })
      ).lean().exec();

      if (exists) {
        errors.push({ row: i + 1, message: `Phone ${phone} already exists.` });
        skipped++;
        continue;
      }

      // Generate admission number
      const last = await StudentModel.findOne(withInstituteScope(ctx, {}))
        .sort({ admissionNumber: -1 })
        .collation({ locale: "en", numericOrdering: true })
        .select("admissionNumber")
        .lean()
        .exec() as any;

      let maxNum = 0;
      if (last?.admissionNumber) {
        const m = String(last.admissionNumber).match(/(\d+)$/);
        if (m) maxNum = parseInt(m[1], 10);
      }
      const admissionNumber = `ADM-${String(maxNum + i + 1).padStart(4, "0")}`;

      try {
        await StudentModel.create({
          instituteId: resolveInstituteId(ctx),
          firstName,
          lastName: lastName || firstName,
          phone,
          email: (row.email || "").trim() || undefined,
          admissionNumber,
          status: "active",
          source: "other",
          createdBy: resolveUserId(ctx),
          updatedBy: resolveUserId(ctx),
        });
        imported++;
      } catch (err) {
        errors.push({ row: i + 1, message: (err as Error).message });
        skipped++;
      }
    }

    logger.info("Student CSV import completed", {
      instituteId: ctx.institute._id.toString(),
      imported,
      skipped,
      userId: ctx.user._id.toString(),
    });

    return {
      success: true,
      imported,
      skipped,
      errors,
      message: `${imported} students imported, ${skipped} skipped.`,
    };
  });
}
