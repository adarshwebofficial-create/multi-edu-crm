import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { StudentFeeModel } from "@/lib/server/models";
import { ensureMongoConnected } from "@/lib/server/db";
import { withInstituteScope } from "@/lib/server/tenant";
import { getInstituteWhatsAppAlerts } from "@/lib/server/whatsapp-alerts";
import { sendWhatsAppViaWorker } from "@/lib/server/whatsapp-worker";

const ALLOWED_ROLES = ["institute_owner", "admin", "accountant"];

export async function POST() {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!ALLOWED_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("Only owner, admin, or accountant can trigger overdue reminders.");
    }

    await ensureMongoConnected();
    const instituteId = ctx.institute._id.toString();
    const { alerts, instituteName } = await getInstituteWhatsAppAlerts(instituteId);
    const rule = alerts.feeOverdueAlert;

    const minOverdueDays = Math.max(0, rule.delayDays || 0);
    const cutoffDate = new Date(Date.now() - minOverdueDays * 86400_000);

    const defaulters = (await StudentFeeModel.find(
      withInstituteScope(ctx, {
        dueAmount: { $gt: 0 },
        status: { $in: ["overdue", "partial", "unpaid"] },
      })
    )
      .populate("studentId", "firstName lastName phone guardianPhone admissionNumber")
      .limit(50)
      .lean()
      .exec()) as any[];

    let sentCount = 0;
    let skippedCount = 0;

    for (const fee of defaulters) {
      const student = fee.studentId;
      if (!student) {
        skippedCount++;
        continue;
      }

      // Check if at least one unpaid installment is older than cutoffDate (or no installments -> check fee createdAt)
      const installments = Array.isArray(fee.installments) ? fee.installments : [];
      const hasOverdueInstallment =
        installments.length > 0
          ? installments.some(
              (inst: any) =>
                (inst.amount - (inst.paidAmount || 0)) > 0 &&
                new Date(inst.dueDate) <= cutoffDate
            )
          : new Date(fee.createdAt) <= cutoffDate;

      if (!hasOverdueInstallment) {
        skippedCount++;
        continue;
      }

      const phone = student.guardianPhone || student.phone;
      if (!phone) {
        skippedCount++;
        continue;
      }

      const studentName = `${student.firstName || ""} ${student.lastName || ""}`.trim();
      const msg =
        `Namaste! 🙏\n\n` +
        `This is a gentle fee reminder from *${instituteName}*.\n` +
        `Student: *${studentName}* (${student.admissionNumber || ""})\n` +
        `Pending Due: *₹${Number(fee.dueAmount || 0).toLocaleString("en-IN")}*\n\n` +
        `Please clear the pending fee at your earliest convenience. Thank you!`;

      try {
        await sendWhatsAppViaWorker(instituteId, phone, msg);
        sentCount++;
      } catch {
        skippedCount++;
      }
    }

    return {
      sentCount,
      skippedCount,
      totalChecked: defaulters.length,
    };
  });
}
