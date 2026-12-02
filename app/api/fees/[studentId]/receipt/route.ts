import { NextRequest, NextResponse } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { StudentFeeModel, StudentModel, InstituteModel } from "@/lib/server/models";
import { withInstituteScope } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";

const READ_ROLES = ["institute_owner", "admin", "accountant", "counselor", "super_admin"];

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view receipts.");
    }
    const { studentId } = await params;
    await ensureMongoConnected();

    if (!studentId) {
      throw ApiError.BadRequest("studentId is required.");
    }

    const feeDoc = await StudentFeeModel.findOne(
      withInstituteScope(ctx, { studentId })
    )
      .populate("studentId", "firstName lastName phone admissionNumber email address guardianName guardianPhone")
      .lean()
      .exec();

    if (!feeDoc) {
      throw ApiError.NotFound("No fee record found for this student.");
    }

    const student = feeDoc.studentId as any;
    const institute = await InstituteModel.findById(ctx.institute._id).lean().exec();

    return {
      institute: {
        name: institute?.name || "Institute",
        phone: institute?.phone || "",
        address: institute?.address || "",
        logoUrl: institute?.logoUrl || "",
      },
      student: {
        name: `${student?.firstName || ""} ${student?.lastName || ""}`.trim(),
        admissionNumber: student?.admissionNumber || "",
        phone: student?.phone || "",
        email: student?.email || "",
        address: student?.address || "",
        guardianName: student?.guardianName || "",
        guardianPhone: student?.guardianPhone || "",
      },
      fee: {
        academicYear: feeDoc.academicYear,
        totalAmount: feeDoc.totalAmount,
        discountAmount: feeDoc.discountAmount,
        netPayable: feeDoc.netPayable,
        paidAmount: feeDoc.paidAmount,
        dueAmount: feeDoc.dueAmount,
        status: feeDoc.status,
      },
      installments: feeDoc.installments.map((inst: any) => ({
        number: inst.installmentNumber,
        dueDate: inst.dueDate,
        amount: inst.amount,
        status: inst.status,
        paidAmount: inst.paidAmount,
        paidDate: inst.paidDate || null,
      })),
      payments: feeDoc.payments.map((p: any) => ({
        receiptNumber: p.receiptNumber,
        amount: p.amount,
        paymentMode: p.paymentMode,
        transactionRef: p.transactionRef || "",
        paidDate: p.paidDate,
        notes: p.notes || "",
      })),
      generatedAt: new Date().toISOString(),
    };
  });
}
