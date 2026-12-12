import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { ExamModel, IExam, BatchModel, StudentModel } from "./models";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { logger } from "./logger";
import { ensureMongoConnected } from "./db";
import { ExamCreateInput, ExamMarksSubmitInput } from "./validation";
import { triggerInstituteWhatsAppAlert } from "./whatsapp-alerts";

export interface PublicExam {
  id: string;
  batchId: string;
  batchName?: string;
  title: string;
  subject: string;
  examDate: string;
  totalMarks: number;
  passingMarks: number;
  averageMarks: number;
  highestMarks: number;
  passPercentage: number;
  totalAppeared: number;
  studentCount: number;
  results: Array<{
    studentId: string;
    studentName: string;
    admissionNumber: string;
    marksObtained: number;
    isAbsent: boolean;
    remarks?: string;
  }>;
  createdAt: string;
  resultsPublished?: boolean;
}

type LeanDoc = any;

function toPublicExam(doc: LeanDoc, studentCount?: number): PublicExam {
  type ResultRow = { studentId: string; studentName: string; admissionNumber: string; marksObtained: number; isAbsent: boolean; remarks?: string };
  const results: ResultRow[] = ((doc.results as LeanDoc[]) || []).map((r) => {
    const s = r.studentId && typeof r.studentId === "object" ? (r.studentId as LeanDoc) : null;
    return {
      studentId:       s ? String(s._id) : (r.studentId ? String(r.studentId) : ""),
      studentName:     s ? `${s.firstName ?? ""} ${s.lastName ?? ""}`.trim() : "Student",
      admissionNumber: s ? String(s.admissionNumber ?? "") : "",
      marksObtained:   (r.marksObtained as number) ?? 0,
      isAbsent:        Boolean(r.isAbsent),
      remarks:         (r.remarks as string | undefined) ?? "",
    };
  });

  const appeared = results.filter((r) => !r.isAbsent);
  let totalScore   = 0;
  let highestScore = 0;
  let passCount    = 0;
  const passingMarks = (doc.passingMarks as number) || 0;

  appeared.forEach((r) => {
    totalScore += r.marksObtained;
    if (r.marksObtained > highestScore) highestScore = r.marksObtained;
    if (r.marksObtained >= passingMarks) passCount++;
  });

  const avg     = appeared.length > 0 ? Math.round(totalScore / appeared.length) : 0;
  const passPct = appeared.length > 0 ? Math.round((passCount / appeared.length) * 100) : 0;
  const batchRaw = doc.batchId && typeof doc.batchId === "object" ? (doc.batchId as LeanDoc) : null;

  return {
    id:             String(doc._id),
    batchId:        batchRaw ? String(batchRaw._id) : (doc.batchId ? String(doc.batchId) : ""),
    batchName:      batchRaw ? (batchRaw.name as string | undefined) : undefined,
    title:          doc.title       as string,
    subject:        doc.subject     as string,
    examDate:       new Date(doc.examDate  as string).toISOString(),
    totalMarks:     doc.totalMarks  as number,
    passingMarks,
    averageMarks:   avg,
    highestMarks:   highestScore,
    passPercentage: passPct,
    totalAppeared:  appeared.length,
    studentCount:   studentCount ?? results.length,
    results,
    createdAt: new Date(doc.createdAt as string).toISOString(),
    resultsPublished: Boolean((doc as any).resultsPublished),
  };
}

export async function listExams(
  ctx: AuthenticatedContext,
  batchId?: string
): Promise<PublicExam[]> {
  await ensureMongoConnected();

  const filter: Record<string, unknown> = {};
  if (batchId && mongoose.Types.ObjectId.isValid(batchId)) {
    filter.batchId = new mongoose.Types.ObjectId(batchId);
  }

  const docs = await ExamModel.find(withInstituteScope(ctx, filter))
    .populate("batchId", "name code")
    .sort({ examDate: -1 })
    .lean()
    .exec();

  // Fetch current student counts from batches
  const batchIds = docs.map((d: LeanDoc) => {
    const bRaw = d.batchId && typeof d.batchId === "object" ? (d.batchId as LeanDoc)._id : d.batchId;
    return bRaw;
  }).filter(Boolean);
  const batches = await BatchModel.find({ _id: { $in: batchIds } }).select("studentIds").lean().exec();
  const batchCountMap = new Map(
    (batches as LeanDoc[]).map((b) => [b._id.toString(), (b.studentIds?.length ?? 0) as number])
  );

  return docs.map((doc: LeanDoc) => {
    const bRaw = doc.batchId && typeof doc.batchId === "object" ? (doc.batchId as LeanDoc)._id : doc.batchId;
    const sc = bRaw ? (batchCountMap.get(bRaw.toString()) ?? (doc.results?.length ?? 0)) : (doc.results?.length ?? 0);
    return toPublicExam(doc, sc);
  });
}

export async function getExam(
  ctx: AuthenticatedContext,
  examId: string
): Promise<PublicExam> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(examId)) {
    throw ApiError.NotFound("Exam not found.");
  }

  const doc = await ExamModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(examId) })
  )
    .populate("batchId", "name code")
    .populate("results.studentId", "firstName lastName admissionNumber")
    .lean()
    .exec();

  if (!doc) {
    throw ApiError.NotFound("Exam not found.");
  }

  return toPublicExam(doc);
}

export async function createExam(
  ctx: AuthenticatedContext,
  input: ExamCreateInput
): Promise<PublicExam> {
  await ensureMongoConnected();

  const instituteId = resolveInstituteId(ctx);
  const userId = resolveUserId(ctx);

  const batch = await BatchModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(input.batchId) })
  ).lean().exec();

  if (!batch) {
    throw ApiError.NotFound("Batch not found.");
  }

  // Auto-populate results template with batch's enrolled students
  const initialResults = (batch.studentIds || []).map((sid: any) => ({
    studentId: sid,
    marksObtained: 0,
    isAbsent: false,
  }));

  const exam = await ExamModel.create({
    instituteId,
    batchId: new mongoose.Types.ObjectId(input.batchId),
    title: input.title,
    subject: input.subject,
    examDate: input.examDate || new Date(),
    totalMarks: input.totalMarks,
    passingMarks: input.passingMarks,
    results: initialResults,
    createdBy: userId,
    updatedBy: userId,
  });

  return getExam(ctx, exam._id.toString());
}

export async function submitExamMarks(
  ctx: AuthenticatedContext,
  examId: string,
  input: ExamMarksSubmitInput
): Promise<PublicExam> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(examId)) {
    throw ApiError.NotFound("Exam not found.");
  }

  // Fetch exam to validate marks against totalMarks
  const exam = await ExamModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(examId) })
  ).lean().exec();

  if (!exam) {
    throw ApiError.NotFound("Exam not found.");
  }

  // Validate each student's marks against totalMarks
  for (const r of input.results) {
    if (!r.isAbsent && (r.marksObtained < 0 || r.marksObtained > exam.totalMarks)) {
      throw ApiError.BadRequest(
        `Marks for student must be between 0 and ${exam.totalMarks}. Got ${r.marksObtained}.`,
        { code: "E_INVALID_MARKS" }
      );
    }
  }

  const formattedResults = input.results.map(r => ({
    studentId: new mongoose.Types.ObjectId(r.studentId),
    marksObtained: r.marksObtained,
    isAbsent: !!r.isAbsent,
    remarks: r.remarks || undefined,
  }));

  const updated = await ExamModel.findOneAndUpdate(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(examId) }),
    {
      $set: {
        results: formattedResults,
        updatedBy: resolveUserId(ctx),
      },
    },
    { new: true }
  ).lean().exec();

  if (!updated) {
    throw ApiError.NotFound("Exam not found.");
  }

  // Fire-and-forget WhatsApp result alerts for students
  if (formattedResults.length > 0) {
    const instIdStr = ctx.institute._id.toString();
    const instName = ctx.institute?.name || "Institute";
    const examTitle = (exam as any).title || "Test";
    const totalMarks = Number((exam as any).totalMarks || 100);
    const passingMarks = Number((exam as any).passingMarks || 0);
    void (async () => {
      const studentIds = formattedResults.map((r) => r.studentId);
      const students = (await StudentModel.find({
        _id: { $in: studentIds },
        instituteId: ctx.institute._id,
      })
        .select("_id firstName lastName phone guardianPhone")
        .lean()
        .exec()) as any[];
      const studentMap = new Map(students.map((s) => [String(s._id), s]));

      for (const r of formattedResults) {
        const s = studentMap.get(String(r.studentId));
        if (!s) continue;
        const targetPhone = s.guardianPhone || s.phone;
        if (!targetPhone) continue;
        const sName = `${s.firstName || ""} ${s.lastName || ""}`.trim() || "Student";
        const pct = totalMarks > 0 ? Math.round((r.marksObtained / totalMarks) * 100) : 0;
        const statusText = r.isAbsent
          ? "Absent"
          : passingMarks > 0 && r.marksObtained < passingMarks
          ? "Needs Improvement"
          : "Passed";
        const msg = r.isAbsent
          ? `Namaste! 🙏\n\n*Test Result Update — ${instName}*\nStudent: *${sName}*\nTest: *${examTitle}*\nStatus: *Absent*\n\nPlease contact the institute for re-test details.`
          : `Namaste! 🙏\n\n*Test Result Published — ${instName}*\nStudent: *${sName}*\nTest: *${examTitle}*\nMarks: *${r.marksObtained} / ${totalMarks}* (${pct}%)\nResult: *${statusText}*`;

        await triggerInstituteWhatsAppAlert({
          instituteId: instIdStr,
          ruleKey: "resultAlert",
          phone: targetPhone,
          message: msg,
        });
      }
    })().catch(() => {});
  }

  return getExam(ctx, examId);
}

export async function deleteExam(
  ctx: AuthenticatedContext,
  examId: string
): Promise<void> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(examId)) {
    throw ApiError.NotFound("Exam not found.");
  }

  const res = await ExamModel.findOneAndDelete(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(examId) })
  ).exec();

  if (!res) {
    throw ApiError.NotFound("Exam not found.");
  }
}
