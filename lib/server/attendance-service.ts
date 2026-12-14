import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { AttendanceModel, BatchModel, StudentModel } from "./models";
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
  dayType: "class" | "holiday";
  holidayName?: string;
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
    dayType: existing?.dayType === "holiday" ? "holiday" : "class",
    holidayName: existing?.holidayName,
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
        dayType: "class",
        markedBy: userId,
      },
      $unset: { holidayName: 1 },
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
): Promise<{ totalDays: number; presentDays: number; absentDays: number; lateDays: number; leaveDays: number; holidayDays: number; percentage: number; history: any[] }> {
  await ensureMongoConnected();

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw ApiError.NotFound("Student not found.");
  }

  const student = await StudentModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(studentId) })
  ).select("_id").lean().exec();
  if (!student) throw ApiError.NotFound("Student not found.");
  const sObjectId = new mongoose.Types.ObjectId(studentId);

  const [studentBatches, attendanceDocs] = await Promise.all([
    BatchModel.find(withInstituteScope(ctx, { studentIds: sObjectId })).select("_id").lean().exec(),
    AttendanceModel.find(withInstituteScope(ctx, { "records.studentId": sObjectId }))
      .populate("batchId", "name course subject")
      .sort({ date: -1 })
      .lean()
      .exec(),
  ]);
  const batchIds = studentBatches.map((batch: any) => batch._id);
  const holidayDocs = batchIds.length > 0
    ? await AttendanceModel.find(withInstituteScope(ctx, {
        batchId: { $in: batchIds },
        dayType: "holiday",
      }))
        .populate("batchId", "name course subject")
        .sort({ date: -1 })
        .lean()
        .exec()
    : [];
  const mergedDocs = [...attendanceDocs, ...holidayDocs].sort((a: any, b: any) => b.date.localeCompare(a.date));

  let presentDays = 0;
  let absentDays = 0;
  let lateDays = 0;
  let leaveDays = 0;
  let holidayDays = 0;
  const history = [];

  for (const att of mergedDocs as any[]) {
    const rec = (att.records || []).find((r: any) => r.studentId.toString() === studentId);
    if (att.dayType === "holiday") {
      holidayDays++;
      history.push({
        date: att.date,
        status: "holiday",
        holidayName: att.holidayName || "Holiday",
        batchId: att.batchId?._id?.toString() || att.batchId?.toString(),
        batchName: att.batchId?.name || "Class",
        course: att.batchId?.course || "",
        subject: att.batchId?.subject || "",
      });
    } else if (rec) {
      if (rec.status === "present") presentDays++;
      else if (rec.status === "absent") absentDays++;
      else if (rec.status === "excused") leaveDays++;
      if (rec.status === "late") lateDays++;
      history.push({
        date: att.date,
        status: rec.status,
        remarks: rec.remarks,
        batchId: att.batchId?._id?.toString() || att.batchId?.toString(),
        batchName: att.batchId?.name || "Class",
        course: att.batchId?.course || "",
        subject: att.batchId?.subject || "",
      });
    }
  }

  const totalDays = presentDays + absentDays + lateDays + leaveDays;
  const percentage = totalDays > 0 ? Math.round(((presentDays + lateDays) / totalDays) * 100) : 100;

  return {
    totalDays,
    presentDays,
    absentDays,
    lateDays,
    leaveDays,
    holidayDays,
    percentage,
    history,
  };
}

export async function getInstituteAttendanceCalendar(ctx: AuthenticatedContext, month: string) {
  await ensureMongoConnected();
  if (!/^\d{4}-\d{2}$/.test(month)) throw ApiError.BadRequest("Month must be YYYY-MM.");
  const [year, monthNumber] = month.split("-").map(Number);
  if (monthNumber < 1 || monthNumber > 12) throw ApiError.BadRequest("Invalid month.");
  const monthStart = `${month}-01`;
  const nextMonth = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 10);
  const docs = await AttendanceModel.find(withInstituteScope(ctx, {
    date: { $gte: monthStart, $lt: nextMonth },
  }))
    .populate("batchId", "name course subject")
    .populate("records.studentId", "firstName lastName admissionNumber")
    .populate("markedBy", "name")
    .sort({ date: 1, batchId: 1 })
    .lean()
    .exec() as any[];

  const days = new Map<string, any>();
  for (const doc of docs) {
    const batch = doc.batchId as any;
    if (!batch?._id) continue;
    const records = (doc.records || []).map((record: any) => ({
      studentId: record.studentId?._id?.toString() || record.studentId?.toString(),
      studentName: `${record.studentId?.firstName || ""} ${record.studentId?.lastName || ""}`.trim() || "Student",
      admissionNumber: record.studentId?.admissionNumber || "",
      status: record.status,
      remarks: record.remarks || "",
    }));
    const presentCount = records.filter((record: any) => record.status === "present").length;
    const lateCount = records.filter((record: any) => record.status === "late").length;
    const absentCount = records.filter((record: any) => record.status === "absent").length;
    const leaveCount = records.filter((record: any) => record.status === "excused").length;
    const isHoliday = doc.dayType === "holiday";
    const denominator = presentCount + lateCount + absentCount + leaveCount;
    const session = {
      id: doc._id.toString(),
      batchId: batch._id.toString(),
      batchName: batch.name,
      course: batch.course,
      subject: batch.subject || "",
      dayType: isHoliday ? "holiday" : "class",
      holidayName: doc.holidayName || "",
      markedBy: doc.markedBy?.name || "Staff",
      totalStudents: records.length,
      presentCount,
      lateCount,
      absentCount,
      leaveCount,
      percentage: denominator > 0 ? Math.round(((presentCount + lateCount) / denominator) * 100) : 0,
      records,
    };
    if (!days.has(doc.date)) days.set(doc.date, []);
    days.get(doc.date).push(session);
  }
  return {
    month,
    days: Array.from(days.entries()).map(([date, sessions]) => ({ date, sessions })),
  };
}

export async function saveBatchHoliday(ctx: AuthenticatedContext, input: { batchId: string; date: string; name: string }) {
  await ensureMongoConnected();
  if (!mongoose.Types.ObjectId.isValid(input.batchId)) throw ApiError.NotFound("Batch not found.");
  const batchId = new mongoose.Types.ObjectId(input.batchId);
  const batch = await BatchModel.findOne(withInstituteScope(ctx, { _id: batchId })).select("_id").lean().exec();
  if (!batch) throw ApiError.NotFound("Batch not found.");
  const existing = await AttendanceModel.findOne(withInstituteScope(ctx, { batchId, date: input.date })).select("records dayType").lean().exec();
  if (existing?.dayType !== "holiday" && existing?.records?.length) {
    throw ApiError.Conflict("Attendance is already marked for this batch and date. Clear the attendance before marking a holiday.");
  }
  await AttendanceModel.findOneAndUpdate(
    withInstituteScope(ctx, { batchId, date: input.date }),
    {
      $set: {
        instituteId: resolveInstituteId(ctx),
        batchId,
        date: input.date,
        dayType: "holiday",
        holidayName: input.name.trim(),
        records: [],
        markedBy: resolveUserId(ctx),
      },
    },
    { upsert: true, new: true, runValidators: true }
  ).exec();
  return { batchId: input.batchId, date: input.date, dayType: "holiday", holidayName: input.name.trim() };
}

export async function clearBatchHoliday(ctx: AuthenticatedContext, input: { batchId: string; date: string }) {
  await ensureMongoConnected();
  if (!mongoose.Types.ObjectId.isValid(input.batchId)) throw ApiError.NotFound("Batch not found.");
  const batchId = new mongoose.Types.ObjectId(input.batchId);
  const batch = await BatchModel.findOne(withInstituteScope(ctx, { _id: batchId })).select("_id").lean().exec();
  if (!batch) throw ApiError.NotFound("Batch not found.");
  const result = await AttendanceModel.deleteOne(withInstituteScope(ctx, {
    batchId,
    date: input.date,
    dayType: "holiday",
  })).exec();
  if (result.deletedCount === 0) throw ApiError.NotFound("No holiday is recorded for this batch and date.");
  return { batchId: input.batchId, date: input.date, dayType: "class" };
}
