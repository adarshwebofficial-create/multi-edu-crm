import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { StudentModel, StudentFeeModel } from "@/lib/server/models";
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
      const guardianName = (row.guardianName || row.guardian_name || "").trim() || undefined;
      const guardianPhone = (row.guardianPhone || row.guardian_phone || "").trim() || undefined;
      const batchName = (row.batchName || row.batch_name || "").trim() || undefined;
      const courseName = (row.courseName || row.course_name || "").trim() || undefined;
      const totalFees = parseFloat(row.totalFees || row.total_fees || "0") || 0;
      const paidAmount = parseFloat(row.paidAmount || row.paid_amount || "0") || 0;
      const providedAdmissionNumber = (row.admissionNumber || row.admission_number || "").trim();

      if (!firstName || !phone) {
        errors.push({ row: i + 1, message: "First name and phone are required." });
        skipped++;
        continue;
      }

      // If admissionNumber is provided, check for duplicates
      if (providedAdmissionNumber) {
        const dupAdm = await StudentModel.findOne(
          withInstituteScope(ctx, { admissionNumber: providedAdmissionNumber })
        ).lean().exec();
        if (dupAdm) {
          errors.push({ row: i + 1, message: `Admission number ${providedAdmissionNumber} already exists.` });
          skipped++;
          continue;
        }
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

      // Determine admission number: use provided or auto-generate
      let admissionNumber = providedAdmissionNumber;
      if (!admissionNumber) {
        const last = await StudentModel.findOne(withInstituteScope(ctx, {}))
          .sort({ admissionNumber: -1 })
          .collation({ locale: "en", numericOrdering: true })
          .select("admissionNumber")
          .lean()
          .exec() as { admissionNumber?: string } | null;

        let maxNum = 0;
        if (last?.admissionNumber) {
          const m = String(last.admissionNumber).match(/(\d+)$/);
          if (m) maxNum = parseInt(m[1], 10);
        }
        admissionNumber = `ADM-${String(maxNum + i + 1).padStart(4, "0")}`;
      }

      try {
        const student = await StudentModel.create({
          instituteId: resolveInstituteId(ctx),
          firstName,
          lastName: lastName || firstName,
          phone,
          email: (row.email || "").trim() || undefined,
          admissionNumber,
          guardianName,
          guardianPhone,
          address: (row.address || "").trim() || undefined,
          stream: courseName,
          status: "active",
          source: "other",
          createdBy: resolveUserId(ctx),
          updatedBy: resolveUserId(ctx),
        });

        // Create StudentFee record if totalFees > 0
        if (totalFees > 0) {
          const year = new Date().getFullYear();
          const academicYear = `${year}-${year + 1}`;
          let feeStatus: "paid" | "partial" | "unpaid" = "unpaid";
          if (paidAmount >= totalFees) {
            feeStatus = "paid";
          } else if (paidAmount > 0) {
            feeStatus = "partial";
          }
          await StudentFeeModel.create({
            instituteId: resolveInstituteId(ctx),
            studentId: student._id,
            academicYear,
            totalAmount: totalFees,
            discountAmount: 0,
            netPayable: totalFees,
            paidAmount: paidAmount,
            dueAmount: totalFees - paidAmount,
            status: feeStatus,
            installments: [],
            payments: [],
            createdBy: resolveUserId(ctx),
            updatedBy: resolveUserId(ctx),
          });
        }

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
