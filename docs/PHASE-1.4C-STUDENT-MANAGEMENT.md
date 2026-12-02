# Phase 1.4C — Student Management & Admissions

**Status:** COMPLETE  
**Depends on:** Phase 1.2, 1.3, 1.4A, 1.4B  
**Implemented:** 2026-08-21

---

## Overview

Phase 1.4C implements the full Student Management module for Expecto EduCRM, including:
- Student CRUD (create, read, update, delete)
- Tenant-isolated MongoDB/Mongoose model with compound indexes
- Production-grade service layer with duplicate protection
- 6 REST API endpoints with RBAC enforcement
- Lead → Student atomic conversion using Mongoose transactions
- Fully rewired UI (Students list, detail page, Lead conversion modal)

---

## Architecture

### Tenant Isolation
- `instituteId` is **never** accepted from client input (body, query, or URL).
- All reads use `withInstituteScope(ctx, filter)`.
- All creates use `resolveInstituteId(ctx)`.
- Cross-tenant access returns **404** (not 403) — IDOR-safe.

### Authentication
- All endpoints require `requireAuthWithOnboarding()`.

### RBAC
| Action            | institute_owner | admin | counselor | teacher | accountant | super_admin |
|-------------------|:---:|:---:|:---:|:---:|:---:|:---:|
| List/View         | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Create/Update     | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ |
| Delete            | ✓ | ✓ | ✗ | ✗ | ✗ | ✓ |
| Convert Lead      | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ |

---

## Files

### New
| File | Purpose |
|------|---------|
| `lib/server/student-service.ts` | CRUD + convertLeadToStudent service |
| `app/api/students/route.ts` | GET list + POST create |
| `app/api/students/[id]/route.ts` | GET detail + PATCH + DELETE |
| `app/api/leads/[id]/convert/route.ts` | POST lead → student conversion |
| `docs/PHASE-1.4C-STUDENT-MANAGEMENT.md` | This file |

### Modified
| File | Change |
|------|--------|
| `lib/server/models.ts` | Added IStudent, StudentModel, STUDENT_STATUSES, STUDENT_GENDERS; added 3 optional conversion fields to ILead |
| `lib/server/validation.ts` | Added studentCreateSchema, studentUpdateSchema, studentListQuerySchema, leadConvertSchema |
| `app/(dashboard)/students/page.tsx` | Full rewrite — removed mock, wired real API, added enroll modal |
| `app/(dashboard)/students/[id]/page.tsx` | Full rewrite — removed mock, wired PATCH/DELETE, placeholder tabs |
| `app/(dashboard)/leads/page.tsx` | Added Convert to Student button + modal in drawer |

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/students | requireAuthWithOnboarding | Paginated student list with search/filter |
| POST | /api/students | requireAuthWithOnboarding | Create student |
| GET | /api/students/[id] | requireAuthWithOnboarding | Get student detail |
| PATCH | /api/students/[id] | requireAuthWithOnboarding | Update student (partial) |
| DELETE | /api/students/[id] | requireAuthWithOnboarding | Hard delete student |
| POST | /api/leads/[id]/convert | requireAuthWithOnboarding | Atomic lead → student conversion |

---

## MongoDB Schema

### students collection
```
{ instituteId, admissionNumber, firstName, lastName, phone, email?,
  dateOfBirth?, gender?, address?, guardianName?, guardianPhone?,
  guardianRelation?, stream?, board?, status, source?, admissionDate?,
  leadId?, notes?, createdBy?, updatedBy?, createdAt, updatedAt }
```

### Indexes
- `{ instituteId: 1, createdAt: -1 }` — default list sort
- `{ instituteId: 1, status: 1, createdAt: -1 }` — filtered lists
- `{ instituteId: 1, admissionNumber: 1 }` UNIQUE — per-institute uniqueness
- `{ instituteId: 1, phone: 1 }` — phone duplicate check
- `{ instituteId: 1, leadId: 1 }` — conversion lookup

### ILead additions (additive, all optional)
```
convertedToStudentId?: ObjectId
convertedAt?: Date
convertedBy?: ObjectId
```

---

## Conversion Flow

1. Read lead via `withInstituteScope` (404 if cross-tenant)
2. Guard: `status === "enrolled"` → 409 E_ALREADY_CONVERTED
3. Guard: `convertedToStudentId != null` → 409 E_ALREADY_CONVERTED
4. Phone duplicate check in same institute → 409 E_DUPLICATE_STUDENT
5. Generate `ADM-XXXX` admission number
6. **Mongoose session transaction:**
   - `StudentModel.create([{...}], { session })`
   - `LeadModel.findOneAndUpdate({ status: "enrolled", convertedToStudentId, convertedAt, convertedBy }, { session })`
7. Both writes commit or both roll back

---

## Admission Number

Format: `ADM-0001`, `ADM-0002`, etc.  
Generation: count-based (`COUNT + 1`, zero-padded to 4 digits minimum).  
Concurrency safety: `{ instituteId, admissionNumber }` unique compound index rejects duplicates at the DB level.

---

## Out of Scope (future phases)
- Batch management
- Fees, Attendance, Exams
- Documents upload
- WhatsApp automation
- AI scoring
- Student/parent portal
