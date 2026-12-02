import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { AuditLogModel } from "@/lib/server/models";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const url = new URL(req.url);
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1"));
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "50")));
    const module = url.searchParams.get("module") || "";
    const action = url.searchParams.get("action") || "";
    const instituteId = url.searchParams.get("instituteId") || "";
    const userId = url.searchParams.get("userId") || "";
    const search = url.searchParams.get("search") || "";
    const startDate = url.searchParams.get("startDate") || "";
    const endDate = url.searchParams.get("endDate") || "";

    // Build filter
    const filter: Record<string, any> = {};
    if (module) filter.module = module;
    if (action) filter.action = action;
    if (instituteId) filter.instituteId = instituteId;
    if (userId) filter.userId = userId;
    if (search) {
      filter.$or = [
        { description: { $regex: search, $options: "i" } },
        { entityName: { $regex: search, $options: "i" } },
        { userName: { $regex: search, $options: "i" } },
      ];
    }
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate + "T23:59:59.999Z");
    }

    const [logs, total] = await Promise.all([
      AuditLogModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      AuditLogModel.countDocuments(filter).exec(),
    ]);

    // Deduplicate unique modules and actions for filter options
    const [modules, actions] = await Promise.all([
      AuditLogModel.distinct("module").exec(),
      AuditLogModel.distinct("action").exec(),
    ]);

    return {
      data: logs.map((log: any) => ({
        id: log._id.toString(),
        instituteId: log.instituteId?.toString() || null,
        userId: log.userId?.toString(),
        userName: log.userName,
        userRole: log.userRole,
        action: log.action,
        module: log.module,
        entityName: log.entityName || null,
        description: log.description,
        ipAddress: log.ipAddress || null,
        createdAt: log.createdAt,
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      filters: { modules, actions },
    };
  });
}
