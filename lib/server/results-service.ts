import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { ExamModel, StudentModel } from "./models";
import { withInstituteScope } from "./tenant";
import { ensureMongoConnected } from "./db";

export interface ExamResultRow {
  studentId: string;
  studentName: string;
  marksObtained: number;
  isAbsent: boolean;
  percent: number | null;
  passed: boolean;
}

export interface ExamSummary {
  examId: string;
  examTitle: string;
  subject: string;
  batchId: string;
  batchName: string;
  examDate: string;
  totalMarks: number;
  passingMarks: number;
  results: ExamResultRow[];
}

export interface ResultsSummary {
  totalExams: number;
  totalStudentsAssessed: number;
  averageScore: number;
  passRate: number;
}

export interface ResultsData {
  exams: ExamSummary[];
  summary: ResultsSummary;
}

type LeanDoc = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export async function getResults(
  ctx: AuthenticatedContext,
  batchId?: string
): Promise<ResultsData> {
  await ensureMongoConnected();

  const examFilter: Record<string, unknown> = {};
  if (batchId && mongoose.Types.ObjectId.isValid(batchId)) {
    examFilter.batchId = new mongoose.Types.ObjectId(batchId);
  }

  const examDocs = await ExamModel.find(withInstituteScope(ctx, examFilter))
    .populate("batchId", "name")
    .sort({ examDate: -1 })
    .limit(200)
    .lean()
    .exec();

  const studentDocs = await StudentModel.find(withInstituteScope(ctx, {}))
    .select("_id firstName lastName")
    .lean()
    .exec();

  const studentMap = new Map<string, string>();
  for (const s of studentDocs as LeanDoc[]) {
    const fullName = `${s.firstName ?? ""} ${s.lastName ?? ""}`.trim() || "Student";
    studentMap.set(String(s._id), fullName);
  }

  const exams: ExamSummary[] = (examDocs as LeanDoc[]).map((doc) => {
    const batchRaw =
      doc.batchId && typeof doc.batchId === "object" ? doc.batchId : null;

    const results: ExamResultRow[] = ((doc.results as LeanDoc[]) || []).map(
      (r) => {
        const sid = String(r.studentId);
        const marksObtained = (r.marksObtained as number) ?? 0;
        const isAbsent = Boolean(r.isAbsent);
        const percent =
          isAbsent || doc.totalMarks === 0
            ? null
            : Math.round((marksObtained / (doc.totalMarks as number)) * 100);
        const passed = !isAbsent && marksObtained >= (doc.passingMarks as number);

        return {
          studentId: sid,
          studentName: studentMap.get(sid) ?? "Student",
          marksObtained,
          isAbsent,
          percent,
          passed,
        };
      }
    );

    return {
      examId: String(doc._id),
      examTitle: doc.title as string,
      subject: doc.subject as string,
      batchId: batchRaw ? String(batchRaw._id) : String(doc.batchId ?? ""),
      batchName: batchRaw ? String(batchRaw.name ?? "") : "",
      examDate: new Date(doc.examDate as string).toISOString(),
      totalMarks: doc.totalMarks as number,
      passingMarks: doc.passingMarks as number,
      results,
    };
  });

  // Compute summary across all exams
  const allNonAbsent = exams.flatMap((e) =>
    e.results.filter((r) => !r.isAbsent)
  );
  const uniqueStudentIds = new Set(allNonAbsent.map((r) => r.studentId));
  const totalStudentsAssessed = uniqueStudentIds.size;

  const percents = allNonAbsent
    .map((r) => r.percent)
    .filter((p): p is number => p !== null);
  const averageScore =
    percents.length > 0
      ? parseFloat((percents.reduce((a, b) => a + b, 0) / percents.length).toFixed(1))
      : 0;

  const passedCount = allNonAbsent.filter((r) => r.passed).length;
  const passRate =
    allNonAbsent.length > 0
      ? parseFloat(((passedCount / allNonAbsent.length) * 100).toFixed(1))
      : 0;

  return {
    exams,
    summary: {
      totalExams: exams.length,
      totalStudentsAssessed,
      averageScore,
      passRate,
    },
  };
}
