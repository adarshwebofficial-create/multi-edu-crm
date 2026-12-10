# Implementation Plan — Gyan Peethika Production Bugfixes

Project: expecto-edu-crm (Next.js 16 App Router, TypeScript, Mongoose/MongoDB, Redis sessions).
Repo: c:\Users\Adarsh\Desktop\agency\multi-edu-crm\expecto-edu-crm
Build: `npm run build` (must pass before every commit). No unit test framework exists; per-bug verification is `npm run build` + live API checks against a dev server (`npm run dev`, http://localhost:3000, Origin header `http://localhost:3000` required on POST/PATCH). Reusable sessions: `.agents/tasks/gyan-peethika-test/{owner,staff,student}-cookies.txt`. Preserve all existing Gyan Peethika data.

The five fixes decompose into 5 independent features (FEAT-001..005 under `.agents/tasks/gyan-peethika-bugfix/`). Order below is by severity/dependency; they are technically independent of each other.

---

- [ ] 1. FEAT-001 (fix, CRITICAL) — Trial plan limits block institute setup.
      Root cause: `lib/server/faculty-service.ts` `createFaculty` counts ALL active memberships (including the institute_owner) against `maxStaff`, and `lib/plans.ts` sets trial `maxStaff: 1, maxBatches: 1`, so a fresh trial can add zero staff and one batch.
      Fix: (a) in `createFaculty`, count only non-owner staff (`role: { $nin: ["student", "institute_owner"] }`) and rephrase the limit to mean staff seats beyond the owner; (b) in `lib/plans.ts`, set FREE_TRIAL `maxStaff: 2, maxBatches: 3`; raise Starter to `maxStaff: 3, maxBatches: 5` (paid strictly above trial); Growth stays 5/10, Enterprise Infinity; (c) update the `highlights` strings for trial/starter to match new limits; (d) in `app/(dashboard)/faculty/page.tsx` `handleAddStaffClick`, exclude the owner membership from `activeCount` (listFaculty already returns role — filter out `role === "institute_owner"`).
      Files: lib/server/faculty-service.ts, lib/plans.ts, app/(dashboard)/faculty/page.tsx
      Verify: `npm run build` passes. On a dev server, set an institute's subscription to `trial` in Mongo (or use one), then `POST /api/faculty` twice as owner → both 200; `POST /api/batches` 3 times → 200, 4th → 403 E_PLAN_LIMIT_REACHED.

- [ ] 2. FEAT-002 (fix, HIGH) — Partial fee collection 500 (Mongo arrayFilters).
      Root cause: `lib/server/fee-service.ts` `recordPayment` builds `arrayFilters` for EVERY installment, but `$set` only references `installments.$[elemN]` for installments actually touched; MongoDB rejects unused array filters ("identifier 'elem2' was not used"), so any payment that doesn't cover all installments returns 500.
      Fix: derive the arrayFilters from the installment numbers actually present in `installmentUpdates` keys (parse `elemN` from the built update map) instead of mapping over all installments. Also set `paidDate` on installments that reach `paid` status. Keep the existing atomic `findOneAndUpdate` + `$inc` pattern; no ledger rewrite.
      Files: lib/server/fee-service.ts
      Verify: `npm run build` passes. Assign a 3-installment fee plan to a test student, then `POST /api/fees/collect` with ~1/3 of net payable (Origin + staff cookies) → 200, installment 1 `partial`, `paidAmount`/`dueAmount` correct, status `partial`; collect remainder in two more calls → final status `paid`, no 500 at any step.

- [ ] 3. FEAT-003 (fix, HIGH) — passingMarks not revalidated when questions change totalMarks.
      Root cause: `app/api/exams/[id]/questions/route.ts` (POST) and `app/api/exams/[id]/questions/[qid]/route.ts` (`recalcTotalMarks`) recompute `exam.totalMarks` from question marks but never touch `passingMarks`, so a 100-mark exam edited to 6 marks keeps passingMarks=40 and every perfect score is `fail`. Also `app/api/exams/[id]/route.ts` PATCH accepts `passingMarks` without checking it against the (possibly recomputed) `totalMarks`.
      Fix: after every totalMarks recalculation, rescale+clamp passingMarks proportionally: `newPassing = Math.max(1, Math.min(oldPassing, Math.round(oldPassing * newTotal / oldTotal)))` when oldTotal > 0, else clamp to newTotal (write both in the same `findOneAndUpdate`). In the exam PATCH route, load the exam first and reject `passingMarks > totalMarks` with 422 `E_VALIDATION`. Result evaluation (`lib/server/portal-service.ts`, `lib/server/results-service.ts`) reads `exam.passingMarks` live, so no further change needed there once values are consistent.
      Files: app/api/exams/[id]/questions/route.ts, app/api/exams/[id]/questions/[qid]/route.ts, app/api/exams/[id]/route.ts
      Verify: `npm run build` passes. Create exam total=100 passing=40, add questions worth 6 → read-back shows totalMarks 6, passingMarks 2 (40% of 6, min 1). Student submits 6/6 → `GET /api/portal/results` shows `pass`. PATCH exam with passingMarks 999 → 422.

- [ ] 4. FEAT-004 (fix, MEDIUM) — GET /api/auth/session 403 for students.
      Root cause: `middleware.ts` blocks role student/parent from every API path that is not `/api/portal*`, public, or `/api/notifications*` — the session route itself (`app/api/auth/session/route.ts`, which is role-agnostic and correct) never runs. Student logout (`POST /api/auth/logout`) is blocked by the same branch.
      Fix: in the student/parent branch of `middleware.ts`, add `/api/auth/session` and `/api/auth/logout` to the allowed prefixes (same style as the existing `/api/notifications` carve-out, with a comment). Keep every other non-portal path blocked.
      Files: middleware.ts
      Verify: `npm run build` passes. With student-cookies: `GET /api/auth/session` → 200 with role `student`; `POST /api/auth/logout` (Origin header) → 200. Student still gets 403 on `GET /api/courses`.

- [ ] 5. FEAT-005 (fix, MEDIUM) — PATCH /api/batches/{id} wipes daysOfWeek.
      Root cause: `lib/server/validation.ts` line 277 `batchUpdateSchema = batchCreateSchema.partial()` — Zod keeps each field's `.default()` when partial()ing, so an absent `daysOfWeek` parses to `[]` (and absent `maxCapacity` to 40, also silently destructive); `updateBatch` then sees a defined value and `$set`s it, wiping the stored data.
      Fix: define `batchUpdateSchema` explicitly (not via `.partial()`): all fields optional, NO defaults on `daysOfWeek`, `maxCapacity`, `status`. `updateBatch`'s `data[f] !== undefined` guard then correctly skips omitted fields.
      Files: lib/server/validation.ts
      Verify: `npm run build` passes. Create batch with `daysOfWeek: ["Saturday"]`, PATCH with only `{roomNumber, maxCapacity, facultyId}` → 200 and `daysOfWeek` still `["Saturday"]`; PATCH with `daysOfWeek: ["Monday"]` explicitly → updates to `["Monday"]`.

---

## Cross-feature integration verification (convergence step)

Run `npm run build`; then on a dev server, as owner/staff/student with the saved cookies re-run the key flows: staff creation on a trial-plan institute, partial fee collection on a 3-installment plan, exam question-add → student submit → pass status, student `GET /api/auth/session`, batch PATCH round-trip. All must behave per the acceptance criteria in the FEAT files. No existing Gyan Peethika records may be deleted; fixes are additive/corrective only.
