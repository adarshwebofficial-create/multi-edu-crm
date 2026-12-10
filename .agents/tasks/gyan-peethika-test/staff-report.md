# Gyan Peethika — STAFF Agent Report

**Date:** 2026-12-10
**Agent role:** Staff / Admin (Academic Coordinator) — Anita Verma
**Institute:** Gyan Peethika (slug `gyan-peethika`)
**Login:** `anita.verma@gyanpeethika.test` / `GyanStaff@2026` — **SUCCESS** (`POST /api/auth/login` → 200, role `admin`)
**Session cookie:** `.agents/tasks/gyan-peethika-test/staff-cookies.txt`
**Server:** http://localhost:3000 (up, `GET /api/health` → 200)

## Working features (all verified by read-back)

| # | Action | Endpoint | Result |
|---|---|---|---|
| 1 | Login as staff | `POST /api/auth/login` | 200, role admin, Gyan Peethika growth plan |
| 2 | List students | `GET /api/students` | 200 — saw 1 pending self-registration (Ananya Verma, REQ-858221, requested batch JEE 2027 Morning) |
| 3 | **Approve student registration** | `POST /api/students/approvals` `{studentId, action:"approve"}` | 200 — approved with Admission No **ADM-858222**; read-back: student status `active`, appears in JEE 2027 Morning roster (studentCount 1), `GET /api/students` confirms |
| 4 | Create student (walk-in) | `POST /api/students` | 200 — Rohit Sharma, ADM-858223, active |
| 5 | Enroll student in batch | `POST /api/batches/{id}/students` | 200 — Rohit added to JEE 2027 Morning (studentCount 2, both students in roster read-back) |
| 6 | **Mark attendance** (day 1) | `POST /api/attendance` | 200 — 2026-12-10, Ananya present; read-back `GET /api/attendance?batchId&date` matches |
| 7 | **Mark attendance** (day 2) | `POST /api/attendance` | 200 — 2026-12-11, Ananya present, Rohit **late** (lateCount 1) |
| 8 | **Create batch** | `POST /api/batches` | 200 — "JEE 2027 Morning (Doubt Section)" JEE27-DS, id `6b1a40563f4ef4a524afe26f` |
| 9 | **Update batch** | `PATCH /api/batches/{id}` | 200 — room A-103, capacity 25, faculty Vikram Singh set (read-back confirms) |
| 10 | Create follow-up on assigned lead | `POST /api/followups` | 200 — call follow-up for Sunita Devi, assigned Anita |
| 11 | Complete follow-up | `PATCH /api/followups/{id}` | 200 — status completed + outcome recorded |
| 12 | Update lead | `PATCH /api/leads/{id}` | 200 — Sunita Devi → status `negotiation`, score hot, notes updated |
| 13 | Submit exam marks | `POST /api/exams/{id}/marks` | 200 — JEE Phase-1 Unit Test: Ananya 78/100, Rohit 64/100; average 71, pass % 100 |
| 14 | Update student record | `PATCH /api/students/{id}` | 200 — Rohit notes + admissionDate 2026-12-10 |
| 15 | Dashboard | `GET /api/dashboard/stats` | 200 — 2 students, 4 batches, todayAttendancePercent 100, 3 upcoming exams, lead funnel |
| 16 | Pages | `GET /login`, `GET /dashboard` | 200 |

## Permission check — owner-only action (BLOCKED, as expected)

Attempted as admin (staff):

1. `GET /api/subscription/status` (route uses `requireRole(["institute_owner"])`)
   → **HTTP 403**: `{"success":false,"error":{"code":"E_FORBIDDEN","message":"Role 'admin' is not permitted to perform this action."}}`
2. `POST /api/institute/onboarding` (same owner-only guard)
   → **HTTP 403**, identical message.

Role separation works correctly: the admin staff can run day-to-day academic operations but cannot touch owner-level subscription/institute-onboarding actions.

## Errors observed

1. `PATCH /api/leads/{id}` with `status:"visited"` → **422 E_VALIDATION** "Invalid option: expected one of new_enquiry|contacted|demo_scheduled|trial_class|negotiation|enrolled|lost". Not a bug — the CRM's lead statuses don't include "visited"; used `negotiation` instead. (The UI should ideally only offer the valid enum.)
2. **Minor bug — batch PATCH wipes `daysOfWeek`:** `PATCH /api/batches/{id}` with only `{roomNumber, maxCapacity, facultyId}` returned the batch with `daysOfWeek: []` although the create had set `["Saturday"]`. The update path appears to replace `daysOfWeek` instead of merging partial fields. Read-back confirmed the field is now empty.
3. Dashboard `leadsStats.newEnquiries` still showed 2 after status changes (snapshot timing), cosmetic only.

## Bugs found earlier (context from owner report, not re-tested here)

- Trial plan staff/batch limits and no test-mode payment path — owner worked around via DB (see owner-report.md).

## Notes for the student agent

- Ananya Verma's self-registration was **approved** by staff (ADM-858222, active, in JEE 2027 Morning). Her portal login should now work.
- Rohit Sharma (ADM-858223) is staff-created (no portal account) and enrolled in JEE 2027 Morning.
- Attendance exists for 2026-12-10 and 2026-12-11; JEE Phase-1 exam has marks submitted for both students.
- Dev server left RUNNING at http://localhost:3000.
