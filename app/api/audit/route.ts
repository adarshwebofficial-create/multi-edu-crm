import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { AuditLogModel } from "@/lib/server/models";
import { withInstituteScope } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";

const READ_ROLES = ["institute_owner", "admin", "super_admin"];

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view audit logs.");
    }

    await ensureMongoConnected();

    const url = new URL(req.url);
    const page = parseInt(url.searchParams.get("page") || "1");
    const limit = Math.min(parseInt(url.searchParams.get("limit") || "50"), 100);
    const module = url.searchParams.get("module") || undefined;
    const action = url.searchParams.get("action") || undefined;
    const userId = url.searchParams.get("userId") || undefined;

    const filter: Record<string, unknown> = {};
    if (module) filter.module = module;
    if (action) filter.action = action;
    if (userId) filter.userId = userId;

    const scopedFilter = withInstituteScope(ctx, filter);
    const skip = (page - 1) * limit;

    const [docs, total] = await Promise.all([
      AuditLogModel.find(scopedFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      AuditLogModel.countDocuments(scopedFilter),
    ]);

    return {
      data: docs.map((doc: any) => ({
        id: doc._id.toString(),
        userId: doc.userId.toString(),
        userName: doc.userName,
        userRole: doc.userRole,
        action: doc.action,
        module: doc.module,
        entityId: doc.entityId?.toString() || null,
        entityType: doc.entityType || null,
        entityName: doc.entityName || null,
        description: doc.description,
        oldValues: doc.oldValues || null,
        newValues: doc.newValues || null,
        ipAddress: doc.ipAddress || null,
        createdAt: doc.createdAt?.toISOString() || null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page < Math.ceil(total / limit),
        hasPreviousPage: page > 1,
      },
    };
  });
}
