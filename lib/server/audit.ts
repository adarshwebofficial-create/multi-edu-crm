import { AuditLogModel, AuditAction, AuditModule } from "./models";
import { AuthenticatedContext } from "./auth";
import { resolveInstituteId, resolveUserId } from "./tenant";
import { logger } from "./logger";

interface AuditLogParams {
  action: AuditAction;
  module: AuditModule;
  entityId?: string;
  entityType?: string;
  entityName?: string;
  description: string;
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

/**
 * Create an audit log entry.
 * Fire-and-forget: errors are logged but never thrown.
 */
export async function createAuditLog(
  ctx: AuthenticatedContext,
  params: AuditLogParams
): Promise<void> {
  try {
    await AuditLogModel.create({
      instituteId: resolveInstituteId(ctx),
      userId: resolveUserId(ctx),
      userName: ctx.user.name,
      userRole: ctx.role,
      action: params.action,
      module: params.module,
      entityId: params.entityId || undefined,
      entityType: params.entityType || undefined,
      entityName: params.entityName || undefined,
      description: params.description,
      oldValues: params.oldValues || undefined,
      newValues: params.newValues || undefined,
      ipAddress: params.ipAddress || undefined,
      userAgent: params.userAgent || undefined,
    });
  } catch (err) {
    // Audit logging should never crash the main operation
    logger.error("Failed to create audit log", {
      error: (err as Error).message,
      action: params.action,
      module: params.module,
    });
  }
}

/**
 * Convenience: create audit log for create/update/delete operations.
 */
export async function auditCreate(
  ctx: AuthenticatedContext,
  module: AuditModule,
  entityId: string,
  entityName: string,
  newValues: Record<string, unknown>
) {
  return createAuditLog(ctx, {
    action: "create",
    module,
    entityId,
    entityType: module,
    entityName,
    description: `Created ${module} "${entityName}"`,
    newValues,
  });
}

export async function auditUpdate(
  ctx: AuthenticatedContext,
  module: AuditModule,
  entityId: string,
  entityName: string,
  oldValues: Record<string, unknown>,
  newValues: Record<string, unknown>
) {
  return createAuditLog(ctx, {
    action: "update",
    module,
    entityId,
    entityType: module,
    entityName,
    description: `Updated ${module} "${entityName}"`,
    oldValues,
    newValues,
  });
}

export async function auditDelete(
  ctx: AuthenticatedContext,
  module: AuditModule,
  entityId: string,
  entityName: string
) {
  return createAuditLog(ctx, {
    action: "delete",
    module,
    entityId,
    entityType: module,
    entityName,
    description: `Deleted ${module} "${entityName}"`,
  });
}

export async function auditBulkAction(
  ctx: AuthenticatedContext,
  module: AuditModule,
  action: string,
  count: number,
  details?: string
) {
  return createAuditLog(ctx, {
    action: "bulk_action",
    module,
    description: `Bulk ${action} on ${module} (${count} items)${details ? `: ${details}` : ""}`,
  });
}
