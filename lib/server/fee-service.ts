import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { StudentFeeModel, IStudentFee, StudentModel, IFeePayment } from "./models";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { logger } from "./logger";
import { ensureMongoConnected } from "./db";
import { FeeAssignInput, FeePaymentInput, FeeListQuery } from "./validation";
import { auditCreate, auditUpdate } from "./audit";
import { createNotification, createNotificationsForInstituteStaff } from "./notification-service";
import { triggerInstituteWhatsAppAlert } from "./whatsapp-alerts";

export interface PublicStudentFee {
  id: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  phone: string;
  batchId: string | null;
  academicYear: string;
  totalAmount: number;
  discountAmount: number;
  netPayable: number;
  paidAmount: number;
  dueAmount: number;
  status: string;
  installments: Array<{
    installmentNumber: number;
    dueDate: string;
    amount: number;
    status: string;
    paidAmount: number;
    paidDate?: string | null;
  }>;
  payments: Array<{
    id: string;
    receiptNumber: string;
    amount: number;
    paymentMode: string;
    transactionRef?: string | null;
    paidDate: string;
    notes?: string | null;
  }>;
  createdAt: string;
  updatedAt: string;
}

/** Lean Mongoose document */
type LeanDoc = any;

function toPublicFee(doc: LeanDoc): PublicStudentFee {
  const student = doc.studentId && typeof doc.studentId === "object" ? (doc.studentId as LeanDoc) : null;
  const sName = student ? `${student.firstName ?? ""} ${student.lastName ?? ""}`.trim() : "Student";
  const admNo = student ? String(student.admissionNumber ?? "") : "";
  const phone = student ? String(student.phone ?? "") : "";

  return {
    id: String(doc._id),
    studentId: student ? String(student._id) : (doc.studentId ? String(doc.studentId) : ""),
    studentName: sName,
    admissionNumber: admNo,
    phone,
    batchId: doc.batchId ? String(doc.batchId) : null,
    academicYear: doc.academicYear as string,
    totalAmount: doc.totalAmount as number,
    discountAmount: doc.discountAmount as number,
    netPayable: doc.netPayable as number,
    paidAmount: doc.paidAmount as number,
    dueAmount: doc.dueAmount as number,
    status: doc.status as string,
    installments: ((doc.installments as LeanDoc[]) || []).map((inst) => ({
      installmentNumber: inst.installmentNumber as number,
      dueDate: new Date(inst.dueDate as string).toISOString(),
      amount: inst.amount as number,
      status: inst.status as string,
      paidAmount: (inst.paidAmount as number) || 0,
      paidDate: inst.paidDate ? new Date(inst.paidDate as string).toISOString() : null,
    })),
    payments: ((doc.payments as LeanDoc[]) || []).map((p) => ({
      id: p._id ? String(p._id) : (p.receiptNumber as string),
      receiptNumber: p.receiptNumber as string,
      amount: p.amount as number,
      paymentMode: p.paymentMode as string,
      transactionRef: (p.transactionRef as string | null | undefined) ?? null,
      paidDate: new Date(p.paidDate as string).toISOString(),
      notes: (p.notes as string | null | undefined) ?? null,
    })),
    createdAt: new Date(doc.createdAt as string).toISOString(),
    updatedAt: new Date(doc.updatedAt as string).toISOString(),
  };
}

export async function listFees(
  ctx: AuthenticatedContext,
  query: FeeListQuery
): Promise<{ data: PublicStudentFee[]; total: number; summary: { totalBilled: number; totalCollected: number; totalDue: number; defaultersCount: number } }> {
  await ensureMongoConnected();

  const filter: Record<string, unknown> = {};
  if (query.status) {
    filter.status = query.status;
  }
  if (query.defaultersOnly) {
    filter.dueAmount = { $gt: 0 };
    filter.status = { $in: ["overdue", "partial", "unpaid"] };
  }

  const scopedFilter = withInstituteScope(ctx, filter);

  const [total, docs, aggregateStats] = await Promise.all([
    StudentFeeModel.countDocuments(scopedFilter),
    StudentFeeModel.find(scopedFilter)
      .populate("studentId", "firstName lastName phone admissionNumber stream")
      .sort({ updatedAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean()
      .exec(),
    StudentFeeModel.aggregate([
      { $match: withInstituteScope(ctx, {}) },
      {
        $group: {
          _id: null,
          totalBilled: { $sum: "$netPayable" },
          totalCollected: { $sum: "$paidAmount" },
          totalDue: { $sum: "$dueAmount" },
          defaultersCount: {
            $sum: {
              $cond: [{ $gt: ["$dueAmount", 0] }, 1, 0],
            },
          },
        },
      },
    ]),
  ]);

  const summary = aggregateStats[0] || {
    totalBilled: 0,
    totalCollected: 0,
    totalDue: 0,
    defaultersCount: 0,
  };

  return {
    data: docs.map(toPublicFee),
    total,
    summary,
  };
}

export async function getStudentFeeLedger(
  ctx: AuthenticatedContext,
  studentId: string
): Promise<PublicStudentFee | null> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw ApiError.NotFound("Student not found.");
  }

  const feeDoc = await StudentFeeModel.findOne(
    withInstituteScope(ctx, { studentId: new mongoose.Types.ObjectId(studentId) })
  )
    .populate("studentId", "firstName lastName phone admissionNumber stream")
    .lean()
    .exec();

  if (!feeDoc) return null;
  return toPublicFee(feeDoc);
}

export async function assignFeePlan(
  ctx: AuthenticatedContext,
  input: FeeAssignInput
): Promise<PublicStudentFee> {
  await ensureMongoConnected();

  const instituteId = resolveInstituteId(ctx);
  const userId = resolveUserId(ctx);
  const netPayable = Math.max(0, input.totalAmount - (input.discountAmount || 0));

  const count = input.installmentsCount || 1;
  const instAmount = Math.round(netPayable / count);
  const startDate = input.firstDueDate ? new Date(input.firstDueDate) : new Date();

  const installments = [];
  for (let i = 1; i <= count; i++) {
    const d = new Date(startDate);
    d.setMonth(d.getMonth() + (i - 1));
    installments.push({
      installmentNumber: i,
      dueDate: d,
      amount: i === count ? netPayable - instAmount * (count - 1) : instAmount,
      status: "unpaid" as const,
      paidAmount: 0,
    });
  }

  const doc = await StudentFeeModel.findOneAndUpdate(
    withInstituteScope(ctx, { studentId: new mongoose.Types.ObjectId(input.studentId) }),
    {
      $set: {
        instituteId,
        studentId: new mongoose.Types.ObjectId(input.studentId),
        batchId: input.batchId ? new mongoose.Types.ObjectId(input.batchId) : undefined,
        academicYear: input.academicYear || "2025-2026",
        totalAmount: input.totalAmount,
        discountAmount: input.discountAmount || 0,
        netPayable,
        dueAmount: netPayable,
        status: "unpaid",
        installments,
        updatedBy: userId,
      },
      $setOnInsert: {
        paidAmount: 0,
        payments: [],
        createdBy: userId,
      },
    },
    { new: true, upsert: true, runValidators: true }
  )
    .populate("studentId", "firstName lastName phone admissionNumber")
    .lean()
    .exec();

  auditCreate(ctx, "fee", (doc as any)._id?.toString() || "", `Fee plan for student`, {
    studentId: input.studentId,
    totalAmount: input.totalAmount,
    netPayable,
  }).catch(() => {});

  return toPublicFee(doc);
}

export async function recordPayment(
  ctx: AuthenticatedContext,
  input: FeePaymentInput
): Promise<PublicStudentFee> {
  await ensureMongoConnected();

  const feeDoc = await StudentFeeModel.findOne(
    withInstituteScope(ctx, { studentId: new mongoose.Types.ObjectId(input.studentId) })
  );

  if (!feeDoc) {
    throw ApiError.NotFound("No fee record found for this student. Please assign a fee plan first.");
  }

  // Overpayment validation
  if (input.amount <= 0) {
    throw ApiError.BadRequest("Payment amount must be greater than zero.");
  }
  if (input.amount > feeDoc.dueAmount) {
    throw ApiError.BadRequest(
      `Payment amount (₹${input.amount}) exceeds due amount (₹${feeDoc.dueAmount}).`,
      { code: "E_OVERPAYMENT" }
    );
  }

  const receiptCount = (feeDoc.payments?.length || 0) + 1;
  const receiptNumber = `REC-${String(receiptCount).padStart(4, "0")}`;

  const payment: any = {
    receiptNumber,
    amount: input.amount,
    paymentMode: input.paymentMode,
    transactionRef: input.transactionRef || undefined,
    paidDate: input.paidDate ? new Date(input.paidDate) : new Date(),
    collectedBy: resolveUserId(ctx),
    notes: input.notes || undefined,
  };

  // Use atomic $inc to prevent race conditions on concurrent payments
  const newPaidAmount = feeDoc.paidAmount + input.amount;
  const newDueAmount = Math.max(0, feeDoc.netPayable - newPaidAmount);
  let newStatus = feeDoc.status;
  if (newDueAmount === 0) newStatus = "paid";
  else if (newPaidAmount > 0) newStatus = "partial";

  // Build installment updates using the INCREMENTAL amount, not cumulative
  const installmentUpdates: Record<string, any> = {};
  let remainingPayment = input.amount;

  // Find first unpaid/partial installment and allocate
  for (const inst of feeDoc.installments) {
    if (remainingPayment <= 0) break;
    const instDue = inst.amount - (inst.paidAmount || 0);
    if (instDue <= 0) continue; // Already fully paid

    const allocToThis = Math.min(remainingPayment, instDue);
    const newInstPaid = (inst.paidAmount || 0) + allocToThis;
    const newInstStatus = newInstPaid >= inst.amount ? "paid" : "partial";

    installmentUpdates[`installments.$[elem${inst.installmentNumber}].paidAmount`] = newInstPaid;
    installmentUpdates[`installments.$[elem${inst.installmentNumber}].status`] = newInstStatus;
    if (newInstStatus === "paid") {
      installmentUpdates[`installments.$[elem${inst.installmentNumber}].paidDate`] =
        input.paidDate ? new Date(input.paidDate) : new Date();
    }
    remainingPayment -= allocToThis;
  }

  // Mark remaining overdue installments
  for (const inst of feeDoc.installments) {
    const instDue = inst.amount - (inst.paidAmount || 0);
    if (instDue > 0 && !installmentUpdates[`installments.$[elem${inst.installmentNumber}].status`]) {
      if (new Date(inst.dueDate) < new Date()) {
        installmentUpdates[`installments.$[elem${inst.installmentNumber}].status`] = "overdue";
      }
    }
  }

  // Build arrayFilters only for installments that are actually referenced in
  // the update map. MongoDB rejects array filters that have no corresponding
  // positional operator in the $set, so we derive the set from the update keys.
  const referencedElems = new Set<number>();
  for (const key of Object.keys(installmentUpdates)) {
    // Key format: "installments.$[elemN].field" — extract N
    const match = key.match(/\$\[elem(\d+)\]/);
    if (match) referencedElems.add(Number(match[1]));
  }
  const arrayFilters = Array.from(referencedElems).map((n) => ({
    [`elem${n}.installmentNumber`]: n,
  }));

  // Atomic update — prevents lost updates from concurrent payments
  const updated = await StudentFeeModel.findOneAndUpdate(
    withInstituteScope(ctx, { _id: feeDoc._id }),
    {
      $inc: { paidAmount: input.amount },
      $set: {
        dueAmount: newDueAmount,
        status: newStatus,
        updatedBy: resolveUserId(ctx),
        ...installmentUpdates,
      },
      $push: { payments: payment as any },
    },
    { new: true, arrayFilters }
  )
    .populate("studentId", "firstName lastName phone admissionNumber stream")
    .lean()
    .exec();

  if (!updated) {
    throw ApiError.NotFound("Fee record not found after update.");
  }

  auditCreate(ctx, "fee", feeDoc._id.toString(), `Fee payment #${receiptNumber}`, {
    amount: input.amount,
    paymentMode: input.paymentMode,
    receiptNumber,
  }).catch(() => {});

  // Fire-and-forget notifications: notify the student and institute staff
  // without ever blocking or breaking the payment response.
  void (async () => {
    const s = await StudentModel.findById(input.studentId).lean().exec();
    if (!s) return;
    const sName = `${s.firstName ?? ""} ${s.lastName ?? ""}`.trim();
    if (s.userId) {
      await createNotification({
        instituteId: feeDoc.instituteId,
        recipientUserId: s.userId,
        type: "payment_received",
        title: "Payment Received",
        message: `Payment of ₹${input.amount} received for fee. Remaining: ₹${newDueAmount}`,
        link: "/portal?tab=fees",
        severity: "success",
      }).catch(() => {});
    }
    await createNotificationsForInstituteStaff(feeDoc.instituteId, {
      type: "fee_payment_received",
      title: "Fee Payment Recorded",
      message: `${sName} paid ₹${input.amount}`,
      link: "/fees",
      severity: "info",
    }).catch(() => {});

    const targetPhone = (s as any).guardianPhone || (s as any).phone;
    if (targetPhone) {
      const instName = ctx.institute?.name || "Institute";
      const receiptMsg =
        `Namaste! 🙏\n\n` +
        `*Fee Payment Receipt — ${instName}*\n` +
        `Student: *${sName}*\n` +
        `Receipt No: *${receiptNumber}*\n` +
        `Amount Paid: *₹${Number(input.amount).toLocaleString("en-IN")}*\n` +
        `Remaining Due: *₹${Number(newDueAmount).toLocaleString("en-IN")}*\n\n` +
        `Thank you for your payment!`;
      await triggerInstituteWhatsAppAlert({
        instituteId: feeDoc.instituteId.toString(),
        ruleKey: "feeReceiptAlert",
        phone: targetPhone,
        message: receiptMsg,
      });
    }
  })().catch(() => {});

  return toPublicFee(updated);
}
