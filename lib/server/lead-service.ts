import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { LeadModel, ILead, MembershipModel, LeadStatusType, LeadScoreType, LeadSourceType } from "./models";
import { MembershipStatus } from "./roles";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { logger } from "./logger";
import {
  LeadCreateInput,
  LeadUpdateInput,
  LeadListQuery,
} from "./validation";
import { auditCreate, auditUpdate, auditDelete } from "./audit";
import { triggerInstituteWhatsAppAlert } from "./whatsapp-alerts";

// ── Public DTO ────────────────────────────────────────────────────────────────

export interface LeadAssigneeInfo {
  id: string;
  name: string;
  role: string;
}

export interface PublicLead {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  course: string | null;
  source: string;
  status: string;
  score: string;
  notes: string | null;
  assignedTo: LeadAssigneeInfo | null;
  nextFollowUpAt: string | null;
  createdAt: string;
  updatedAt: string;
}

function toPublicLead(doc: ILead, assignee?: LeadAssigneeInfo | null): PublicLead {
  return {
    id: doc._id.toString(),
    name: doc.name,
    phone: doc.phone,
    email: doc.email ?? null,
    course: doc.course ?? null,
    source: doc.source,
    status: doc.status,
    score: doc.score,
    notes: doc.notes ?? null,
    assignedTo: assignee ?? null,
    nextFollowUpAt: doc.nextFollowUpAt?.toISOString() ?? null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

// ── Assignee Validation ───────────────────────────────────────────────────────

/**
 * Verify that the target user has an active membership in the same institute.
 * Returns the assignee's public info if valid, throws if cross-tenant.
 */
export async function validateLeadAssignee(
  ctx: AuthenticatedContext,
  assignedTo: string
): Promise<LeadAssigneeInfo> {
  const membership = await MembershipModel.findOne({
    userId: new mongoose.Types.ObjectId(assignedTo),
    instituteId: ctx.institute._id,
    status: "active" as MembershipStatus,
  })
    .populate("userId", "name")
    .lean()
    .exec();

  if (!membership) {
    throw ApiError.BadRequest(
      "Assigned user does not have an active membership in this institute.",
      { code: "E_INVALID_ASSIGNEE" }
    );
  }

  // Check role is appropriate for lead handling
  const leadRoles = [
    "institute_owner",
    "admin",
    "counselor",
    "super_admin",
  ];
  if (!leadRoles.includes(membership.role)) {
    throw ApiError.BadRequest(
      `Role "${membership.role}" is not permitted to handle leads.`,
      { code: "E_ASSIGNEE_ROLE" }
    );
  }

  const userDoc = membership.userId as unknown as { _id: mongoose.Types.ObjectId; name: string };
  return {
    id: userDoc._id.toString(),
    name: userDoc.name,
    role: membership.role,
  };
}

// ── Service Functions ─────────────────────────────────────────────────────────

/**
 * Create a new lead. instituteId is always from the authenticated context.
 */
export async function createLead(
  ctx: AuthenticatedContext,
  data: LeadCreateInput
): Promise<PublicLead> {
  let assigneeInfo: LeadAssigneeInfo | null = null;

  if (data.assignedTo) {
    assigneeInfo = await validateLeadAssignee(ctx, data.assignedTo);
  }

  const lead = await LeadModel.create({
    name: data.name,
    phone: data.phone,
    email: data.email || undefined,
    course: data.course || undefined,
    source: data.source as LeadSourceType,
    status: data.status as LeadStatusType,
    score: data.score as LeadScoreType,
    notes: data.notes || undefined,
    assignedTo: data.assignedTo ? new mongoose.Types.ObjectId(data.assignedTo) : undefined,
    nextFollowUpAt: data.nextFollowUpAt instanceof Date ? data.nextFollowUpAt : undefined,
    instituteId: resolveInstituteId(ctx),
    createdBy: resolveUserId(ctx),
    updatedBy: resolveUserId(ctx),
  });

  logger.info("Lead created", {
    instituteId: ctx.institute._id.toString(),
    leadId: (lead as unknown as ILead)._id.toString(),
    userId: ctx.user._id.toString(),
  });

  auditCreate(ctx, "lead", (lead as unknown as ILead)._id.toString(), data.name, {
    phone: data.phone,
    course: data.course,
    source: data.source,
  }).catch(() => {});

  if (data.phone) {
    const instName = ctx.institute?.name || "Institute";
    const welcomeMsg =
      `Namaste *${data.name}*! 🙏\n\n` +
      `Thank you for enquiring at *${instName}*${data.course ? ` for *${data.course}*` : ""}.\n` +
      `Hamari team jaldi hi aapse batch timings aur fee details share karegi!`;
    void triggerInstituteWhatsAppAlert({
      instituteId: ctx.institute._id.toString(),
      ruleKey: "leadWelcomeAlert",
      phone: data.phone,
      message: welcomeMsg,
    });
  }

  return toPublicLead(lead as unknown as ILead, assigneeInfo);
}

/**
 * List leads with pagination, search, and filters.
 * All queries are tenant-scoped via withInstituteScope.
 */
export async function listLeads(
  ctx: AuthenticatedContext,
  query: LeadListQuery
): Promise<{
  data: PublicLead[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}> {
  const { page, limit, search, status, source, score, assignedTo, sortBy, sortDir } = query;

  // Build the filter — always tenant-scoped
  const filter: Record<string, unknown> = {};

  if (status) filter.status = status;
  if (source) filter.source = source;
  if (score) filter.score = score;
  if (assignedTo) filter.assignedTo = new mongoose.Types.ObjectId(assignedTo);

  // Search — escape regex metacharacters for safety
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { phone: { $regex: escaped, $options: "i" } },
      { email: { $regex: escaped, $options: "i" } },
      { course: { $regex: escaped, $options: "i" } },
    ];
  }

  const scopedFilter = withInstituteScope(ctx, filter);
  const skip = (page - 1) * limit;
  const sort: Record<string, 1 | -1> = { [sortBy]: sortDir === "asc" ? 1 : -1 };

  const [docs, total] = await Promise.all([
    LeadModel.find(scopedFilter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean()
      .exec(),
    LeadModel.countDocuments(scopedFilter).exec(),
  ]);

  // Batch-resolve assignee names
  const assigneeIds = docs
    .map((d) => d.assignedTo)
    .filter((id): id is mongoose.Types.ObjectId => id != null);

  let assigneeMap = new Map<string, LeadAssigneeInfo>();
  if (assigneeIds.length > 0) {
    const memberships = await MembershipModel.find({
      userId: { $in: assigneeIds },
      instituteId: ctx.institute._id,
      status: "active",
    })
      .populate("userId", "name")
      .lean()
      .exec();

    for (const m of memberships) {
      const u = m.userId as unknown as { _id: mongoose.Types.ObjectId; name: string };
      assigneeMap.set(u._id.toString(), {
        id: u._id.toString(),
        name: u.name,
        role: m.role,
      });
    }
  }

  const data = docs.map((doc) => {
    const assignee = doc.assignedTo
      ? assigneeMap.get(doc.assignedTo.toString()) ?? null
      : null;
    return toPublicLead(doc as unknown as ILead, assignee);
  });

  const totalPages = Math.ceil(total / limit);

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
}

/**
 * Get a single lead by ID — always tenant-scoped.
 */
export async function getLead(
  ctx: AuthenticatedContext,
  leadId: string
): Promise<PublicLead> {
  if (!mongoose.Types.ObjectId.isValid(leadId)) {
    throw ApiError.NotFound("Lead not found.");
  }

  const doc = await LeadModel.findOne(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(leadId) })
  )
    .lean()
    .exec();

  if (!doc) {
    throw ApiError.NotFound("Lead not found.");
  }

  let assignee: LeadAssigneeInfo | null = null;
  if (doc.assignedTo) {
    const membership = await MembershipModel.findOne({
      userId: doc.assignedTo,
      instituteId: ctx.institute._id,
      status: "active",
    })
      .populate("userId", "name")
      .lean()
      .exec();

    if (membership) {
      const u = membership.userId as unknown as { _id: mongoose.Types.ObjectId; name: string };
      assignee = { id: u._id.toString(), name: u.name, role: membership.role };
    }
  }

  return toPublicLead(doc as unknown as ILead, assignee);
}

/**
 * Update a lead — only allowed fields. instituteId cannot change.
 */
export async function updateLead(
  ctx: AuthenticatedContext,
  leadId: string,
  data: LeadUpdateInput
): Promise<PublicLead> {
  if (!mongoose.Types.ObjectId.isValid(leadId)) {
    throw ApiError.NotFound("Lead not found.");
  }

  // Build the update object — only include provided fields
  const updateFields: Record<string, unknown> = {};

  if (data.name !== undefined) updateFields.name = data.name;
  if (data.phone !== undefined) updateFields.phone = data.phone;
  if (data.email !== undefined) updateFields.email = data.email || undefined;
  if (data.course !== undefined) updateFields.course = data.course || undefined;
  if (data.source !== undefined) updateFields.source = data.source;
  if (data.status !== undefined) updateFields.status = data.status;
  if (data.score !== undefined) updateFields.score = data.score;
  if (data.notes !== undefined) updateFields.notes = data.notes || undefined;
  if (data.nextFollowUpAt !== undefined) {
    updateFields.nextFollowUpAt = data.nextFollowUpAt instanceof Date ? data.nextFollowUpAt : null;
  }

  // Handle assignedTo change with validation
  let assigneeInfo: LeadAssigneeInfo | null = null;
  if (data.assignedTo !== undefined) {
    if (data.assignedTo === null || data.assignedTo === "") {
      updateFields.assignedTo = null;
    } else {
      assigneeInfo = await validateLeadAssignee(ctx, data.assignedTo);
      updateFields.assignedTo = new mongoose.Types.ObjectId(data.assignedTo);
    }
  }

  if (Object.keys(updateFields).length === 0) {
    // Nothing to update — return current state
    return getLead(ctx, leadId);
  }

  updateFields.updatedBy = resolveUserId(ctx);

  const updated = await LeadModel.findOneAndUpdate(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(leadId) }),
    { $set: updateFields },
    { returnDocument: "after" }
  )
    .lean()
    .exec();

  if (!updated) {
    throw ApiError.NotFound("Lead not found.");
  }

  logger.info("Lead updated", {
    instituteId: ctx.institute._id.toString(),
    leadId,
    userId: ctx.user._id.toString(),
    fields: Object.keys(updateFields),
  });

  auditUpdate(ctx, "lead", leadId, updated.name || "Lead", {}, updateFields).catch(() => {});

  // Resolve assignee if not already resolved
  if (!assigneeInfo && updated.assignedTo) {
    const membership = await MembershipModel.findOne({
      userId: updated.assignedTo,
      instituteId: ctx.institute._id,
      status: "active",
    })
      .populate("userId", "name")
      .lean()
      .exec();

    if (membership) {
      const u = membership.userId as unknown as { _id: mongoose.Types.ObjectId; name: string };
      assigneeInfo = { id: u._id.toString(), name: u.name, role: membership.role };
    }
  }

  return toPublicLead(updated as unknown as ILead, assigneeInfo);
}

/**
 * Delete a lead — tenant-scoped hard delete.
 */
export async function deleteLead(
  ctx: AuthenticatedContext,
  leadId: string
): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(leadId)) {
    throw ApiError.NotFound("Lead not found.");
  }

  const deleted = await LeadModel.findOneAndDelete(
    withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(leadId) })
  ).exec();

  if (!deleted) {
    throw ApiError.NotFound("Lead not found.");
  }

  logger.info("Lead deleted", {
    instituteId: ctx.institute._id.toString(),
    leadId,
    userId: ctx.user._id.toString(),
  });

  auditDelete(ctx, "lead", leadId, deleted.name || "Lead").catch(() => {});
}
