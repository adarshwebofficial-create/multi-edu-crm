import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { StudentModel, BatchModel, AttendanceModel, StudentFeeModel, ExamModel, InstituteModel } from "./models";
import { withInstituteScope } from "./tenant";
import { ApiError } from "./errors";
import { ensureMongoConnected } from "./db";

// Helper: student ka own record nikalo (userId se)
export async function getOwnStudent(ctx: AuthenticatedContext) {
  await ensureMongoConnected();
  const student = await StudentModel.findOne(
    withInstituteScope(ctx, { userId: ctx.user._id })
  ).lean().exec();

  if (!student) {
    // Fallback: agar userId link nahi hai toh phone/email se try (legacy data)
    const byEmail = await StudentModel.findOne(
      withInstituteScope(ctx, { email: ctx.user.email.toLowerCase() })
    ).lean().exec();
    if (byEmail) return byEmail as any;
    throw ApiError.NotFound("Student profile not found for this account.");
  }
  return student as any;
}

export async function getPortalMe(ctx: AuthenticatedContext) {
  const student = await getOwnStudent(ctx);
  let batch: any = null;
  if (student.batchIds || student.batchId) {
    // batch-service uses studentIds array, try both
  }
  // Find batch where student is enrolled
  batch = await BatchModel.findOne(
    withInstituteScope(ctx, { studentIds: student._id })
  ).lean().exec();

  // Fee ledger
  const feeLedger = await StudentFeeModel.findOne(
    withInstituteScope(ctx, { studentId: student._id })
  ).lean().exec();

  // Attendance summary via attendance-service logic
  const attendanceDocs = await AttendanceModel.find(
    withInstituteScope(ctx, { "records.studentId": student._id })
  ).lean().exec();

  let presentDays = 0;
  let totalDays = 0;
  for (const att of attendanceDocs) {
    const rec = (att.records || []).find((r: any) => r.studentId.toString() === student._id.toString());
    if (rec) {
      totalDays++;
      if (rec.status === "present" || rec.status === "late") presentDays++;
    }
  }
  const attendancePercent = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 100;

  // Last exam result
  const exams = await ExamModel.find(
    withInstituteScope(ctx, { "results.studentId": student._id })
  ).sort({ examDate: -1 }).limit(5).lean().exec();

  let lastScore: number | null = null;
  let totalMarks: number | null = null;
  if (exams.length > 0) {
    const last = exams[0];
    const res: any = (last.results || []).find((r: any) => r.studentId.toString() === student._id.toString());
    if (res && !res.isAbsent) {
      lastScore = res.marksObtained;
      totalMarks = last.totalMarks;
    }
  }

  return {
    student: {
      id: student._id.toString(),
      admissionNumber: student.admissionNumber,
      fullName: `${student.firstName} ${student.lastName}`.trim(),
      firstName: student.firstName,
      lastName: student.lastName,
      phone: student.phone,
      email: student.email || ctx.user.email,
      photoUrl: student.photoUrl || student.avatar || student.avatarUrl || null,
      importedAccount: !!(student.importedAccount),
      instituteName: ctx.institute?.name || null,
      documents: (student.documents || []).map((d: any) => ({
        id: d.id || String(d._id),
        title: d.title || d.name || "Document",
        name: d.name || d.title || "Document",
        type: d.type || d.fileType || "other",
        fileUrl: d.fileUrl || d.url || "",
        url: d.url || d.fileUrl || "",
        fileSize: d.fileSize || "",
      })),
      batchName: batch ? batch.name : null,
      stream: student.stream || batch?.course || null,
      board: student.board || null,
    },
    batch: batch
      ? {
          id: batch._id.toString(),
          name: batch.name,
          course: batch.course,
          stream: batch.stream,
          subject: batch.subject,
          daysOfWeek: batch.daysOfWeek || [],
          timing: batch.timing || null,
        }
      : null,
    fees: feeLedger
      ? {
          totalAmount: feeLedger.netPayable,
          paidAmount: feeLedger.paidAmount,
          dueAmount: feeLedger.dueAmount,
          status: feeLedger.status,
          installments: feeLedger.installments || [],
        }
      : null,
    attendance: {
      percent: attendancePercent,
      totalDays,
      presentDays,
    },
    lastResult: lastScore !== null ? { marksObtained: lastScore, totalMarks } : null,
  };
}

export async function getPortalAttendance(ctx: AuthenticatedContext) {
  await ensureMongoConnected();
  const student = await getOwnStudent(ctx);
  const [batches, markedDocs] = await Promise.all([
    BatchModel.find(withInstituteScope(ctx, { studentIds: student._id })).select("_id name course subject").lean().exec(),
    AttendanceModel.find(withInstituteScope(ctx, { "records.studentId": student._id }))
      .populate("batchId", "name course subject")
      .sort({ date: 1 })
      .lean()
      .exec(),
  ]);
  const batchIds = batches.map((batch: any) => batch._id);
  const holidays = batchIds.length > 0
    ? await AttendanceModel.find(withInstituteScope(ctx, { batchId: { $in: batchIds }, dayType: "holiday" }))
        .populate("batchId", "name course subject")
        .sort({ date: 1 })
        .lean()
        .exec()
    : [];
  const docs = [...markedDocs, ...holidays].sort((a: any, b: any) => a.date.localeCompare(b.date));

  const history: Array<{ date: string; status: string; remarks?: string; holidayName?: string; batchId?: string; batchName?: string; course?: string; subject?: string }> = [];
  let present = 0;
  let absent = 0;
  let late = 0;
  let leave = 0;
  let holiday = 0;
  for (const doc of docs as any[]) {
    if (doc.dayType === "holiday") {
      holiday++;
      history.push({
        date: doc.date,
        status: "holiday",
        holidayName: doc.holidayName || "Holiday",
        batchId: doc.batchId?._id?.toString() || doc.batchId?.toString(),
        batchName: doc.batchId?.name || "Class",
        course: doc.batchId?.course || "",
        subject: doc.batchId?.subject || "",
      });
      continue;
    }
    const rec: any = (doc.records || []).find((r: any) => r.studentId.toString() === student._id.toString());
    if (rec) {
      history.push({
        date: doc.date,
        status: rec.status,
        remarks: rec.remarks,
        batchId: doc.batchId?._id?.toString() || doc.batchId?.toString(),
        batchName: doc.batchId?.name || "Class",
        course: doc.batchId?.course || "",
        subject: doc.batchId?.subject || "",
      });
      if (rec.status === "present") present++;
      else if (rec.status === "absent") absent++;
      else if (rec.status === "late") late++;
      else if (rec.status === "excused") leave++;
    }
  }
  const total = present + absent + late + leave;
  const pct = total > 0 ? Math.round(((present + late) / total) * 100) : 100;

  return { total, present, absent, late, leave, holiday, percent: pct, history };
}

export async function getPortalFees(ctx: AuthenticatedContext) {
  await ensureMongoConnected();
  const student = await getOwnStudent(ctx);
  const ledger = await StudentFeeModel.findOne(
    withInstituteScope(ctx, { studentId: student._id })
  ).populate("studentId", "firstName lastName admissionNumber").lean().exec();
  if (!ledger) return null;

  const institute = await InstituteModel.findById(ctx.institute._id).lean().exec() as any;

  return {
    id: ledger._id.toString(),
    totalAmount: ledger.netPayable,
    paidAmount: ledger.paidAmount,
    dueAmount: ledger.dueAmount,
    status: ledger.status,
    installments: (ledger.installments || []).map((inst: any) => ({
      installmentNumber: inst.installmentNumber,
      dueDate: new Date(inst.dueDate).toISOString(),
      amount: inst.amount,
      status: inst.status,
      paidAmount: inst.paidAmount || 0,
      paidDate: inst.paidDate ? new Date(inst.paidDate).toISOString() : null,
    })),
    payments: (ledger.payments || []).map((p: any) => ({
      receiptNumber: p.receiptNumber,
      amount: p.amount,
      paymentMode: p.paymentMode,
      paidDate: new Date(p.paidDate).toISOString(),
    })),
    institute: {
      name: institute?.name || "",
      logoUrl: institute?.logoUrl || "",
    },
  };
}

export async function getPortalResults(ctx: AuthenticatedContext) {
  await ensureMongoConnected();
  const student = await getOwnStudent(ctx);
  const exams = await ExamModel.find(
    withInstituteScope(ctx, { "results.studentId": student._id })
  ).populate("batchId", "name").sort({ examDate: -1 }).lean().exec();

  const results = exams.map((ex: any) => {
    const r = (ex.results || []).find((x: any) => x.studentId.toString() === student._id.toString());
    if (!r) return null;

    const examId = ex._id.toString();
    const title = ex.title;
    const subject = ex.subject;
    const examDate = new Date(ex.examDate).toISOString();

    const isResultVisible = ex.showResultsImmediately !== false || Boolean(ex.resultsPublished);
    if (!isResultVisible) {
      return { examId, title, subject, examDate, published: false };
    }

    const pct = ex.totalMarks > 0 ? Math.round((r.marksObtained / ex.totalMarks) * 100) : 0;
    return {
      examId,
      title,
      subject,
      examDate,
      published: true,
      totalMarks: ex.totalMarks,
      passingMarks: ex.passingMarks,
      marksObtained: r.marksObtained,
      isAbsent: !!r.isAbsent,
      percent: pct,
      status: r.isAbsent ? "absent" : r.marksObtained >= ex.passingMarks ? "pass" : "fail",
    };
  }).filter(Boolean);

  return results;
}
