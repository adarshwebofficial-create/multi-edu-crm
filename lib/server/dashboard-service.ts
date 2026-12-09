import { AuthenticatedContext } from "./auth";
import {
  StudentModel,
  BatchModel,
  StudentFeeModel,
  AttendanceModel,
  LeadModel,
  ExamModel,
} from "./models";
import { withInstituteScope } from "./tenant";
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
  revenueChart: Array<{ month: string; revenue: number; collected: number; pending: number }>;
  leadFunnel: Array<{ stage: string; count: number }>;
}

export async function getDashboardMetrics(
  ctx: AuthenticatedContext
): Promise<DashboardMetrics> {
  await ensureMongoConnected();

  const todayStr = new Date().toISOString().slice(0, 10);
  // Last 6 months range for revenue chart
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
  sixMonthsAgo.setDate(1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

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
    monthlyRevenue,
    monthlyDue,
    leadByStatus,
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
    // Monthly payments collected for last 6 months
    StudentFeeModel.aggregate<{ _id: string; collected: number }>([
      { $match: withInstituteScope(ctx, {}) },
      { $unwind: "$payments" },
      { $match: { "payments.paidDate": { $gte: sixMonthsAgo } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$payments.paidDate" } }, collected: { $sum: "$payments.amount" } } },
      { $sort: { _id: 1 } },
    ]),
    // Monthly due amounts (from installments) for last 6 months
    StudentFeeModel.aggregate<{ _id: string; pending: number }>([
      { $match: withInstituteScope(ctx, {}) },
      { $unwind: "$installments" },
      { $match: { "installments.dueDate": { $gte: sixMonthsAgo }, "installments.status": { $ne: "paid" } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$installments.dueDate" } }, pending: { $sum: "$installments.amount" } } },
      { $sort: { _id: 1 } },
    ]),
    // Lead counts grouped by status
    LeadModel.aggregate<{ _id: string; count: number }>([
      { $match: withInstituteScope(ctx, {}) },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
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

  // Build revenue chart: last 6 months
  const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const revenueMap: Record<string, { collected: number; pending: number }> = {};

  // Populate last 6 months with 0s
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    revenueMap[key] = { collected: 0, pending: 0 };
  }

  monthlyRevenue.forEach((r) => {
    if (revenueMap[r._id]) revenueMap[r._id].collected = r.collected;
  });
  monthlyDue.forEach((r) => {
    if (revenueMap[r._id]) revenueMap[r._id].pending = r.pending;
  });

  const revenueChart = Object.entries(revenueMap).map(([key, vals]) => {
    const [year, month] = key.split("-");
    const monthLabel = MONTH_ABBR[parseInt(month, 10) - 1] + " '" + year.slice(2);
    return { month: monthLabel, revenue: vals.collected, collected: vals.collected, pending: vals.pending };
  });

  // Build lead funnel from status distribution
  const LEAD_STATUS_LABELS: Record<string, string> = {
    new_enquiry: "New Enquiry",
    contacted: "Contacted",
    interested: "Interested",
    demo_scheduled: "Demo",
    negotiating: "Negotiating",
    enrolled: "Enrolled",
    not_interested: "Not Interested",
    lost: "Lost",
  };
  const LEAD_FUNNEL_ORDER = ["new_enquiry", "contacted", "interested", "demo_scheduled", "negotiating", "enrolled"];
  const leadStatusMap: Record<string, number> = {};
  leadByStatus.forEach((item) => {
    if (item._id) leadStatusMap[item._id] = item.count;
  });
  const leadFunnel = LEAD_FUNNEL_ORDER
    .filter((status) => (leadStatusMap[status] ?? 0) > 0)
    .map((status) => ({
      stage: LEAD_STATUS_LABELS[status] ?? status,
      count: leadStatusMap[status] ?? 0,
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
    revenueChart,
    leadFunnel,
  };
}
