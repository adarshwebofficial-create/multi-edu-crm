import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import {
  StudentModel,
  BatchModel,
  StudentFeeModel,
  AttendanceModel,
  LeadModel,
  ExamModel,
} from "./models";
import { withInstituteScope, resolveInstituteId } from "./tenant";
import { ensureMongoConnected } from "./db";

export interface DashboardMetrics {
  totalStudents: number;
  activeStudents: number;
  totalBatches: number;
  activeBatches: number;
  feeStats: {
    totalCollected: number;
    totalDue: number;
    defaultersCount: number;
  };
  leadsStats: {
    totalLeads: number;
    newEnquiries: number;
    conversionRate: number;
  };
  todayAttendancePercent: number;
  upcomingExams: Array<{
    id: string;
    title: string;
    subject: string;
    examDate: string;
    batchName: string;
    totalMarks: number;
  }>;
}

export async function getDashboardMetrics(
  ctx: AuthenticatedContext
): Promise<DashboardMetrics> {
  await ensureMongoConnected();

  const todayStr = new Date().toISOString().slice(0, 10);

  const [
    totalStudents,
    activeStudents,
    totalBatches,
    activeBatches,
    feeAgg,
    leadsCount,
    enrolledLeadsCount,
    todayAttDocs,
    examsList,
  ] = await Promise.all([
    StudentModel.countDocuments(withInstituteScope(ctx, {})),
    StudentModel.countDocuments(withInstituteScope(ctx, { status: "active" })),
    BatchModel.countDocuments(withInstituteScope(ctx, {})),
    BatchModel.countDocuments(withInstituteScope(ctx, { status: "active" })),
    StudentFeeModel.aggregate([
      { $match: withInstituteScope(ctx, {}) },
      {
        $group: {
          _id: null,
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
    LeadModel.countDocuments(withInstituteScope(ctx, {})),
    LeadModel.countDocuments(withInstituteScope(ctx, { status: "enrolled" })),
    AttendanceModel.find(withInstituteScope(ctx, { date: todayStr })).lean().exec(),
    ExamModel.find(withInstituteScope(ctx, {}))
      .populate("batchId", "name")
      .sort({ examDate: -1 })
      .limit(5)
      .lean()
      .exec(),
  ]);

  const feeStats = feeAgg[0] || { totalCollected: 0, totalDue: 0, defaultersCount: 0 };
  const convRate = leadsCount > 0 ? Math.round((enrolledLeadsCount / leadsCount) * 100) : 0;

  let totalAttPresent = 0;
  let totalAttTotal = 0;

  todayAttDocs.forEach(att => {
    (att.records || []).forEach((r: any) => {
      totalAttTotal++;
      if (r.status === "present" || r.status === "late") totalAttPresent++;
    });
  });

  const todayAttPct = totalAttTotal > 0 ? Math.round((totalAttPresent / totalAttTotal) * 100) : 0;

  const upcomingExams = examsList.map((e: any) => ({
    id: e._id.toString(),
    title: e.title,
    subject: e.subject,
    examDate: new Date(e.examDate).toISOString(),
    batchName: e.batchId && typeof e.batchId === "object" ? e.batchId.name : "All Batches",
    totalMarks: e.totalMarks,
  }));

  return {
    totalStudents,
    activeStudents,
    totalBatches,
    activeBatches,
    feeStats: {
      totalCollected: feeStats.totalCollected || 0,
      totalDue: feeStats.totalDue || 0,
      defaultersCount: feeStats.defaultersCount || 0,
    },
    leadsStats: {
      totalLeads: leadsCount,
      newEnquiries: leadsCount,
      conversionRate: convRate,
    },
    todayAttendancePercent: todayAttPct,
    upcomingExams,
  };
}
