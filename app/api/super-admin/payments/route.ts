import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { SubscriptionPaymentModel } from "@/lib/server/models";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "all";
    const search = searchParams.get("search")?.trim() || "";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get("limit") || "25", 10)));

    const filter: any = {};
    if (status !== "all") {
      filter.status = status;
    }
    if (search) {
      filter.$or = [
        { instituteName: { $regex: search, $options: "i" } },
        { instituteSlug: { $regex: search, $options: "i" } },
        { utrNumber: { $regex: search, $options: "i" } },
        { userEmail: { $regex: search, $options: "i" } },
        { discountCode: { $regex: search, $options: "i" } },
      ];
    }

    const [total, payments, pendingCount] = await Promise.all([
      SubscriptionPaymentModel.countDocuments(filter).exec(),
      SubscriptionPaymentModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      SubscriptionPaymentModel.countDocuments({ status: "pending" }).exec(),
    ]);

    return {
      total,
      page,
      limit,
      pendingCount,
      payments: payments.map((p) => ({
        id: p._id.toString(),
        instituteId: p.instituteId.toString(),
        instituteName: p.instituteName,
        instituteSlug: p.instituteSlug,
        userEmail: p.userEmail,
        planId: p.planId,
        billingCycle: p.billingCycle,
        originalAmount: p.originalAmount,
        discountCode: p.discountCode || null,
        discountAmount: p.discountAmount || 0,
        finalAmount: p.finalAmount,
        utrNumber: p.utrNumber,
        status: p.status,
        rejectionReason: p.rejectionReason || null,
        approvedAt: p.approvedAt || null,
        createdAt: p.createdAt,
      })),
    };
  });
}
