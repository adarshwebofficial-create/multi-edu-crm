import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import {
  UserModel, InstituteModel, StudentModel, BatchModel,
  MembershipModel, AuditLogModel, LeadModel, StudentFeeModel,
} from "@/lib/server/models";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const now = new Date();
    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const last30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      // Platform totals
      totalInstitutes,
      totalStudents,
      totalUsers,
      totalBatches,
      totalLeads,
      // Recent activity (last 24h)
      newUsersLast24h,
      newStudentsLast24h,
      newLeadsLast24h,
      // Weekly trends
      newUsersLast7d,
      newStudentsLast7d,
      newInstitutesLast7d,
      // Audit stats
      totalAuditLogs,
      auditLogsLast24h,
      // Fee stats
      totalFeesCollected,
      // Membership breakdown
      roleBreakdown,
      // Institute status breakdown
      instituteStatusBreakdown,
    ] = await Promise.all([
      InstituteModel.countDocuments(),
      StudentModel.countDocuments({ status: "active" }),
      UserModel.countDocuments(),
      BatchModel.countDocuments({ status: "active" }),
      LeadModel.countDocuments(),
      UserModel.countDocuments({ createdAt: { $gte: last24h } }),
      StudentModel.countDocuments({ createdAt: { $gte: last24h } }),
      LeadModel.countDocuments({ createdAt: { $gte: last24h } }),
      UserModel.countDocuments({ createdAt: { $gte: last7d } }),
      StudentModel.countDocuments({ createdAt: { $gte: last7d } }),
      InstituteModel.countDocuments({ createdAt: { $gte: last7d } }),
      AuditLogModel.countDocuments(),
      AuditLogModel.countDocuments({ createdAt: { $gte: last24h } }),
      StudentFeeModel.aggregate([
        { $group: { _id: null, collected: { $sum: "$paidAmount" }, due: { $sum: "$dueAmount" } } },
      ]),
      MembershipModel.aggregate([
        { $group: { _id: "$role", count: { $sum: 1 } } },
      ]),
      InstituteModel.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
    ]);

    const feeStats = totalFeesCollected[0] || { collected: 0, due: 0 };

    return {
      platform: {
        totalInstitutes,
        totalStudents,
        totalUsers,
        totalBatches,
        totalLeads,
      },
      activity: {
        last24h: {
          newUsers: newUsersLast24h,
          newStudents: newStudentsLast24h,
          newLeads: newLeadsLast24h,
          auditEvents: auditLogsLast24h,
        },
        last7d: {
          newUsers: newUsersLast7d,
          newStudents: newStudentsLast7d,
          newInstitutes: newInstitutesLast7d,
        },
      },
      finance: {
        totalCollected: feeStats.collected,
        totalDue: feeStats.due,
      },
      security: {
        totalAuditLogs,
        auditLogsLast24h,
      },
      breakdowns: {
        roles: (roleBreakdown || []).reduce((acc: any, r: any) => {
          acc[r._id] = r.count;
          return acc;
        }, {}),
        institutes: (instituteStatusBreakdown || []).reduce((acc: any, s: any) => {
          acc[s._id] = s.count;
          return acc;
        }, {}),
      },
    };
  });
}
