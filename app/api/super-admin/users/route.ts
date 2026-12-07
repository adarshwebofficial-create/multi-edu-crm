import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { UserModel, MembershipModel, InstituteModel } from "@/lib/server/models";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const url = new URL(req.url);
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1"));
    const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get("limit") || "20")));
    const search = url.searchParams.get("search") || "";
    const role = url.searchParams.get("role") || "";
    const status = url.searchParams.get("status") || "";
    const instituteId = url.searchParams.get("instituteId") || "";

    // Build user filter
    const userFilter: Record<string, any> = {};
    if (search) {
      userFilter.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
      ];
    }
    if (status) userFilter.status = status;

    // If filtering by role or institute, first find matching memberships
    let userIds: string[] | null = null;
    if (role || instituteId) {
      const membershipFilter: Record<string, any> = {};
      if (role) membershipFilter.role = role;
      if (instituteId) membershipFilter.instituteId = instituteId;
      const memberships = await MembershipModel.find(membershipFilter).select("userId").lean().exec();
      userIds = memberships.map((m: any) => m.userId.toString());
      if (userIds.length === 0) {
        return { data: [], pagination: { page, limit, total: 0, totalPages: 0 } };
      }
      userFilter._id = { $in: userIds };
    }

    const [users, total] = await Promise.all([
      UserModel.find(userFilter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      UserModel.countDocuments(userFilter).exec(),
    ]);

    // Populate memberships for each user
    const enrichedUsers = await Promise.all(
      users.map(async (user: any) => {
        const memberships = await MembershipModel.find({ userId: user._id })
          .populate("instituteId", "name slug")
          .lean()
          .exec();

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          phone: user.phone || null,
          photoUrl: user.photoUrl || null,
          status: user.status,
          createdAt: user.createdAt,
          lastLoginAt: user.lastLoginAt || null,
          memberships: memberships.map((m: any) => ({
            id: m._id.toString(),
            instituteName: m.instituteId?.name || "Unknown",
            instituteSlug: m.instituteId?.slug || "",
            role: m.role,
            status: m.status,
          })),
        };
      })
    );

    return {
      data: enrichedUsers,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  });
}
