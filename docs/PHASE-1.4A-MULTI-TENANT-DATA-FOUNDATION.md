# Phase 1.4A — Multi-Tenant Data Foundation

**Status:** COMPLETE  
**Date:** August 12, 2026

---

## 1. Architecture Overview

Phase 1.4A establishes the production-grade multi-tenant data foundation for Expecto EduCRM. It does **not** implement any full CRM modules (Leads, Students, Batches, etc.). Instead, it defines the canonical patterns, conventions, and helper utilities that all future tenant-owned resources must follow.

### Architecture Layers

```
API Route (app/api/<resource>/route.ts)
   ↓
Authentication / Authorization (requireAuth, requireRole, requireCompletedOnboarding)
   ↓
Input Validation (Zod schema — never exposes instituteId)
   ↓
Service Function (lib/server/<resource>-service.ts)
   ↓
withInstituteScope() / resolveInstituteId() (tenant helpers)
   ↓
Mongoose Model (tenant-scoped query)
   ↓
MongoDB (instituteId always present in query)
```

### Key Principle

> **Every institute-owned resource must belong to exactly one institute.**  
> The `instituteId` is **always** determined server-side from the authenticated membership context.  
> It is **never** accepted from the client.

---

## 2. Tenant Model

### Data Ownership Classification

| Category | Collections | Description |
|---|---|---|
| **Global / Platform** | `users` | User identity, credentials, platform-level config |
| **Membership-Scoped** | `memberships` | User ↔ Institute relationship, role, status |
| **Tenant-Owned** | (future) Leads, Students, Courses, Batches, Faculty, Fees, Attendance, Exams, Notifications, Institute settings | Belong to exactly one institute |

### Why Users are Global

A `User` represents a person's identity. A user may belong to **multiple institutes** via multiple memberships. Therefore `instituteId` is NOT added to the User model. The `Membership` collection serves as the bridge between User and Institute.

### Relationship Model

```
User (global)
  ↓ (via Membership)
Institute (tenant)
  ↓ (tenant-owned resources)
Leads, Students, Batches, Fees, ... (all carry instituteId)
```

---

## 3. User / Membership / Institute Relationship

### Existing Models (Unchanged)

**User** (`users`)
- `name`, `email`, `emailNormalized` (unique), `passwordHash`, `status`, `avatarInitials`, `lastLoginAt`
- Virtual: `memberships` (via Membership.userId)

**Institute** (`institutes`)
- `name`, `slug` (unique), `status`, `logoUrl`, `phone`, `supportEmail`, `website`, `address`, `onboardingCompleted`
- Virtual: `memberships` (via Membership.instituteId)

**Membership** (`memberships`)
- `userId` (ObjectId → User), `instituteId` (ObjectId → Institute), `role` (MembershipRole enum), `status` (MembershipStatus enum), `lastActiveAt`
- Compound unique index: `{ userId, instituteId }`

### Existing Indexes

| Collection | Index | Purpose |
|---|---|---|
| `users` | `{ emailNormalized: 1 }` unique | Login by email |
| `users` | `{ name: 1 }`, `{ status: 1 }` | Lookup and filtering |
| `institutes` | `{ slug: 1 }` unique | Public URL routing |
| `institutes` | `{ name: 1 }`, `{ status: 1 }` | Lookup and filtering |
| `memberships` | `{ userId: 1, instituteId: 1 }` unique | Prevents duplicate memberships |
| `memberships` | `{ instituteId: 1, role: 1 }` | Find members by role within institute |
| `memberships` | `{ userId: 1, status: 1 }` | Find user's active memberships |

All existing indexes are appropriate and support tenant resolution. No additional indexes were added to existing models in this phase.

---

## 4. Tenant Ownership Rules

### Mandatory Rule

Every new tenant-owned Mongoose model **must** include:

```javascript
instituteId: {
  type: Schema.Types.ObjectId,
  ref: "Institute",
  required: true,
  index: true,
}
```

This is exported as the canonical constant `TENANT_ID_FIELD` from `lib/server/tenant.ts`.

### Server Authority

- `instituteId` is resolved from `ctx.institute._id` (authenticated membership context)
- Client-supplied `instituteId` is **always ignored**
- Zod validation schemas for client input **never** expose `instituteId`

---

## 5. Query Scoping Rules

### READ (Find)

```javascript
// Single resource lookup
const lead = await LeadModel.findOne(
  withInstituteScope(ctx, { _id: leadId })
);

// List with filters
const leads = await LeadModel.find(
  withInstituteScope(ctx, { status: "active" })
);
```

### UPDATE

```javascript
const updated = await LeadModel.findOneAndUpdate(
  withInstituteScope(ctx, { _id: leadId }),
  { $set: updateFields },
  { returnDocument: "after" }
);
```

### DELETE

```javascript
const deleted = await LeadModel.findOneAndDelete(
  withInstituteScope(ctx, { _id: leadId })
);
```

### NEVER

```javascript
// WRONG — no institute scoping
const lead = await LeadModel.findById(leadId);
```

### The withInstituteScope() Helper

Located in `lib/server/tenant.ts`. It:
1. Takes the authenticated context and an optional filter object
2. Merges `instituteId` from the trusted membership
3. If the caller accidentally included a different `instituteId` in the filter, logs a warning and overrides it

```typescript
function withInstituteScope(
  ctx: AuthenticatedContext,
  filter: Record<string, unknown> = {}
): Record<string, unknown> & { instituteId: ObjectId }
```

---

## 6. Create / Update / Delete Patterns

### CREATE

```javascript
// 1. Validate input (instituteId NOT in schema)
const validated = leadCreateSchema.parse(body);

// 2. Create with server-resolved instituteId
const lead = await LeadModel.create({
  ...validated,
  instituteId: resolveInstituteId(ctx),
  createdBy: resolveUserId(ctx),  // optional audit field
});
```

### UPDATE (Partial)

```javascript
// 1. Validate input
const validated = leadUpdateSchema.parse(body);

// 2. Update with institute scope
const updated = await LeadModel.findOneAndUpdate(
  withInstituteScope(ctx, { _id: leadId }),
  { $set: { ...validated, updatedBy: resolveUserId(ctx) } },
  { returnDocument: "after" }
);
```

### DELETE

```javascript
const deleted = await LeadModel.findOneAndDelete(
  withInstituteScope(ctx, { _id: leadId })
);
```

---

## 7. IDOR Prevention

### Threat Model

An attacker knows the MongoDB `_id` of a resource belonging to another institute.

### Protection

Every query on a tenant-owned resource includes `instituteId` from the authenticated context. Even with a valid resource `_id`, a cross-tenant query returns `null`.

### Verified Test Results

| Test | Description | Result |
|---|---|---|
| Cross-tenant GET | Institute A queries B's resource by `_id` | Returns `null` |
| Cross-tenant UPDATE | Institute A tries to modify B's resource | Returns `null`, no modification |
| Cross-tenant DELETE | Institute A tries to delete B's resource | Returns `null`, resource preserved |
| Client override | Filter contains malicious `instituteId` | Helper overrides with trusted value |

---

## 8. Index Strategy

### Standard Pattern for Tenant-Owned Collections

```javascript
// Basic tenant lookup (always present via TENANT_ID_FIELD)
Schema.index({ instituteId: 1 });

// Tenant + recency
Schema.index({ instituteId: 1, createdAt: -1 });

// Tenant + frequently filtered field
Schema.index({ instituteId: 1, status: 1 });

// Tenant + unique business identifier (compound, NOT global)
Schema.index({ instituteId: 1, phone: 1 }, { unique: true });
```

### Critical Rule

> A **global** unique index is almost always wrong for tenant-owned data.  
> Example: `{ phone: 1 }` unique would prevent two institutes from having the same student phone number.  
> Use `{ instituteId: 1, phone: 1 }` unique instead.

### Uniqueness Decisions

- Uniqueness should only be enforced when the business requirement explicitly demands it
- Do not guess uniqueness rules — implement them when the specific module is built
- All tenant-scoped unique constraints must include `instituteId` as the first field

---

## 9. Validation Rules

### Client-Facing Schemas

Must NOT allow tenant ownership fields:

```javascript
// CORRECT
const leadCreateSchema = z.object({
  name: z.string().min(1).max(200),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  source: z.enum([...]).optional(),
});

// WRONG
const leadCreateSchema = z.object({
  name: z.string(),
  phone: z.string(),
  instituteId: z.string(),  // NEVER
});
```

### Server Authority

The Zod schema defines what the client CAN send. The service function adds what the server MUST add (`instituteId`, `createdBy`, etc.).

---

## 10. Service Architecture

### Standard Pattern

```
app/api/leads/route.ts          → API route handler
lib/server/lead-service.ts      → Business logic + DB queries
lib/server/models.ts            → Mongoose schemas
lib/server/tenant.ts            → withInstituteScope(), resolveInstituteId()
lib/server/validation.ts        → Zod schemas (client-facing only)
```

### Service Function Signature

```typescript
// CORRECT — receives authenticated context
export async function createLead(
  ctx: AuthenticatedContext,
  data: LeadCreateInput
): Promise<Lead>

// WRONG — accepts instituteId from client
export async function createLead(
  data: LeadCreateInput,
  instituteId: string  // NEVER
): Promise<Lead>
```

### Service Internally Scopes

```typescript
export async function createLead(ctx: AuthenticatedContext, data: LeadCreateInput) {
  return LeadModel.create({
    ...data,
    instituteId: resolveInstituteId(ctx),
    createdBy: resolveUserId(ctx),
  });
}
```

---

## 11. Audit Field Strategy

### Timestamps

Every tenant-owned model should use Mongoose's built-in timestamps:

```javascript
new Schema({ ... }, { timestamps: true });
// Automatically adds createdAt and updatedAt
```

### User-Level Audit Fields

For resources where user-level auditing matters:

```javascript
// Exported as AUDIT_FIELDS from tenant.ts
{
  createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
}
```

### Decision

- `createdBy` / `updatedBy` are NOT added to every existing model
- They should be added selectively to future CRM models where user-level audit trails are needed
- `instituteId` is added to EVERY tenant-owned model (no exceptions)

---

## 12. Soft Delete Decision

### Current Decision: NOT implemented in this phase

**Rationale:**
- Soft delete adds complexity to every query (must filter `deletedAt: null`)
- No CRM modules exist yet that need it
- It's easy to add later when specific modules require it

### Future Convention

When soft delete is needed, add to the specific model:

```javascript
deletedAt: { type: Date, default: null, index: true }
```

And always filter:

```javascript
withInstituteScope(ctx, { _id: resourceId, deletedAt: null })
```

### Documented Decision

Soft delete should be evaluated per-module when building the actual CRM features. Important resources (Leads, Students, Fees, Attendance) will likely need it. Low-value resources may not.

---

## 13. Security Testing Strategy

### Test Categories

1. **Tenant Isolation** — Verify A cannot see/modify/delete B's resources
2. **IDOR Protection** — Verify known resource IDs cannot be used cross-tenant
3. **Client Override Prevention** — Verify `instituteId` from client is ignored
4. **Context Resolution** — Verify authenticated context resolves the correct institute
5. **Non-Regression** — Verify Phase 1.3 (auth, onboarding, session) still works

### Test Results

| # | Test | Result |
|---|---|---|
| 1 | Signup Institute Alpha | **PASS** |
| 2 | Signup Institute Beta | **PASS** |
| 3 | Incomplete user → /onboarding redirect | **PASS** |
| 4 | Complete onboarding Alpha | **PASS** |
| 5 | Complete onboarding Beta | **PASS** |
| 6 | Completed user dashboard accessible | **PASS** |
| 7 | Profile API returns correct data (Alpha) | **PASS** |
| 8 | Profile API returns correct data (Beta) | **PASS** |
| 9 | Profile API tenant isolation (different IDs) | **PASS** |
| 10 | `onboardingCompleted` cannot be manipulated via PATCH | **PASS** |
| 11 | Institute A sees only own resources (MongoDB) | **PASS** |
| 12 | Institute B sees only own resources (MongoDB) | **PASS** |
| 13 | Cross-tenant GET blocked (A → B's resource) | **PASS** |
| 14 | Cross-tenant GET blocked (B → A's resource) | **PASS** |
| 15 | Cross-tenant UPDATE blocked | **PASS** |
| 16 | Cross-tenant DELETE blocked | **PASS** |
| 17 | Client `instituteId` override blocked | **PASS** |
| 18 | Build + Lint passes | **PASS** |

**Final: 18 PASS / 0 FAIL / 0 SKIP**

---

## 14. Files Created / Modified

### Created

| File | Purpose |
|---|---|
| `lib/server/tenant.ts` | Multi-tenant query helpers (`withInstituteScope`, `resolveInstituteId`, `resolveUserId`) and standard schema field definitions (`TENANT_ID_FIELD`, `AUDIT_FIELDS`) |
| `docs/PHASE-1.4A-MULTI-TENANT-DATA-FOUNDATION.md` | This documentation |

### Modified

| File | Change |
|---|---|
| None | No existing files were modified |

### Not Modified (Verified Safe)

| File | Reason |
|---|---|
| `lib/server/models.ts` | Existing models unchanged; future CRM models will import `TENANT_ID_FIELD` |
| `lib/server/auth.ts` | Existing auth helpers reused as-is |
| `lib/server/db.ts` | Existing DB connection reused as-is |
| `lib/server/validation.ts` | Existing validation patterns reused as-is |
| `lib/server/errors.ts` | Existing error handling reused as-is |
| `lib/server/roles.ts` | Existing role system reused as-is |
| `middleware.ts` | Lightweight JWT-only verification unchanged |
| `app/(dashboard)/layout.tsx` | Phase 1.3 server-side gate unchanged |

---

## 15. Known Limitations

1. **No actual CRM models yet** — This phase only establishes the patterns. Actual Lead, Student, Batch, etc. models will be created in Phase 1.4B and beyond.

2. **No soft delete** — Deferred to future phases when specific modules need it.

3. **No createdBy/updatedBy on existing models** — Only defined as a convention for future use. Not retroactively applied.

4. **No MongoDB transactions** — Not needed in this phase (no multi-document atomic operations). Will be evaluated when needed.

5. **No generic repository pattern** — Deliberately avoided. Each service module will follow the documented pattern but remain explicit. No abstract base class or generic CRUD.

6. **Slug regeneration on name change** — When institute name changes via PATCH, slug is automatically regenerated. This is flagged as a production concern for when public URLs are introduced.

---

## 16. Deferred Functionality

The following is explicitly **deferred** to later phases:

- Full CRM module implementations (Leads, Students, Batches, Fees, Attendance, Exams, Faculty, Communication, Portal)
- Soft delete implementation
- createdBy/updatedBy audit fields on existing models
- MongoDB transactions
- Abstract base schema patterns
- Branch/multi-location architecture
- Permission granularity beyond role-based checks
- Slug immutability (preventing automatic regeneration)
- Platform-level admin features
- Invitation/multi-member onboarding flows

---

## Concrete Examples

### Future: Creating a Lead (Phase 1.4B+)

```typescript
// lib/server/validation.ts
export const leadCreateSchema = z.object({
  name: z.string().min(1).max(200),
  phone: z.string().trim().optional(),
  email: z.string().email().optional(),
  source: z.enum(["walk_in", "website", "referral", "social_media", "other"]).default("other"),
  notes: z.string().max(2000).optional(),
});

// lib/server/models.ts (using tenant convention)
const LeadSchema = new Schema({
  ...TENANT_ID_FIELD,
  name: { type: String, required: true },
  phone: { type: String },
  email: { type: String },
  source: { type: String, enum: ["walk_in", "website", "referral", "social_media", "other"], default: "other" },
  notes: { type: String },
  status: { type: String, enum: ["new", "contacted", "qualified", "lost", "converted"], default: "new" },
  createdBy: AUDIT_FIELDS.createdBy,
}, { timestamps: true });

LeadSchema.index({ instituteId: 1, createdAt: -1 });
LeadSchema.index({ instituteId: 1, status: 1 });

// lib/server/lead-service.ts
export async function createLead(ctx: AuthenticatedContext, data: LeadCreateInput) {
  return LeadModel.create({
    ...data,
    instituteId: resolveInstituteId(ctx),
    createdBy: resolveUserId(ctx),
  });
}

export async function getLeads(ctx: AuthenticatedContext) {
  return LeadModel.find(
    withInstituteScope(ctx)
  ).sort({ createdAt: -1 }).lean().exec();
}

export async function getLead(ctx: AuthenticatedContext, leadId: string) {
  const lead = await LeadModel.findOne(
    withInstituteScope(ctx, { _id: leadId })
  ).lean().exec();
  if (!lead) throw ApiError.NotFound("Lead not found.");
  return lead;
}

// app/api/leads/route.ts
export async function POST(req: Request) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    const body = await req.json();
    const validated = leadCreateSchema.parse(body);
    return createLead(ctx, validated);
  });
}
```
