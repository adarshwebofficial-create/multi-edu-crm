import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { StudentModel, StudentFeeModel, UserModel, MembershipModel } from "@/lib/server/models";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import { logger } from "@/lib/server/logger";
import { hashPassword, generateRandomPassword } from "@/lib/server/password";
import { triggerInstituteWhatsAppAlert } from "@/lib/server/whatsapp-alerts";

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
      const phone = (row.phone || row.mobile || "").trim() || undefined;
      const email = (row.email || "").trim() || undefined;
      const guardianName = (row.guardianName || row.guardian_name || "").trim() || undefined;
      const guardianPhone = (row.guardianPhone || row.guardian_phone || "").trim() || undefined;
      const batchName = (row.batchName || row.batch_name || "").trim() || undefined;
      const courseName = (row.courseName || row.course_name || "").trim() || undefined;
      const totalFees = parseFloat(row.totalFees || row.total_fees || "0") || 0;
      const paidAmount = parseFloat(row.paidAmount || row.paid_amount || "0") || 0;
      const providedAdmissionNumber = (row.admissionNumber || row.admission_number || "").trim();

      if (!firstName) {
        errors.push({ row: i + 1, message: "First name is required." });
        skipped++;
        continue;
      }
      if (!email && !phone) {
        errors.push({ row: i + 1, message: `Row ${i + 1}: either email or phone number is required` });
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

      // Check duplicate phone only when phone is provided
      if (phone) {
        const exists = await StudentModel.findOne(
          withInstituteScope(ctx, { phone })
        ).lean().exec();

        if (exists) {
          errors.push({ row: i + 1, message: `Phone ${phone} already exists.` });
          skipped++;
          continue;
        }
      }

      // Check duplicate email only when email is provided
      if (email) {
        const emailExists = await StudentModel.findOne(
          withInstituteScope(ctx, { email: email.toLowerCase() })
        ).lean().exec();

        if (emailExists) {
          errors.push({ row: i + 1, message: `Email ${email} already exists.` });
          skipped++;
          continue;
        }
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
          email,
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

        // User provisioning block — failure here does NOT roll back the Student
        if (email) {
          try {
            const normalizedEmail = email.toLowerCase();
            let user = await UserModel.findOne({ emailNormalized: normalizedEmail }).exec();

            if (!user) {
              const rawPassword = generateRandomPassword();
              const passwordHash = await hashPassword(rawPassword);
              const initials = (firstName[0] + (lastName ? lastName[0] : firstName[1] || "")).toUpperCase();
              user = await UserModel.create({
                name: `${firstName}${lastName ? " " + lastName : ""}`,
                email,
                emailNormalized: normalizedEmail,
                passwordHash,
                phone: phone || undefined,
                status: "active",
                avatarInitials: initials,
              });
            }

            const instituteId = resolveInstituteId(ctx);
            const existingMembership = await MembershipModel.findOne({
              userId: user._id,
              instituteId,
            }).exec();

            if (!existingMembership) {
              await MembershipModel.create({
                userId: user._id,
                instituteId,
                role: "student",
                status: "active",
              });
            }

            await StudentModel.findByIdAndUpdate(student._id, {
              $set: { userId: user._id, portalAccess: true, importedAccount: true },
            });
          } catch (provisionErr) {
            logger.warn("User provisioning failed for imported student", {
              row: i + 1,
              email,
              error: (provisionErr as Error).message,
            });
          }
        }

        // WhatsApp welcome notification — fire-and-forget
        if (phone) {
          const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
          const emailLine = email ? ` — Registered email: ${email}` : "";
          triggerInstituteWhatsAppAlert({
            instituteId: resolveInstituteId(ctx).toString(),
            ruleKey: "importWelcomeAlert",
            phone,
            message: `Namaste ${firstName}! Aapko ${ctx.institute.name} ke portal mein add kar diya gaya hai. Login karne ke liye Google account use karein: ${appUrl}/login${emailLine}`,
          }).catch(() => {});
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
