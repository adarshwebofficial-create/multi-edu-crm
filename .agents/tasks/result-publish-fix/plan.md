# Implementation Plan — Result Visibility Bug Fix + Publish Results Feature

## Background

**Bug:** `getPortalResults` in `lib/server/portal-service.ts` returns every exam result
to the student regardless of the exam's `showResultsImmediately` flag. The model already
has the field (`showResultsImmediately: Boolean, default: true`), but the portal service
never checks it.

**Feature:** A "Publish Results" action (distinct from "Publish Test") that lets the
owner/teacher manually release results to students and simultaneously sends WhatsApp
notifications to the student and their guardian.

The IExam model already has `isPublished` / `publishedAt` for exam visibility and
`showResultsImmediately` for auto-show behaviour. We add a new boolean field
`resultsPublished` (default `false`) to control the manual publish gate.

---

## Implementation Plan

- [ ] 1. Add `resultsPublished` field to the Exam model and interface.
      Add `resultsPublished: boolean` (default `false`) and `resultsPublishedAt?: Date`
      to both `IExam` interface and `ExamSchema` in `lib/server/models.ts`. This field
      is the gate: student sees results only when `showResultsImmediately === true` OR
      `resultsPublished === true`.
      Files: `lib/server/models.ts`
      Verify: `npm run build` — TypeScript compiles with no errors.

- [ ] 2. Fix `getPortalResults` to respect the publish gate.
      In `lib/server/portal-service.ts`, update `getPortalResults` so that for each
      exam it checks: if `exam.showResultsImmediately === false` AND
      `exam.resultsPublished !== true`, return a placeholder row with
      `{ examId, title, subject, examDate, published: false }` instead of score data.
      If the student has no result row at all in `exam.results`, skip the exam entirely
      (unchanged behaviour). Owner / staff routes are unaffected — this is portal-only.
      Files: `lib/server/portal-service.ts`
      Verify: `npm run build` — TypeScript compiles with no errors.

- [ ] 3. Update the portal results page UI to handle unpublished rows.
      In `app/(portal)/portal/results/page.tsx`, if a result row has `published === false`,
      render that row's Score/% /Status cells as "—" with a small label
      "Result pending" in a neutral badge instead of showing marks. The exam title and
      date still show so the student can see the exam exists.
      Files: `app/(portal)/portal/results/page.tsx`
      Verify: `npm run build` — no TypeScript/JSX errors.

- [ ] 4. Update the exam submission response UI for `showResultsImmediately === false`.
      In `app/(portal)/portal/exams/[id]/take/page.tsx`, the submitted screen already
      branches on `submitResult.showResults`. When `showResults === false`, the message
      currently reads "Your teacher will review and announce results." — this is already
      correct. No code change needed here, but confirm the submit API (`app/api/portal/
      exams/[id]/submit/route.ts`) correctly sets `showResults = Boolean(exam.showResultsImmediately)`.
      It already does. Document this in findings only.
      Files: none (audit only)
      Verify: `npm run build` passes.

- [ ] 5. Create the POST `/api/exams/[id]/publish-results` endpoint.
      Create `app/api/exams/[id]/publish-results/route.ts`. Allowed roles:
      `institute_owner`, `admin`, `teacher`, `super_admin`. The handler:
        a. Finds the exam by id+instituteId.
        b. Sets `resultsPublished = true`, `resultsPublishedAt = new Date()`.
        c. Fetches all students in the exam's batch, then for each student that has a
           result row in `exam.results`, sends two WhatsApp messages via
           `triggerInstituteWhatsAppAlert` (ruleKey `"resultAlert"`): one to
           `student.phone` and one to `student.guardianPhone` (if present and different).
        d. Message template for student:
           ```
           📊 *Result Published — {examTitle}*

           Dear {studentName},
           Your result for *{examTitle}* has been published by {instituteName}.

           🎯 Score: {marksObtained}/{totalMarks}
           ✅ Status: {Pass/Fail/Absent}

           Login to view your detailed result:
           {NEXT_PUBLIC_APP_URL}/portal/results

           — {instituteName}
           ```
           For parent, replace "Dear {studentName}" with
           "Dear Parent/Guardian of {studentName}".
        e. Returns `{ resultsPublished: true, notifiedCount: N }`.
      Use `getServerEnv().NEXT_PUBLIC_APP_URL` from `lib/server/env.ts` for the portal URL.
      Files: `app/api/exams/[id]/publish-results/route.ts`
      Verify: `npm run build` — no TypeScript errors.

- [ ] 6. Add "Publish Results" button to the owner/teacher exam management UI.
      In `app/(dashboard)/exams/page.tsx`:
        a. Add `resultsPublished?: boolean` to the `ApiExam` interface.
        b. Add `publishResultsLoading` boolean state.
        c. In the Summary Card action bar, after the existing "Publish Test" / "Unpublish"
           button, add a new "Publish Results" button that is shown only when
           `currentExam.isPublished === true` and `currentExam.showResultsImmediately === false`
           and `currentExam.resultsPublished !== true`. When already published, show a
           disabled "Results Published ✓" label instead.
        d. The handler shows a `window.confirm` dialog:
           "Publish results for all students in this exam? They will receive a WhatsApp
           notification. This cannot be undone."
           On confirm: POST to `/api/exams/{id}/publish-results`, then call `fetchExams()`
           and show `savedToast` = "Results published and students notified via WhatsApp."
        e. The `/api/exams` list endpoint (via `exam-service.ts` → `toPublicExam`) must
           expose `resultsPublished`. Add it to the return object in `toPublicExam` in
           `lib/server/exam-service.ts`.
      Files: `app/(dashboard)/exams/page.tsx`, `lib/server/exam-service.ts`
      Verify: `npm run build` — no TypeScript/JSX errors.

---

## Key Facts Found During Investigation

| Item | Value |
|---|---|
| Exam model file | `lib/server/models.ts` (ExamSchema ~line 1130) |
| `showResultsImmediately` field | `Boolean, default: true` — **already exists** |
| `resultsPublished` field | **does NOT exist yet** — must be added |
| Portal results bug location | `lib/server/portal-service.ts` → `getPortalResults()` |
| Existing publish endpoint (exam visibility) | `app/api/exams/[id]/publish/route.ts` — sets `isPublished`, does NOT send results WhatsApp |
| Submit endpoint `showResults` | `app/api/portal/exams/[id]/submit/route.ts` — correctly returns `showResults = Boolean(exam.showResultsImmediately)` |
| WhatsApp service | `lib/server/whatsapp-alerts.ts` → `triggerInstituteWhatsAppAlert()` |
| `resultAlert` rule key | exists in `WhatsAppAlertsMap`; `triggerInstituteWhatsAppAlert` checks if rule is enabled |
| Student model phone fields | `phone` (required), `guardianPhone` (optional) |
| App URL env var | `NEXT_PUBLIC_APP_URL` via `getServerEnv()` from `lib/server/env.ts` |
| Build command | `npm run build` |
| Test command | none (no test suite configured) |
