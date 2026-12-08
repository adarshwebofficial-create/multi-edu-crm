# Batches, Courses, Tests & Results — Investigation Report

> Read-only investigation. No code changes were made.

---

## Summary (Answer First)

| Question | Answer |
|---|---|
| Is "Batches & Courses" one sidebar item? | **Yes** — single item labelled "Batches & Courses" pointing to `/batches` |
| Is "Tests & Results" one sidebar item? | **Yes** — single item labelled "Tests & Results" pointing to `/exams` |
| Does a **Courses** page exist? | **No** — there is no `/courses` page, no Course model, no `/api/courses` route |
| Does a **Tests/Exams** page exist? | **Yes** — `app/(dashboard)/exams/page.tsx` is fully built |
| Does a **Results** page exist (admin)? | **No separate page** — results are embedded inside the exams page |
| Does a student **Results** portal page exist? | **Yes** — `app/(portal)/portal/results/page.tsx` exists and works |
| Course model in MongoDB? | **No** — `course` is just a plain string field on the `Batch` model |
| Exam/Result model? | **Yes** — `ExamModel` with embedded `results` array (no separate collection) |

---

## 1. Sidebar Navigation

### Dashboard sidebar — `components/shared/Sidebar.tsx`

The `ALL_NAV_ITEMS` array (line ~27) defines:

```
{ label: "Batches & Courses", href: "/batches",  icon: PiCalendarBlank }
{ label: "Tests & Results",   href: "/exams",    icon: PiExam,  requiredFeature: "examsAndResults" }
```

Both are **single combined items**. There is no `/courses` or `/results` route in the sidebar at all.

`ROLE_NAV` in `lib/auth.tsx` (lines 90–99):
- `institute_owner`, `admin`, `super_admin`: see both `/batches` and `/exams`
- `teacher`: sees `/batches` and `/exams`
- `counselor`, `accountant`: do NOT see `/batches` or `/exams`

### Student portal — `app/(portal)/PortalLayoutClient.tsx`

Portal nav items (lines ~72–80):
```
Overview → /portal
Attendance → /portal/attendance
My Fees → /portal/fees
Results → /portal/results      ← exists and works
Documents → /portal/documents
Materials → /portal/materials
Announcements → /portal/announcements
```

The student portal already has **Results as a separate tab** and it is fully functional.

---

## 2. Existing Pages

### `app/(dashboard)/batches/page.tsx` ✅ EXISTS
- Full list page with search, batch cards showing capacity fill, faculty, timing.
- Create Batch modal with fields: name, code, course (free text), stream, subject, timing, daysOfWeek, maxCapacity, roomNumber.
- Plan limit enforced (maxBatches per plan).
- Title reads "Batches & Courses" but only shows batches.
- **No course management UI of any kind.**

### `app/(dashboard)/batches/[id]/page.tsx` ✅ EXISTS
- Batch detail page with tabs: Roster, Schedule & Details, Faculty & Room.
- Enroll/remove students, edit batch fields, delete batch.
- **No link to exams for this batch, no course-level view.**

### Courses page — ❌ DOES NOT EXIST
No file at any path like `app/(dashboard)/courses/...`. The concept of "course" only exists as a free-text string field on `IBatch.course`.

### `app/(dashboard)/exams/page.tsx` ✅ EXISTS (fully built)
- Left panel: list of scheduled tests.
- Right panel: results detail with per-student marks table.
- Create exam modal: pick batch, title, subject, date, totalMarks, passingMarks.
- Enter/edit marks inline (absent checkbox + score input).
- Delete exam.
- Plan lock (requires `examsAndResults` feature = Starter+).

### Results page (admin) — ❌ DOES NOT EXIST as a separate page
Results are embedded inside `/exams`. There is no standalone `/results` route under `(dashboard)`.

### `app/(dashboard)/results/...` — ❌ NOT FOUND

---

## 3. MongoDB Models (`lib/server/models.ts`)

### Course model — ❌ DOES NOT EXIST
No `CourseSchema`, no `CourseModel`. The word "course" appears only as:
- `IBatch.course: string` — required text field on batch (e.g. "JEE Main", "NEET")
- `ILead.course?: string` — optional text on lead

### Batch model — ✅ EXISTS (`IBatch`)
Key fields:
```typescript
instituteId: ObjectId   // tenant scope
name: string            // required
code?: string
course: string          // required — free-text, NOT a ref to Course collection
stream?: string
subject?: string
timing?: string
daysOfWeek: string[]
roomNumber?: string
maxCapacity: number
startDate?: Date
endDate?: Date
status: "upcoming"|"active"|"completed"|"archived"
facultyId?: ObjectId    // ref → User
studentIds: ObjectId[]  // ref → Student (enrolled students)
```
Batch does NOT reference a Course model. "course" is just a label string.

### Exam model — ✅ EXISTS (`IExam`)
```typescript
instituteId: ObjectId   // tenant scope
batchId: ObjectId       // ref → Batch (required)
title: string
subject: string
examDate: Date
totalMarks: number
passingMarks: number
results: IExamResult[]  // EMBEDDED array — no separate ExamResult collection
```

### ExamResult — embedded sub-document inside Exam
```typescript
studentId: ObjectId     // ref → Student
marksObtained: number
isAbsent: boolean
remarks?: string
```
There is **no separate `ExamResult` collection**. Results live inside the `Exam` document.

### Relationships
```
Institute
  └─ Batch (many, via instituteId)
       ├─ studentIds[] → Student
       ├─ facultyId → User
       └─ Exam (many, via batchId)
              └─ results[].studentId → Student
```
Student does not hold a direct `batchId` reference; enrollment is tracked via `Batch.studentIds[]` (and `Student.batchHistory[]` for history).

---

## 4. Existing APIs

### `/api/batches` — ✅ FULL CRUD
| Method | File | Operation |
|---|---|---|
| GET | `app/api/batches/route.ts` | List batches (search, filter) |
| POST | `app/api/batches/route.ts` | Create batch |
| GET | `app/api/batches/[id]/route.ts` | Get single batch with students populated |
| PATCH | `app/api/batches/[id]/route.ts` | Update batch |
| DELETE | `app/api/batches/[id]/route.ts` | Delete batch |
| POST | `app/api/batches/[id]/students/route.ts` | Enroll students |
| DELETE | `app/api/batches/[id]/students/route.ts` | Remove student |

### `/api/courses` — ❌ DOES NOT EXIST

### `/api/exams` — ✅ FULL CRUD + marks
| Method | File | Operation |
|---|---|---|
| GET | `app/api/exams/route.ts` | List exams (optional ?batchId filter) |
| POST | `app/api/exams/route.ts` | Create exam (plan-gated) |
| GET | `app/api/exams/[id]/route.ts` | Get single exam with results |
| DELETE | `app/api/exams/[id]/route.ts` | Delete exam |
| POST | `app/api/exams/[id]/marks/route.ts` | Submit/update student marks |

No `PATCH /api/exams/[id]` for editing exam metadata (title, date, marks ceiling). Once created, only the results can be updated.

### `/api/results` — ❌ DOES NOT EXIST
Results are part of the exam document; accessed via `/api/exams/[id]/marks`.

### `/api/portal/results` — ✅ EXISTS
GET — returns all exam results for the authenticated student. Used by portal.

---

## 5. Portal (Student Side)

### `app/(portal)/portal/page.tsx` ✅
- Fetches `/api/portal/me` and `/api/portal/results`.
- Shows "Recent Results" widget (up to 4 items) with link to `/portal/results`.
- Shows last score in quick stats card.

### `app/(portal)/portal/results/page.tsx` ✅
- Full results list table: test name, date, marks, percentage, pass/fail badge.
- Fetches `/api/portal/results`.
- Functional but plain — no styling on the `<table>` (no CSS classes on `<th>`, `<td>`, `<tr>`).

### `lib/server/portal-service.ts`
- `getPortalResults(ctx)` — ✅ queries ExamModel for all exams where `results.studentId` matches, returns structured array with percent and status.
- `getPortalMe(ctx)` — ✅ includes `lastResult` (last exam score).
- `getPortalAttendance(ctx)` — ✅ separate function.
- **No `getPortalExams()` function** (not needed — students only see results, not the exam schedule management screen).

---

## 6. Batch Page Functionality — Detailed

### `batches/page.tsx` CRUD capabilities:
- **List**: grid of cards with capacity fill bar, faculty, timing, days.
- **Create**: modal form — name, code, course (text), stream, subject, timing picker, days checkboxes, capacity, room.
- **No edit on list page** — must navigate to `/batches/[id]` to edit.
- **No delete on list page** — same, navigate to detail.
- **No course management** — "course" is just a text label.

### `batches/[id]/page.tsx` CRUD capabilities:
- **View**: header with batch info + capacity bar.
- **Edit** (inline): name and timing only via edit mode on header; full form via tabs.
- **Delete**: batch delete with confirm.
- **Roster tab**: enroll students (search modal), remove students.
- **Schedule & Details tab**: read-only display (code, course, timing, days, capacity, room).
- **Faculty & Room tab**: read-only display of assigned faculty.
- **No exam linking** from batch detail — no "View Tests for this Batch" section.

---

## 7. Gaps Assessment

### Courses — What is missing?
Everything. No model, no API, no page. "Course" today is a free-text field on Batch. The user wants **Courses to be a separate entity** with its own management page.

**What needs to be built:**
- [ ] MongoDB `Course` model (name, description, duration, subjects, fees reference, status)
- [ ] `lib/server/course-service.ts` — CRUD
- [ ] `/api/courses` routes (GET list, POST, GET/PATCH/DELETE by id)
- [ ] `app/(dashboard)/courses/page.tsx` — list + create
- [ ] `app/(dashboard)/courses/[id]/page.tsx` — detail / edit
- [ ] Update `Batch` model to optionally reference a `courseId` (keep `course: string` for backward compat)
- [ ] Sidebar nav item "Courses" at `/courses` added to `ALL_NAV_ITEMS` in `Sidebar.tsx`
- [ ] Add `/courses` to `ROLE_NAV` in `lib/auth.tsx`

### Tests/Exams — What is missing?
The page `/exams` exists and is functional. What the user wants is for it to be **separated from "Tests & Results"** and renamed cleanly to just **"Tests"** (or "Exams") in the sidebar, with **Results** becoming a separate page.

**What needs to be built / changed:**
- [ ] Rename sidebar item from "Tests & Results" → "Tests" (keeps `/exams` route)
- [ ] New sidebar item "Results" pointing to `/results`
- [ ] `app/(dashboard)/results/page.tsx` — a results-focused view: cross-batch results summary, student ranking, subject-wise analysis. Currently this data is on the exams page but only per-exam.
- [ ] Optionally: add a `PATCH /api/exams/[id]` route for editing exam metadata (title, subject, date, marks) — currently missing.
- [ ] Add `/results` to `ROLE_NAV` in `lib/auth.tsx`

### Results (Admin) — What is missing?
A dedicated `/results` page for the admin/owner that shows:
- All results across all batches / all exams
- Filtering by batch, subject, date range
- Student performance trends
- Currently no such page exists; results are only viewable per-exam on `/exams`

---

## 8. Conclusions & Recommendations

### What exists and works (do NOT break)
1. `/batches` — full CRUD, stable, batch detail with roster management.
2. `/exams` — fully built with marks entry and class statistics.
3. `/portal/results` — student results view is complete and functional.
4. `ExamModel` + `exam-service.ts` + `portal-service.getPortalResults()` — solid, no rework needed.

### Recommended separation plan

#### Split 1: Batches ↔ Courses
- **Keep** `/batches` as-is for batch management.
- **Add** `/courses` as a new entity. A Course is a "programme catalogue" (JEE Target, NEET Foundation, etc.) with fee structure. Batches can optionally link to a Course.
- Sidebar: rename "Batches & Courses" → two items: **"Batches"** + **"Courses"**.

#### Split 2: Tests ↔ Results
- **Keep** `/exams` for test scheduling + marks entry. Rename sidebar label to **"Tests"**.
- **Add** `/results` as a new read-only analytics page showing aggregate results across batches. Sidebar: new item **"Results"**.
- The existing exam detail marks table on `/exams` can stay — it serves marks-entry. The new `/results` page serves reporting.
- No schema changes needed; `/results` reads from `ExamModel`.

### Implementation order (by dependency)
1. **Courses model + API** (new, no dependency)
2. **Courses page** (depends on API)
3. **Results page** (depends on existing ExamModel — simple read-only view)
4. **Sidebar reorganisation** (rename labels + add new hrefs to `ALL_NAV_ITEMS` and `ROLE_NAV`)
5. **Batch ↔ Course linking** (optional enhancement — Batch gets `courseId?: ObjectId` field)

### Files that will need to change
| File | Change |
|---|---|
| `lib/server/models.ts` | Add `CourseSchema` + `CourseModel` |
| `lib/server/course-service.ts` | New file — CRUD operations |
| `lib/server/validation.ts` | New zod schemas: `courseCreateSchema`, `courseUpdateSchema` |
| `app/api/courses/route.ts` | New — GET list + POST |
| `app/api/courses/[id]/route.ts` | New — GET + PATCH + DELETE |
| `app/(dashboard)/courses/page.tsx` | New — course list + create modal |
| `app/(dashboard)/courses/[id]/page.tsx` | New — course detail + edit |
| `app/(dashboard)/results/page.tsx` | New — cross-batch results analytics |
| `components/shared/Sidebar.tsx` | Update `ALL_NAV_ITEMS`: split labels, add `/courses` and `/results` |
| `lib/auth.tsx` | Update `ROLE_NAV`: add `/courses` and `/results` to relevant roles |

### Files that do NOT need changes
- `lib/server/exam-service.ts` — keep as-is
- `app/(dashboard)/exams/page.tsx` — keep as-is (just rename sidebar label)
- `app/(portal)/portal/results/page.tsx` — works, only needs style polish
- All `/api/batches` and `/api/exams` routes — no changes needed
