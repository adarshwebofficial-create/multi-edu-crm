import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { InstituteModel, StudentModel, BatchModel, UserModel, MembershipModel, AuditLogModel, LeadModel, StudentFeeModel } from "@/lib/server/models";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const url = new URL(req.url);
    const includeSecurity = url.searchParams.get("include") === "security";

    const baseQueries = [
      InstituteModel.countDocuments().exec(),
      InstituteModel.countDocuments({ status: "active" }).exec(),
      InstituteModel.countDocuments({ status: "suspended" }).exec(),
      StudentModel.countDocuments({ status: "active" }).exec(),
      BatchModel.countDocuments({ status: "active" }).exec(),
      UserModel.countDocuments().exec(),
      InstituteModel.find().sort({ createdAt: -1 }).limit(5).lean().exec(),
    ];

    const now = new Date();
    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const securityQueries = includeSecurity ? [
      UserModel.countDocuments({ createdAt: { $gte: last24h } }).exec(),
      AuditLogModel.countDocuments({ createdAt: { $gte: last24h } }).exec(),
      StudentFeeModel.aggregate([
        { $group: { _id: null, collected: { $sum: "$paidAmount" }, due: { $sum: "$dueAmount" } } },
      ]),
    ] : [];

    const allResults = await Promise.all([...baseQueries, ...securityQueries]);

    const [
      totalInstitutes,
      activeInstitutes,
      suspendedInstitutes,
      totalStudents,
      totalBatches,
      totalUsers,
      recentInstitutes,
    ] = allResults.slice(0, 7) as any[];

    const populatedRecent = await Promise.all(
      recentInstitutes.map(async (inst: any) => {
        const [studentCount, ownerMembership] = await Promise.all([
          StudentModel.countDocuments({ instituteId: inst._id }).exec(),
          MembershipModel.findOne({ instituteId: inst._id, role: { $in: ["institute_owner", "admin"] } })
            .populate("userId", "name email phone")
            .lean()
            .exec(),
        ]);
        return {
          id: inst._id.toString(),
          name: inst.name,
          slug: inst.slug,
          status: inst.status,
          createdAt: inst.createdAt.toISOString(),
          studentCount,
          owner: (ownerMembership as any)?.userId
            ? {
                name: (ownerMembership as any).userId.name,
                email: (ownerMembership as any).userId.email,
                phone: (ownerMembership as any).userId.phone,
              }
            : null,
        };
      })
    );

    const result: Record<string, any> = {
      stats: {
        totalInstitutes,
        activeInstitutes,
        suspendedInstitutes,
        totalStudents,
        totalBatches,
        totalUsers,
      },
      recentInstitutes: populatedRecent,
    };

    if (includeSecurity) {
      const newUsers24h = allResults[7] as number;
      const auditEvents24h = allResults[8] as number;
      const feeAgg = (allResults[9] as any[]) || [];
      const feeStats = feeAgg[0] || { collected: 0, due: 0 };
      result.security = {
        newUsers24h,
        auditEvents24h,
        totalCollected: feeStats.collected,
        totalDue: feeStats.due,
      };
    }

    return result;
  });
}
