import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { InstituteModel, StudentModel, BatchModel, MembershipModel } from "@/lib/server/models";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim() || "";
    const status = searchParams.get("status") || "all";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get("limit") || "20", 10)));

    const filter: any = {};
    if (status !== "all") {
      filter.status = status;
    }
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { slug: { $regex: search, $options: "i" } },
        { supportEmail: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
      ];
    }

    const [total, institutes] = await Promise.all([
      InstituteModel.countDocuments(filter).exec(),
      InstituteModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
    ]);

    const data = await Promise.all(
      institutes.map(async (inst) => {
        const [studentCount, batchCount, ownerMembership] = await Promise.all([
          StudentModel.countDocuments({ instituteId: inst._id }).exec(),
          BatchModel.countDocuments({ instituteId: inst._id }).exec(),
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
          phone: inst.phone || null,
          supportEmail: inst.supportEmail || null,
          address: inst.address || null,
          logoUrl: inst.logoUrl || null,
          createdAt: inst.createdAt.toISOString(),
          studentCount,
          batchCount,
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

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  });
}
