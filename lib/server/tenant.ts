import mongoose, { Schema } from "mongoose";
import { AuthenticatedContext } from "./auth";
import { logger } from "./logger";

/**
 * ── Multi-Tenant Query Helpers ─────────────────────────────────────────────────
 *
 * These helpers enforce the mandatory tenant-scoping rule:
 *
 *   Every query on a tenant-owned resource MUST include instituteId
 *   from the authenticated context.
 *
 * The instituteId is NEVER accepted from the client (request body, URL,
 * query parameter, or frontend state).
 *
 * Usage:
 *
 *   // Single lookup
 *   Model.findOne(withInstituteScope(ctx, { _id: resourceId }));
 *
 *   // List with filters
 *   Model.find(withInstituteScope(ctx, { status: "active" }));
 *
 *   // Delete
 *   Model.findOneAndDelete(withInstituteScope(ctx, { _id: resourceId }));
 */

/**
 * Merge the authenticated institute's ObjectId into a MongoDB filter.
 * The returned filter always includes `instituteId` from the trusted
 * membership context — never from client input.
 */
export function withInstituteScope(
  ctx: AuthenticatedContext,
  filter: Record<string, unknown> = {}
): Record<string, unknown> & { instituteId: mongoose.Types.ObjectId } {
  // Guard: if the caller accidentally passed an instituteId in the filter
  // that differs from the trusted one, log a warning and override it.
  if (
    filter.instituteId !== undefined &&
    String(filter.instituteId) !== ctx.institute._id.toString()
  ) {
    logger.warn(
      "withInstituteScope: caller filter contained a different instituteId; " +
        "overriding with trusted membership value.",
      {
        userId: ctx.user._id.toString(),
        clientProvided: String(filter.instituteId),
        trusted: ctx.institute._id.toString(),
      }
    );
  }

  return {
    ...filter,
    instituteId: ctx.institute._id as mongoose.Types.ObjectId,
  };
}

/**
 * Resolve the trusted instituteId for CREATE operations.
 * The returned ObjectId must be stamped onto every new tenant-owned document.
 *
 * If the validated data contains an `instituteId` field, it is ignored —
 * the server always uses the authenticated context.
 */
export function resolveInstituteId(
  ctx: AuthenticatedContext
): mongoose.Types.ObjectId {
  return ctx.institute._id as mongoose.Types.ObjectId;
}

/**
 * Resolve the current userId for audit fields (createdBy / updatedBy).
 */
export function resolveUserId(
  ctx: AuthenticatedContext
): mongoose.Types.ObjectId {
  return ctx.user._id as mongoose.Types.ObjectId;
}

// ── Standard Schema Field Definitions ──────────────────────────────────────────
//
// These are the canonical field definitions for tenant-owned Mongoose schemas.
// Import and spread into new schemas to ensure consistency.
//
// Usage:
//
//   const LeadSchema = new Schema({
//     ...TENANT_ID_FIELD,
//     name: { type: String, required: true },
//     // ... other fields
//   }, { timestamps: true });
//
//   // Then add tenant-scoped indexes:
//   LeadSchema.index({ instituteId: 1, createdAt: -1 });

export const TENANT_ID_FIELD = {
  instituteId: {
    type: Schema.Types.ObjectId,
    ref: "Institute",
    required: [true, "Tenant-owned resources must belong to an institute."],
    index: true,
  },
} as const;

export const AUDIT_FIELDS = {
  createdBy: {
    type: Schema.Types.ObjectId,
    ref: "User",
  },
  updatedBy: {
    type: Schema.Types.ObjectId,
    ref: "User",
  },
} as const;
