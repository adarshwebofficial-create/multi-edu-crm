import { NextRequest } from "next/server";
import mongoose from "mongoose";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import type { AuthenticatedContext } from "@/lib/server/auth";
import {
  StudentModel, LeadModel, BatchModel, StudentFeeModel,
  AttendanceModel, ExamModel, FollowUpModel, MembershipModel, InstituteModel,
} from "@/lib/server/models";
import { withInstituteScope } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import { hasPlanFeature } from "@/lib/plans";

const READ_ROLES = ["institute_owner", "admin", "accountant", "super_admin"];

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const rawCtx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(rawCtx.role)) {
      throw ApiError.Forbidden("You do not have permission to view reports.");
    }

    await ensureMongoConnected();

    const url = new URL(req.url);
    const report = url.searchParams.get("report") ?? "overview";

    // Super admin has a synthetic institute (_id = "super_admin") in their session context.
    // For reports, resolve a real institute: prefer ?instituteId=<id> query param,
    // otherwise fall back to the first active institute in the database.
    let ctx = rawCtx;
    if (rawCtx.role === "super_admin") {
      const qInstituteId = url.searchParams.get("instituteId");
      let realInstitute = null;
      if (qInstituteId && mongoose.Types.ObjectId.isValid(qInstituteId)) {
        realInstitute = await InstituteModel.findById(new mongoose.Types.ObjectId(qInstituteId)).exec();
      }
      if (!realInstitute) {
        // Fall back: pick first active institute (super_admin is usually managing one)
        realInstitute = await InstituteModel.findOne({ status: "active" }).exec();
      }
      if (realInstitute) {
        ctx = { ...rawCtx, institute: realInstitute } as typeof rawCtx;
      } else {
        // No institutes at all — return empty data gracefully
        return { report: "overview", data: { totalStudents: 0, totalRevenue: 0, message: "No institutes found." } };
      }
    } else {
      if (
        !hasPlanFeature(
          ctx.institute.subscriptionPlan,
          ctx.institute.subscriptionStatus,
          ctx.institute.subscriptionExpiresAt,
          "reports"
        )
      ) {
        throw ApiError.Forbidden(
          "Reports & Analytics are unlocked on the Growth plan (₹70/mo) and above. Upgrade your plan to view detailed reports.",
          { code: "E_PLAN_LIMIT_REACHED" }
        );
      }
    }

    switch (report) {
      case "overview":          return getOverviewReport(ctx);
      case "fee-collection":    return getFeeCollectionReport(ctx);
      case "lead-conversion":   return getLeadConversionReport(ctx);
      case "attendance":        return getAttendanceReport(ctx);
      case "batch-performance": return getBatchPerformanceReport(ctx);
      case "student-growth":    return getStudentGrowthReport(ctx);
      case "revenue":           return getRevenueReport(ctx);
      case "followup-summary":  return getFollowUpSummaryReport(ctx);
      case "exam-performance":  return getExamPerformanceReport(ctx);
      case "faculty-load":      return getFacultyLoadReport(ctx);
      case "dropout-risk":      return getDropoutRiskReport(ctx);
      default:                  return getOverviewReport(ctx);
    }
  });
}

// ── Aggregation result shapes ─────────────────────────────────────────────────

interface AggCount   { _id: string | number | null; count: number }
interface AggMonthly { _id: string; count?: number; collected?: number; revenue?: number; transactions?: number }
interface AggFeeStatus { _id: string; count: number; totalDue: number }
interface AggAttDay {
  _id: string;
  present: number; absent: number; late: number; total: number;
}

/**
 * Payment history is the source of truth when present. Imported fee ledgers
 * can have paidAmount without payment subdocuments, so include that collected
 * balance once, using the ledger's last update date as its available date.
 */
function monthlyCollectionsPipeline(totalField: "collected" | "revenue" = "collected"): any[] {
  return [
    { $unwind: { path: "$payments", preserveNullAndEmptyArrays: true } },
    {
      $set: {
        collectionAmount: { $ifNull: ["$payments.amount", "$paidAmount"] },
        collectionDate: { $ifNull: ["$payments.paidDate", { $ifNull: ["$updatedAt", "$createdAt"] }] },
      },
    },
    { $match: { collectionAmount: { $gt: 0 }, collectionDate: { $exists: true, $ne: null } } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m", date: "$collectionDate" } },
        [totalField]: { $sum: "$collectionAmount" },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    { $limit: 12 },
  ];
}

// ── Report functions ──────────────────────────────────────────────────────────

async function getOverviewReport(ctx: AuthenticatedContext) {
  const [totalStudents, activeStudents, totalLeads, enrolledLeads, totalBatches, feeStats] =
    await Promise.all([
      StudentModel.countDocuments(withInstituteScope(ctx, {})),
      StudentModel.countDocuments(withInstituteScope(ctx, { status: "active" })),
      LeadModel.countDocuments(withInstituteScope(ctx, {})),
      LeadModel.countDocuments(withInstituteScope(ctx, { status: "enrolled" })),
      BatchModel.countDocuments(withInstituteScope(ctx, {})),
      StudentFeeModel.aggregate<{ _id: null; totalBilled: number; totalCollected: number; totalDue: number }>([
        { $match: withInstituteScope(ctx, {}) },
        { $group: { _id: null, totalBilled: { $sum: "$netPayable" }, totalCollected: { $sum: "$paidAmount" }, totalDue: { $sum: "$dueAmount" } } },
      ]),
    ]);

  const stats = feeStats[0] ?? { totalBilled: 0, totalCollected: 0, totalDue: 0 };

  return {
    report: "overview",
    data: {
      students:  { total: totalStudents, active: activeStudents },
      leads:     { total: totalLeads, enrolled: enrolledLeads, conversionRate: totalLeads > 0 ? Math.round((enrolledLeads / totalLeads) * 100) : 0 },
      batches:   totalBatches,
      fees:      stats,
    },
  };
}

async function getFeeCollectionReport(ctx: AuthenticatedContext) {
  const now = new Date();

  const [monthlyData, statusBreakdown, totalFeeStats, overdueFeeDocs] = await Promise.all([
    StudentFeeModel.aggregate<AggMonthly>([
      { $match: withInstituteScope(ctx, {}) },
      ...monthlyCollectionsPipeline(),
    ]),
    StudentFeeModel.aggregate<AggFeeStatus>([
      { $match: withInstituteScope(ctx, {}) },
      { $group: { _id: "$status", count: { $sum: 1 }, totalDue: { $sum: "$dueAmount" } } },
    ]),
    StudentFeeModel.aggregate<{ _id: null; totalCollected: number; totalStudents: number }>([
      { $match: withInstituteScope(ctx, {}) },
      { $group: { _id: null, totalCollected: { $sum: "$paidAmount" }, totalStudents: { $sum: 1 } } },
    ]),
    StudentFeeModel.find(withInstituteScope(ctx, { dueAmount: { $gt: 0 } }))
      .populate<{ studentId: { _id: mongoose.Types.ObjectId; firstName: string; lastName: string; phone: string } }>("studentId", "firstName lastName phone")
      .populate<{ batchId: { _id: mongoose.Types.ObjectId; name: string } }>("batchId", "name")
      .sort({ dueAmount: -1 })
      .limit(50)
      .lean()
      .exec(),
  ]);

  // Build defaulters array: use earliest overdue installment dueDate to compute daysOverdue
  const defaulters = overdueFeeDocs.map((fee) => {
    const student = fee.studentId as unknown as { _id: mongoose.Types.ObjectId; firstName: string; lastName: string; phone: string } | null;
    const batch = fee.batchId as unknown as { _id: mongoose.Types.ObjectId; name: string } | null;

    // Find the earliest unpaid installment that is past due
    const installments = (fee.installments ?? []) as Array<{ dueDate: Date; status: string; amount: number; paidAmount: number }>;
    const overdueInstallment = installments
      .filter((inst) => inst.status !== "paid" && new Date(inst.dueDate) < now)
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())[0];

    const dueDate = overdueInstallment ? new Date(overdueInstallment.dueDate) : now;
    const daysOverdue = overdueInstallment
      ? Math.floor((now.getTime() - dueDate.getTime()) / 86400000)
      : 0;

    return {
      studentName: student ? `${student.firstName} ${student.lastName}` : "Unknown Student",
      amount: (fee as unknown as { dueAmount: number }).dueAmount ?? 0,
      dueDate: dueDate.toISOString(),
      daysOverdue,
      phone: student?.phone ?? undefined,
      batchName: batch?.name ?? "—",
    };
  }).sort((a, b) => b.daysOverdue - a.daysOverdue);

  return {
    report: "fee-collection",
    data: {
      monthly:         monthlyData.map((d) => ({ month: d._id, collected: d.collected ?? 0, transactions: d.count ?? 0 })),
      statusBreakdown: statusBreakdown.map((d) => ({ status: d._id, count: d.count, totalDue: d.totalDue })),
      totalCollected:  totalFeeStats[0]?.totalCollected ?? 0,
      totalStudents:   totalFeeStats[0]?.totalStudents ?? 0,
      defaulters,
    },
  };
}

async function getLeadConversionReport(ctx: AuthenticatedContext) {
  const [statusDistribution, sourceDistribution, scoreDistribution, monthlyLeads] =
    await Promise.all([
      LeadModel.aggregate<AggCount>([
        { $match: withInstituteScope(ctx, {}) },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      LeadModel.aggregate<AggCount>([
        { $match: withInstituteScope(ctx, {}) },
        { $group: { _id: "$source", count: { $sum: 1 } } },
      ]),
      LeadModel.aggregate<AggCount>([
        { $match: withInstituteScope(ctx, {}) },
        { $group: { _id: "$score", count: { $sum: 1 } } },
      ]),
      LeadModel.aggregate<AggMonthly>([
        { $match: withInstituteScope(ctx, {}) },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
        { $limit: 12 },
      ]),
    ]);

  return {
    report: "lead-conversion",
    data: {
      byStatus: statusDistribution.map((d) => ({ status:  d._id, count: d.count })),
      bySource: sourceDistribution.map((d) => ({ source:  d._id, count: d.count })),
      byScore:  scoreDistribution.map( (d) => ({ score:   d._id, count: d.count })),
      monthly:  monthlyLeads.map(       (d) => ({ month:   d._id, count: d.count ?? 0 })),
    },
  };
}

async function getAttendanceReport(ctx: AuthenticatedContext) {
  const today         = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [attendanceStats, dailyAttendance] = await Promise.all([
    AttendanceModel.aggregate<AggCount>([
      { $match: withInstituteScope(ctx, { date: { $gte: thirtyDaysAgo, $lte: today } }) },
      { $unwind: "$records" },
      { $group: { _id: "$records.status", count: { $sum: 1 } } },
    ]),
    AttendanceModel.aggregate<AggAttDay>([
      { $match: withInstituteScope(ctx, { date: { $gte: thirtyDaysAgo, $lte: today } }) },
      { $unwind: "$records" },
      {
        $group: {
          _id:     "$date",
          present: { $sum: { $cond: [{ $eq: ["$records.status", "present"] }, 1, 0] } },
          absent:  { $sum: { $cond: [{ $eq: ["$records.status", "absent"] },  1, 0] } },
          late:    { $sum: { $cond: [{ $eq: ["$records.status", "late"] },    1, 0] } },
          total:   { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  return {
    report: "attendance",
    data: {
      summary: attendanceStats.reduce<Record<string, number>>((acc, d) => {
        if (d._id !== null) acc[String(d._id)] = d.count;
        return acc;
      }, {}),
      daily: dailyAttendance.map((d) => ({
        date:       d._id,
        present:    d.present,
        absent:     d.absent,
        late:       d.late,
        total:      d.total,
        percentage: d.total > 0 ? Math.round(((d.present + d.late) / d.total) * 100) : 0,
      })),
    },
  };
}

async function getBatchPerformanceReport(ctx: AuthenticatedContext) {
  const batches = await BatchModel.find(withInstituteScope(ctx, {}))
    .select("name course studentIds maxCapacity status")
    .lean()
    .exec();

  const batchData = await Promise.all(
    batches.map(async (doc) => {
      const feeStats = await StudentFeeModel.aggregate<{ _id: null; totalBilled: number; totalCollected: number }>([
        { $match: withInstituteScope(ctx, { batchId: doc._id }) },
        { $group: { _id: null, totalBilled: { $sum: "$netPayable" }, totalCollected: { $sum: "$paidAmount" } } },
      ]);
      const stats = feeStats[0] ?? { totalBilled: 0, totalCollected: 0 };
      const studentIds = (doc.studentIds as unknown[]) ?? [];
      const maxCapacity = doc.maxCapacity ?? 0;

      return {
        id:             String(doc._id),
        name:           doc.name,
        course:         doc.course,
        enrolled:       studentIds.length,
        capacity:       maxCapacity,
        occupancy:      maxCapacity > 0 ? Math.round((studentIds.length / maxCapacity) * 100) : 0,
        totalBilled:    stats.totalBilled,
        totalCollected: stats.totalCollected,
        collectionRate: stats.totalBilled > 0 ? Math.round((stats.totalCollected / stats.totalBilled) * 100) : 0,
      };
    })
  );

  return { report: "batch-performance", data: { batches: batchData } };
}

async function getStudentGrowthReport(ctx: AuthenticatedContext) {
  const [monthlyGrowth, statusDistribution] = await Promise.all([
    StudentModel.aggregate<AggMonthly>([
      { $match: withInstituteScope(ctx, {}) },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      { $limit: 12 },
    ]),
    StudentModel.aggregate<AggCount>([
      { $match: withInstituteScope(ctx, {}) },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);

  return {
    report: "student-growth",
    data: {
      monthly:  monthlyGrowth.map(       (d) => ({ month: d._id,   count: d.count ?? 0 })),
      byStatus: statusDistribution.map(  (d) => ({ status: d._id,  count: d.count })),
    },
  };
}

async function getRevenueReport(ctx: AuthenticatedContext) {
  const [monthlyRevenue, totalStats] = await Promise.all([
    StudentFeeModel.aggregate<{ _id: string; revenue: number }>([
      { $match: withInstituteScope(ctx, {}) },
      ...monthlyCollectionsPipeline("revenue"),
    ]),
    StudentFeeModel.aggregate<{ _id: null; totalBilled: number; totalCollected: number; totalDue: number }>([
      { $match: withInstituteScope(ctx, {}) },
      { $group: { _id: null, totalBilled: { $sum: "$netPayable" }, totalCollected: { $sum: "$paidAmount" }, totalDue: { $sum: "$dueAmount" } } },
    ]),
  ]);

  const stats = totalStats[0] ?? { totalBilled: 0, totalCollected: 0, totalDue: 0 };

  return {
    report: "revenue",
    data: {
      // UI reads m.collected and m.pending — map revenue → collected, pending defaults to 0
      monthly:      monthlyRevenue.map((d) => ({ month: d._id, collected: d.revenue, pending: 0 })),
      total:        stats,
      recoveryRate: stats.totalBilled > 0 ? Math.round((stats.totalCollected / stats.totalBilled) * 100) : 0,
    },
  };
}

async function getFollowUpSummaryReport(ctx: AuthenticatedContext) {
  const [statusDistribution, typeDistribution, overdue] = await Promise.all([
    FollowUpModel.aggregate<AggCount>([
      { $match: withInstituteScope(ctx, {}) },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    FollowUpModel.aggregate<AggCount>([
      { $match: withInstituteScope(ctx, {}) },
      { $group: { _id: "$type", count: { $sum: 1 } } },
    ]),
    FollowUpModel.countDocuments(
      withInstituteScope(ctx, { status: "pending", scheduledAt: { $lt: new Date() } })
    ),
  ]);

  return {
    report: "followup-summary",
    data: {
      byStatus: statusDistribution.map((d) => ({ status: d._id, count: d.count })),
      byType:   typeDistribution.map(  (d) => ({ type:   d._id, count: d.count })),
      overdue,
    },
  };
}

// ── Exam Performance Report ───────────────────────────────────────────────────

async function getExamPerformanceReport(ctx: AuthenticatedContext) {
  const exams = await ExamModel.find(withInstituteScope(ctx, {})).lean().exec();

  const examRows = exams.map((doc) => {
    const results = Array.isArray(doc.results) ? doc.results : [];
    const presentResults = results.filter((r) => !r.isAbsent);
    const totalStudents = results.length;
    const avgScore =
      presentResults.length > 0
        ? Math.round(presentResults.reduce((sum, r) => sum + (r.marksObtained ?? 0), 0) / presentResults.length)
        : 0;
    const passingMarks = doc.passingMarks ?? 0;
    const passCount = presentResults.filter((r) => r.marksObtained >= passingMarks).length;
    const passRate =
      presentResults.length > 0 ? Math.round((passCount / presentResults.length) * 100) : 0;
    const marks = presentResults.map((r) => r.marksObtained ?? 0);
    const highestScore = marks.length > 0 ? Math.max(...marks) : 0;
    const lowestScore = marks.length > 0 ? Math.min(...marks) : 0;

    return {
      examName: doc.title ?? "—",
      subject: doc.subject ?? "—",
      totalStudents,
      avgScore,
      passRate,
      highestScore,
      lowestScore,
    };
  });

  return {
    report: "exam-performance",
    data: {
      exams: examRows,
      totalExams: examRows.length,
    },
  };
}

// ── Faculty Load Report ───────────────────────────────────────────────────────

async function getFacultyLoadReport(ctx: AuthenticatedContext) {
  const memberships = await MembershipModel.find(
    withInstituteScope(ctx, { role: { $nin: ["student", "parent"] }, status: "active" })
  )
    .populate<{ userId: { _id: mongoose.Types.ObjectId; name: string; subjects?: string[] } }>("userId", "name subjects")
    .lean()
    .exec();

  const facultyData = await Promise.all(
    memberships.map(async (m) => {
      const user = m.userId as { _id: mongoose.Types.ObjectId; name: string; subjects?: string[] } | null;
      if (!user) return null;

      const batches = await BatchModel.find(
        withInstituteScope(ctx, { facultyId: user._id })
      )
        .select("name studentIds")
        .lean()
        .exec();

      const studentCount = batches.reduce(
        (sum: number, b) => sum + ((b.studentIds as unknown[]) ?? []).length,
        0
      );

      return {
        name: user.name,
        subject: (user.subjects ?? []).join(", "),
        batchCount: batches.length,
        studentCount,
        batchNames: batches.map((b) => b.name as string),
      };
    })
  );

  const filtered = facultyData.filter(Boolean) as NonNullable<(typeof facultyData)[number]>[];

  return {
    report: "faculty-load",
    data: {
      faculty: filtered,
      totalFaculty: filtered.length,
    },
  };
}

// ── Dropout Risk Report ───────────────────────────────────────────────────────
// NOTE: This is an O(n) per-student query. Acceptable for institutes with <500 students.
// For larger institutes, replace with a MongoDB aggregation pipeline.

async function getDropoutRiskReport(ctx: AuthenticatedContext) {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().slice(0, 10);

  const students = await StudentModel.find(withInstituteScope(ctx, { status: "active" }))
    .limit(100)
    .lean()
    .exec();

  const rows = await Promise.all(
    students.map(async (stu) => {
      const stuId = stu._id as mongoose.Types.ObjectId;

      const [attendanceDocs, feeDocs] = await Promise.all([
        AttendanceModel.find(
          withInstituteScope(ctx, {
            date: { $gte: thirtyDaysAgoStr },
            "records.studentId": stuId,
          })
        )
          .lean()
          .exec(),
        StudentFeeModel.findOne(withInstituteScope(ctx, { studentId: stuId }))
          .lean()
          .exec(),
      ]);

      // Resolve the student's batch: students are linked to batches via their
      // fee record (StudentFee.batchId); fall back to a legacy batchId field.
      const batchRef = feeDocs?.batchId ?? (stu as { batchId?: mongoose.Types.ObjectId }).batchId;
      const batch = batchRef
        ? await BatchModel.findById(batchRef).select("name").lean().exec()
        : null;

      // Compute attendance percent from embedded records
      let presentCount = 0;
      let totalRecords = 0;
      for (const doc of attendanceDocs) {
        for (const rec of doc.records ?? []) {
          if (String(rec.studentId) === String(stuId)) {
            totalRecords++;
            if (rec.status === "present" || rec.status === "late") presentCount++;
          }
        }
      }
      const attendancePercent =
        totalRecords > 0 ? Math.round((presentCount / totalRecords) * 100) : 100;

      const dueAmount = feeDocs?.dueAmount ?? 0;

      let riskLevel: "high" | "medium" | "low";
      if (attendancePercent < 60 || dueAmount > 10000) {
        riskLevel = "high";
      } else if (attendancePercent < 75 || dueAmount > 0) {
        riskLevel = "medium";
      } else {
        riskLevel = "low";
      }

      return {
        name: `${stu.firstName ?? ""} ${stu.lastName ?? ""}`.trim(),
        batchName: batch?.name ?? "—",
        attendancePercent,
        feeDue: dueAmount,
        riskLevel,
      };
    })
  );

  const highRiskCount = rows.filter((r) => r.riskLevel === "high").length;
  const mediumRiskCount = rows.filter((r) => r.riskLevel === "medium").length;

  return {
    report: "dropout-risk",
    data: {
      students: rows,
      highRiskCount,
      mediumRiskCount,
    },
  };
}
