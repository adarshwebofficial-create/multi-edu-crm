import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { AttendanceModel, BatchModel, StudentModel, InstituteModel } from "@/lib/server/models";
import { withInstituteScope } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";

const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "super_admin"];

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to print attendance.");
    }

    const url = new URL(req.url);
    const batchId = url.searchParams.get("batchId");
    const fromDate = url.searchParams.get("fromDate");
    const toDate = url.searchParams.get("toDate");

    if (!batchId) throw ApiError.BadRequest("batchId is required.");
    if (!fromDate || !toDate) throw ApiError.BadRequest("fromDate and toDate are required.");

    await ensureMongoConnected();

    const batch = await BatchModel.findOne(
      withInstituteScope(ctx, { _id: batchId })
    )
      .populate("facultyId", "name")
      .lean()
      .exec();

    if (!batch) throw ApiError.NotFound("Batch not found.");

    const institute = await InstituteModel.findById(ctx.institute._id).lean().exec();

    // Get all attendance records for the date range
    const attendanceRecords = await AttendanceModel.find(
      withInstituteScope(ctx, {
        batchId,
        date: { $gte: fromDate, $lte: toDate },
      })
    )
      .sort({ date: 1 })
      .lean()
      .exec();

    // Get enrolled students
    const students = await StudentModel.find(
      withInstituteScope(ctx, { _id: { $in: batch.studentIds } })
    )
      .select("firstName lastName admissionNumber phone")
      .sort({ firstName: 1 })
      .lean()
      .exec();

    // Build attendance matrix
    const dates = attendanceRecords.map((r) => r.date);
    const studentAttendance: Record<string, Record<string, string>> = {};

    for (const student of students) {
      const sid = student._id.toString();
      studentAttendance[sid] = {};
      for (const record of attendanceRecords) {
        const rec = record.records.find((r) => r.studentId.toString() === sid);
        studentAttendance[sid][record.date] = rec ? rec.status : "-";
      }
    }

    // Calculate stats per student
    const studentStats = students.map((student) => {
      const sid = student._id.toString();
      const totalClasses = dates.length;
      let present = 0;
      let absent = 0;
      let late = 0;
      let excused = 0;

      for (const date of dates) {
        const status = studentAttendance[sid]?.[date];
        if (status === "present") present++;
        else if (status === "absent") absent++;
        else if (status === "late") late++;
        else if (status === "excused") excused++;
      }

      const percentage = totalClasses > 0 ? Math.round((present / totalClasses) * 100) : 0;

      return {
        id: sid,
        firstName: student.firstName,
        lastName: student.lastName,
        admissionNumber: student.admissionNumber,
        phone: student.phone,
        present,
        absent,
        late,
        excused,
        totalClasses,
        percentage,
      };
    });

    return {
      institute: {
        name: institute?.name || "Institute",
        address: institute?.address || "",
        phone: institute?.phone || "",
      },
      batch: {
        name: batch.name,
        course: batch.course,
        timing: batch.timing || "",
        faculty: (batch.facultyId as any)?.name || "",
      },
      dateRange: { from: fromDate, to: toDate },
      dates,
      students: studentStats,
      summary: {
        totalStudents: students.length,
        totalClasses: dates.length,
        averageAttendance: studentStats.length > 0
          ? Math.round(studentStats.reduce((sum, s) => sum + s.percentage, 0) / studentStats.length)
          : 0,
      },
      generatedAt: new Date().toISOString(),
    };
  });
}
