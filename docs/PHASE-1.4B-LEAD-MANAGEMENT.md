# Phase 1.4B — Lead Management Foundation

**Status:** COMPLETE  
**Date:** August 12, 2026

---

## 1. Architecture Overview

Phase 1.4B implements the first real production-grade CRM module — **Lead Management** — on top of the Phase 1.4A multi-tenant foundation.

### Request Flow

```
Client Request
  ↓
API Route (app/api/leads/route.ts)
  ↓ requireAuthWithOnboarding() + role check
  ↓ Zod validation (leadCreateSchema / leadListQuerySchema)
  ↓
Service (lib/server/lead-service.ts)
  ↓ withInstituteScope() — tenant scoping
  ↓ validateLeadAssignee() — if assignedTo provided
  ↓
Mongoose Lead Model (lib/server/models.ts)
  ↓
MongoDB (instituteId always in query)
```

---

## 2. Lead Schema

```typescript
interface ILead {
  instituteId: ObjectId;     // Required — tenant ownership
  name: string;              // Required, 1–200 chars
  phone: string;             // Required, 7–30 chars
  email?: string;            // Optional, valid email
  course?: string;           // Optional, 0–200 chars
  source: LeadSource;        // Enum, default: "other"
  status: LeadStatus;        // Enum, default: "new_enquiry"
  score: LeadScore;          // Enum, default: "warm"
  notes?: string;            // Optional, 0–4000 chars
  assignedTo?: ObjectId;     // Optional, ref User
  nextFollowUpAt?: Date;     // Optional
  createdBy?: ObjectId;      // Audit — set on create
  updatedBy?: ObjectId;      // Audit — set on update
  createdAt: Date;           // Mongoose timestamps
  updatedAt: Date;           // Mongoose timestamps
}
```

---

## 3. Status Lifecycle

Preserves existing project terminology from `lib/data/types.ts`:

```
new_enquiry → contacted → demo_scheduled → trial_class → negotiation → enrolled
                                                                    ↘ lost (any stage)
```

| Status | Description |
|---|---|
| `new_enquiry` | Fresh lead, not yet contacted |
| `contacted` | Initial contact made |
| `demo_scheduled` | Demo/appointment arranged |
| `trial_class` | Attending trial classes |
| `negotiation` | Fee/terms negotiation |
| `enrolled` | Successfully converted |
| `lost` | Did not convert |

---

## 4. Source Values

| Value | Description |
|---|---|
| `walk_in` | Physical visit to institute |
| `whatsapp` | WhatsApp inquiry |
| `meta_ads` | Facebook/Instagram ads |
| `google_ads` | Google ads |
| `referral` | Word-of-mouth referral |
| `website` | Website form |
| `other` | Other/unspecified |

---

## 5. Score Values

| Value | Description |
|---|---|
| `hot` | High intent, likely to convert |
| `warm` | Moderate interest |
| `cold` | Low intent, needs nurturing |

---

## 6. API Endpoints

### Collection: `/api/leads`

| Method | Description | Roles |
|---|---|---|
| `GET` | List leads with pagination, search, filters | owner, admin, counselor, super_admin, teacher, accountant |
| `POST` | Create a new lead | owner, admin, counselor, super_admin |

### Individual: `/api/leads/[id]`

| Method | Description | Roles |
|---|---|---|
| `GET` | Get a single lead by ID | owner, admin, counselor, super_admin, teacher, accountant |
| `PATCH` | Update lead fields | owner, admin, counselor, super_admin |
| `DELETE` | Delete a lead (hard delete) | owner, admin, super_admin |

### Request/Response Examples

**POST /api/leads**
```json
// Request
{ "name": "Rahul Sharma", "phone": "9876543210", "course": "JEE Target", "source": "meta_ads", "score": "hot" }

// Response
{ "success": true, "data": { "id": "...", "name": "Rahul Sharma", "phone": "9876543210", ... } }
```

**GET /api/leads?page=1&limit=20&search=rahul&status=new_enquiry**
```json
{
  "success": true,
  "data": {
    "data": [{ "id": "...", "name": "Rahul", ... }],
    "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1, "hasNextPage": false, "hasPreviousPage": false }
  }
}
```

---

## 7. Tenant Isolation

Every lead query is scoped by `instituteId` from the authenticated membership context using `withInstituteScope()` from `lib/server/tenant.ts`.

### Mechanism

```typescript
// Service always uses:
LeadModel.findOne(withInstituteScope(ctx, { _id: leadId }))
// Which produces:
{ _id: leadId, instituteId: ctx.institute._id }
```

### Verified Behavior

- Institute A cannot see/modify/delete Institute B's leads
- Cross-tenant requests return **404** (not 403 — prevents information leakage)
- Client-supplied `instituteId` in request body is **always ignored** (Zod strips it)

---

## 8. Assignment Security

When `assignedTo` is provided in create/update:

1. Validate ObjectId format (regex)
2. Query Membership collection for `{ userId, instituteId, status: "active" }`
3. Verify membership exists in the **same institute**
4. Verify role is permitted (`institute_owner`, `admin`, `counselor`, `super_admin`)
5. Only then save the assignment

**Result:** Cross-institute assignment is rejected with `400 E_INVALID_ASSIGNEE`.

---

## 9. Validation

### Client-Facing Schemas (in `validation.ts`)

- `leadCreateSchema` — required: name, phone; optional: email, course, source, status, score, notes, assignedTo, nextFollowUpAt
- `leadUpdateSchema` — all fields optional (partial update)
- `leadListQuerySchema` — page, limit, search, status, source, score, assignedTo, sortBy, sortDir

**Critical:** No schema exposes `instituteId`, `createdAt`, `updatedAt`, `createdBy`, or `updatedBy` for client control.

---

## 10. Database Indexes

| Index | Purpose |
|---|---|
| `{ instituteId: 1 }` | Basic tenant lookup (via TENANT_ID_FIELD) |
| `{ instituteId: 1, createdAt: -1 }` | Default list sorting |
| `{ instituteId: 1, status: 1, createdAt: -1 }` | Status-filtered list |
| `{ instituteId: 1, score: 1 }` | Score-filtered queries |
| `{ instituteId: 1, assignedTo: 1 }` | Find leads by assigned counselor |
| `{ instituteId: 1, nextFollowUpAt: 1 }` | Follow-up queries |

All indexes are tenant-scoped. No global unique constraints.

---

## 11. Pagination

Server-side offset pagination:

- **Default limit:** 20
- **Maximum limit:** 100
- **Response:** Includes `pagination` object with `page`, `limit`, `total`, `totalPages`, `hasNextPage`, `hasPreviousPage`

---

## 12. Search

Searches across `name`, `phone`, `email`, and `course` fields.

- User input is **regex-escaped** to prevent ReDoS attacks
- Case-insensitive matching via `$regex` with `$options: "i"`
- No arbitrary MongoDB operators exposed to client

---

## 13. RBAC Matrix

| Action | institute_owner | admin | counselor | teacher | accountant | student | parent |
|---|---|---|---|---|---|---|---|
| List leads | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |
| Create lead | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Update lead | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Delete lead | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Assign lead | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |

---

## 14. UI Integration

The existing `/leads` page is connected to the real API:

- **List:** `GET /api/leads` with search (300ms debounce)
- **Create:** Modal form → `POST /api/leads`
- **Edit:** Detail drawer → Edit button → `PATCH /api/leads/[id]`
- **Delete:** Confirmation dialog → `DELETE /api/leads/[id]`
- **Drag-and-drop status change:** `PATCH /api/leads/[id]` with new status
- **Loading state:** Spinner during API fetch
- **Empty state:** "No leads yet" message with Add Lead CTA
- **Error state:** Error message with Retry button

Existing UI elements preserved: Kanban view, Table view, pipeline flow bar, search, lead score badges, source labels, WhatsApp/Call actions.

---

## 15. Files Created / Modified

### Created

| File | Purpose |
|---|---|
| `lib/server/lead-service.ts` | Lead business logic (CRUD, assignee validation, DTO) |
| `app/api/leads/route.ts` | GET (list) + POST (create) endpoints |
| `app/api/leads/[id]/route.ts` | GET (detail) + PATCH (update) + DELETE endpoints |
| `docs/PHASE-1.4B-LEAD-MANAGEMENT.md` | This documentation |

### Modified

| File | Change |
|---|---|
| `lib/server/models.ts` | Added Lead Mongoose model, enums, indexes |
| `lib/server/validation.ts` | Added leadCreateSchema, leadUpdateSchema, leadListQuerySchema |
| `app/(dashboard)/leads/page.tsx` | Connected to real API, removed mock dependency |

### Not Modified

- `lib/data/mock.ts` — preserved (other pages still depend on it)
- `lib/data/types.ts` — preserved (UI types still used by dashboard/mock)
- `lib/server/tenant.ts` — unchanged from Phase 1.4A
- `lib/server/auth.ts` — unchanged
- `middleware.ts` — unchanged
- All other dashboard pages — unchanged

---

## 16. Test Results

| # | Test | Result |
|---|---|---|
| 1 | Signup Institute A | **PASS** |
| 2 | Signup Institute B | **PASS** |
| 3 | Onboarding Institute A | **PASS** |
| 4 | Onboarding Institute B | **PASS** |
| 5 | Create Lead A | **PASS** |
| 6 | Create Lead B | **PASS** |
| 7 | List leads A (sees only own) | **PASS** |
| 8 | List leads B (sees only own) | **PASS** |
| 9 | A cannot GET B's lead (IDOR) | **PASS** |
| 10 | B cannot GET A's lead (IDOR) | **PASS** |
| 11 | A cannot PATCH B's lead | **PASS** |
| 12 | B cannot PATCH A's lead | **PASS** |
| 13 | A cannot DELETE B's lead | **PASS** |
| 14 | B cannot DELETE A's lead | **PASS** |
| 15 | Client instituteId override blocked | **PASS** |
| 16 | PATCH instituteId stripped | **PASS** |
| 17 | Search by name | **PASS** |
| 18 | Status filter | **PASS** |
| 19 | Source filter | **PASS** |
| 20 | Pagination | **PASS** |
| 21 | Unauthenticated GET blocked | **PASS** |
| 22 | Unauthenticated POST blocked | **PASS** |
| 23 | Incomplete onboarding user blocked | **PASS** |
| 24 | Phase 1.3: Incomplete → onboarding redirect | **PASS** |
| 25 | Phase 1.3: Complete user → dashboard | **PASS** |

**Final: 25 PASS / 0 FAIL / 0 SKIP**

---

## 17. Known Limitations

1. **No assignedTo in create/edit form** — The UI form doesn't currently include a counselor selector dropdown. The `assignedTo` field is fully supported in the API and service layer.
2. **No soft delete** — Leads are permanently deleted. Deferred to a future phase.
3. **No lead activity history** — Documented but not implemented.
4. **No automated follow-up reminders** — `nextFollowUpAt` is stored but no notification engine exists yet.
5. **Drag-and-drop is optimistic** — Status change on drag updates UI immediately; if PATCH fails, UI becomes stale until next refresh.
6. **Search is debounced 300ms** — Not real-time; acceptable for this phase.
7. **Mock data still exists** — `lib/data/mock.ts` is preserved for dashboard and other pages. Only the leads page no longer imports mock leads.

---

## 18. Deferred Features

| Feature | Deferred To |
|---|---|
| Lead → Student conversion | Student/Admissions phase |
| Lead activity timeline | Activity/Communication phase |
| Automated follow-up reminders | Communication/Automation phase |
| AI lead scoring | Future optimization phase |
| Duplicate detection/merging | Future lead management phase |
| CSV import/export | Future data management phase |
| Bulk operations | Future lead management phase |
| AssignedTo counselor selector in UI | Next UI iteration |
| Lead funnel chart from real data | Dashboard integration phase |

---

## 19. Production Concerns Discovered

1. **Slug regeneration on institute name change** — Still flagged from Phase 1.3. When public URLs are introduced, this will break external links.
2. **`requireRole` double auth** — The current pattern calls `requireAuthWithOnboarding()` (which calls `requireAuth()`) and then does a role check inline. The existing `requireRole()` function also calls `requireAuth()` internally, causing a redundant DB query if used. Future optimization: create `requireRoleWithOnboarding(roles)`.
3. **No rate limiting** — API endpoints have no rate limiting. Should be added before production.
