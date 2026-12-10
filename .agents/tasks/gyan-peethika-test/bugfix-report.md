# Gyan Peethika — Production Bugfix Report

Date: 2025-01-14  
Commit: `d741950` (branch: `main`)  
Build: `npm run build` → ✅ Compiled successfully, TypeScript passed (28 s), 82 static pages generated.

---

## FEAT-001 — Trial plan limits (CRITICAL) ✅ Already fixed in prior commit

**Root cause:** `createFaculty` counted the `institute_owner` membership against `maxStaff`, and `FREE_TRIAL` had `maxStaff: 1, maxBatches: 1`.

**Fix location:** `lib/server/faculty-service.ts`, `lib/plans.ts`, `app/(dashboard)/faculty/page.tsx`

**What was done (prior commit):**
- `createFaculty` now counts only `role: { $nin: ["student", "institute_owner"] }` memberships.
- `FREE_TRIAL_PLAN`: `maxStaff: 2, maxBatches: 3`; Starter: `maxStaff: 3, maxBatches: 5`.
- `handleAddStaffClick` in the faculty page filters out `role === "institute_owner"` from `activeCount`.

**Status:** Pre-existing in repo — confirmed not regressed by this run.

---

## FEAT-002 — Partial fee collection 500 (HIGH) ✅ Fixed

**Root cause:** `lib/server/fee-service.ts` `recordPayment` built `arrayFilters` for every installment, but `$set` only referenced installments actually touched. MongoDB rejects unused array filter identifiers with a 500.

**Files changed:** `lib/server/fee-service.ts`

**Fix:**
- Replaced the flat `feeDoc.installments.map(...)` arrayFilters with a dynamic derivation: parse `$[elemN]` identifiers from the keys already written into `installmentUpdates`, then build only those filters.
- Added `paidDate` write to installments that transition to `"paid"` status.

**Before:**
```ts
const arrayFilters = feeDoc.installments.map((inst) => ({
  [`elem${inst.installmentNumber}.installmentNumber`]: inst.installmentNumber,
}));
```

**After:**
```ts
const referencedElems = new Set<number>();
for (const key of Object.keys(installmentUpdates)) {
  const match = key.match(/\$\[elem(\d+)\]/);
  if (match) referencedElems.add(Number(match[1]));
}
const arrayFilters = Array.from(referencedElems).map((n) => ({
  [`elem${n}.installmentNumber`]: n,
}));
```

**Expected behaviour after fix:** Collecting a partial payment on a 3-installment fee plan returns 200 at every step; no 500 from MongoDB "identifier was not used" error.

---

## FEAT-003 — passingMarks revalidation (HIGH) ✅ Fixed

**Root cause:** Adding or editing questions recalculated `totalMarks` but left `passingMarks` untouched. An exam originally set at 100 marks / 40 passing, reduced to 6 marks by editing questions, kept `passingMarks = 40` — making every result `fail`. Also, the exam PATCH route accepted any `passingMarks` value without comparing it to `totalMarks`.

**Files changed:**
- `app/api/exams/[id]/questions/route.ts` (POST — add question)
- `app/api/exams/[id]/questions/[qid]/route.ts` (`recalcTotalMarks` helper)
- `app/api/exams/[id]/route.ts` (PATCH exam)

**Fix in POST questions route:** After recalculating `newTotal`, rescale:
```ts
newPassing = Math.max(1, Math.min(oldPassing, Math.round(oldPassing * newTotal / oldTotal)));
// written in the same findByIdAndUpdate as totalMarks
```

**Fix in recalcTotalMarks helper (PATCH/DELETE question):** Same rescaling logic applied before calling `findByIdAndUpdate`.

**Fix in exam PATCH route:** Load the existing exam, compute `effectiveTotal` (from body or DB), and return 422 `E_VALIDATION` if `passingMarks > effectiveTotal`.

**Expected behaviour:** Exam with totalMarks=100, passingMarks=40, then questions reduced to 6 marks → `passingMarks` becomes `max(1, min(40, round(40*6/100))) = max(1,2) = 2`. Student scoring 6/6 → `pass`. PATCH with `passingMarks: 999` → 422.

---

## FEAT-004 — Student session 403 (MEDIUM) ✅ Fixed

**Root cause:** `middleware.ts` blocked all API paths outside `/api/portal*`, `/api/notifications*`, and public prefixes for `role === "student"`. The session route (`/api/auth/session`) and logout route (`/api/auth/logout`) are role-agnostic but were caught by this block.

**Files changed:** `middleware.ts`

**Fix:** Added two more carve-outs in the student/parent branch condition:
```ts
!pathname.startsWith("/api/auth/session") &&
!pathname.startsWith("/api/auth/logout")
```

**Expected behaviour:** `GET /api/auth/session` → 200 with `role: "student"`. `POST /api/auth/logout` → 200. `GET /api/courses` → still 403 for students.

---

## FEAT-005 — PATCH /api/batches/{id} wipes daysOfWeek (MEDIUM) ✅ Fixed

**Root cause:** `batchUpdateSchema = batchCreateSchema.partial()` preserves Zod `.default()` values. An absent `daysOfWeek` parsed to `[]` (default), absent `maxCapacity` to `40`, and the service's `data[f] !== undefined` guard passed because `[]` and `40` are defined — writing them over the stored values.

**Files changed:** `lib/server/validation.ts`

**Fix:** Replaced the one-liner with an explicit schema where `daysOfWeek`, `maxCapacity`, and `status` carry no `.default()`:
```ts
export const batchUpdateSchema = z.object({
  name: z.string()....optional(),
  daysOfWeek: z.array(z.string()).optional(),   // no default
  maxCapacity: z.coerce.number().int().min(1).optional(), // no default
  status: z.enum(BATCH_STATUSES...).optional(), // no default
  ...
});
```

**Expected behaviour:** PATCH `{roomNumber, maxCapacity, facultyId}` on a batch with `daysOfWeek: ["Saturday"]` → 200, `daysOfWeek` unchanged. PATCH `{daysOfWeek: ["Monday"]}` → updates to `["Monday"]`.

---

## Summary

| Bug | Severity | Status |
|-----|----------|--------|
| FEAT-001 Trial plan limits | CRITICAL | ✅ Pre-existing fix confirmed |
| FEAT-002 Partial fee 500 | HIGH | ✅ Fixed & committed |
| FEAT-003 passingMarks revalidation | HIGH | ✅ Fixed & committed |
| FEAT-004 Student session 403 | MEDIUM | ✅ Fixed & committed |
| FEAT-005 batchUpdate wipes daysOfWeek | MEDIUM | ✅ Fixed & committed |

All fixes are additive/corrective. No existing Gyan Peethika records were deleted or modified. Build passes with zero TypeScript errors.
