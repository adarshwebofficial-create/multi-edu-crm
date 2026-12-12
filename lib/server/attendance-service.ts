import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { AttendanceModel, IAttendance, BatchModel, StudentModel } from "./models";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { logger } from "./logger";
import { ensureMongoConnected } from "./db";
import { AttendanceSaveInput } from "./validation";
import { triggerInstituteWhatsAppAlert } from "./whatsapp-alerts";

export interface PublicAttendance {
  id: string;
  batchId: string;
  date: string;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  records: Array<{
    studentId: string;
    studentName: string;
    studentPhotoUrl?: string | null;
    admissionNumber: string;
    status: string | null;
    remarks?: string;
  }>;
}

export async function getAttendanceByDate(
  ctx: AuthenticatedContext,
  batchId: string,
  date: string
): Promise<PublicAttendance> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(batchId)) {
    throw ApiError.NotFound("Batch not found.");
  }

  const batch = await BatchModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(batchId) })
  )
    .populate("studentIds", "firstName lastName admissionNumber phone photoUrl")
    .lean()
    .exec();

  if (!batch) {
    throw ApiError.NotFound("Batch not found.");
  }

  const existing = await AttendanceModel.findOne(
    withInstituteScope(ctx, {
      batchId: new mongoose.Types.ObjectId(batchId),
      date,
    })
  ).lean().exec();

  const recordMap = new Map<string, { status: string; remarks?: string }>();
  if (existing && Array.isArray(existing.records)) {
    existing.records.forEach((r: any) => {
      recordMap.set(r.studentId.toString(), {
        status: r.status,
        remarks: r.remarks,
      });
    });
  }

  const enrolledStudents = (batch.studentIds || []).map((s: any) => {
    const sid = s._id.toString();
    const saved = recordMap.get(sid);
    return {
      studentId: sid,
      studentName: `${s.firstName || ""} ${s.lastName || ""}`.trim(),
      studentPhotoUrl: s.photoUrl || null,
      admissionNumber: s.admissionNumber || "",
      status: saved ? saved.status : null,
      remarks: saved ? saved.remarks : "",
    };
  });

  let presentCount = 0;
  let absentCount = 0;
  let lateCount = 0;

  enrolledStudents.forEach(s => {
    if (s.status === "present") presentCount++;
    else if (s.status === "absent") absentCount++;
    else if (s.status === "late") lateCount++;
  });

  return {
    id: existing ? existing._id.toString() : "",
    batchId,
    date,
    totalStudents: enrolledStudents.length,
    presentCount,
    absentCount,
    lateCount,
    records: enrolledStudents,
  };
}

export async function saveBatchAttendance(
  ctx: AuthenticatedContext,
  input: AttendanceSaveInput
): Promise<PublicAttendance> {
  await ensureMongoConnected();

  const instituteId = resolveInstituteId(ctx);
  const userId = resolveUserId(ctx);

  // Verify batch exists and belongs to this institute
  const batch = await BatchModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(input.batchId) })
  ).lean().exec();

  if (!batch) {
    throw ApiError.NotFound("Batch not found.");
  }

  // Validate that all studentIds in records belong to this batch
  const batchStudentIds = new Set((batch.studentIds || []).map((id: any) => id.toString()));
  const invalidRecords = input.records.filter(r => !batchStudentIds.has(r.studentId));

  if (invalidRecords.length > 0) {
    const invalidIds = invalidRecords.map(r => r.studentId).join(", ");
    throw ApiError.BadRequest(
      `${invalidRecords.length} student(s) are not enrolled in this batch: ${invalidIds}`,
      { code: "E_STUDENTS_NOT_IN_BATCH" }
    );
  }

  const formattedRecords = input.records.map(r => ({
    studentId: new mongoose.Types.ObjectId(r.studentId),
    status: r.status,
    remarks: r.remarks || undefined,
  }));

  const doc = await AttendanceModel.findOneAndUpdate(
    withInstituteScope(ctx, {
      batchId: new mongoose.Types.ObjectId(input.batchId),
      date: input.date,
    }),
    {
      $set: {
        instituteId,
        batchId: new mongoose.Types.ObjectId(input.batchId),
        date: input.date,
        records: formattedRecords,
        markedBy: userId,
      },
    },
    { new: true, upsert: true, runValidators: true }
  ).lean().exec();

  // Fire-and-forget WhatsApp absent alerts for students marked absent
  const absentIds = formattedRecords
    .filter((r) => r.status === "absent")
    .map((r) => r.studentId);
  if (absentIds.length > 0) {
    const instIdStr = instituteId.toString();
    const instName = ctx.institute?.name || "Institute";
    const batchName = (batch as any).name || "Batch";
    void (async () => {
      const students = (await StudentModel.find({
        _id: { $in: absentIds },
        instituteId,
      })
        .select("firstName lastName phone guardianPhone")
        .lean()
        .exec()) as any[];
      for (const s of students) {
        const sName = `${s.firstName || ""} ${s.lastName || ""}`.trim() || "Student";
        const targetPhone = s.guardianPhone || s.phone;
        if (!targetPhone) continue;
        const msg =
          `Namaste! 🙏\n\n` +
          `*Absent Alert — ${instName}*\n` +
          `Student *${sName}* (${batchName}) aaj *${input.date}* ko class mein *Absent* hai.\n\n` +
          `Agar koi emergency ya leave hai toh please institute ko inform karein.`;
        await triggerInstituteWhatsAppAlert({
          instituteId: instIdStr,
          ruleKey: "absentAlert",
          phone: targetPhone,
          message: msg,
        });
      }
    })().catch(() => {});
  }

  return getAttendanceByDate(ctx, input.batchId, input.date);
}

export async function getStudentAttendanceHistory(
  ctx: AuthenticatedContext,
  studentId: string
): Promise<{ totalDays: number; presentDays: number; absentDays: number; percentage: number; history: any[] }> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw ApiError.NotFound("Student not found.");
  }

  const sObjectId = new mongoose.Types.ObjectId(studentId);

  const attendanceDocs = await AttendanceModel.find(
    withInstituteScope(ctx, {
      "records.studentId": sObjectId,
    })
  )
    .sort({ date: -1 })
    .limit(60)
    .lean()
    .exec();

  let presentDays = 0;
  let absentDays = 0;
  const history = [];

  for (const att of attendanceDocs) {
    const rec = (att.records || []).find((r: any) => r.studentId.toString() === studentId);
    if (rec) {
      if (rec.status === "present" || rec.status === "late") presentDays++;
      else if (rec.status === "absent") absentDays++;
      history.push({
        date: att.date,
        status: rec.status,
        remarks: rec.remarks,
      });
    }
  }

  const totalDays = history.length;
  const percentage = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 100;

  return {
    totalDays,
    presentDays,
    absentDays,
    percentage,
    history,
  };
}
