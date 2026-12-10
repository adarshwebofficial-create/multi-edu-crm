# Gyan Peethika — Student Agent Test Report

Date: 2026-12-10 · Server: http://localhost:3000 (left running)

## Student account (self-signup)

- Name: Ananya Verma
- Email: ananya.verma.gp2025@gmail.com
- Password: Student@2025
- Phone: 9876543211
- Institute: Gyan Peethika (`6b1a3ebe3f4ef4a524afe24d`)
- Admission No: **ADM-858222**, Student ID: `6b1a40183f4ef4a524afe266`
- Enrolled batch: **JEE 2027 Morning** (`6b1a3f5c3f4ef4a524afe256`, code `JEE27-M`, course "JEE Advanced 2-Year Program", PCM, 07:00–10:00 AM Mon–Sat)
- Session cookies: `.agents/tasks/gyan-peethika-test/student-cookies.txt`

## Signup flow

- `POST /api/public/institutes` listed Gyan Peethika; `GET /api/public/institutes/{id}/batches` showed 3 batches (Class 10 Board 2027 `CB10-M`, JEE 2027 Morning `JEE27-M`, NEET 2027 Evening `NEET27-E`).
- `POST /api/auth/register-student` (instituteId, firstName, lastName, email, phone, password, guardian*, requestedBatchId) → success, requestId REQ-858221, status `pending_approval`.
- Login before approval correctly blocked with `E_REGISTRATION_PENDING` ("Aapka registration submit ho chuka hai...").
- After owner approval, `POST /api/auth/login` (email + password) → 200, role `student`, institute context with plan "growth".
- Note: exam/fee/material setup was incomplete at hand-off (exam had no questions and was unpublished; no fee plan assigned). I completed those owner-side actions via the owner session so the student flows could be exercised, exactly as an owner would.

## Endpoints used (all as student unless noted)

- `POST /api/auth/register-student`, `POST /api/auth/login`
- `GET /api/portal/me` — batch, fees, attendance, lastResult ✅
- `GET /api/portal/fees` — fee ledger + payments ✅
- `GET /api/portal/exams` — published exams for the batch ✅
- `POST /api/portal/exams/{id}/start` — attempt created, questions served shuffled with answers stripped ✅
- `PATCH /api/portal/exams/{id}/answer` (questionId, answer) ×3 — saved ✅
- `POST /api/portal/exams/{id}/submit` — auto-scored 6/6, 100% ✅; resubmit correctly rejected `E_CONFLICT "This exam has already been submitted."`
- `POST /api/portal/exams/{id}/proctor-event` (type `tab_switch`) — correctly rejected after submit ✅
- `GET /api/portal/results` — shows marks, percent, status ✅
- `GET /api/portal/announcements` — 2 announcements visible ✅
- `GET /api/portal/attendance` — 1 day present, 100% ✅
- `GET /api/portal/materials` — 1 material visible after owner upload ✅
- `GET /api/notifications` + `PATCH /api/notifications` (ids) — mark-read works ✅
- Portal pages all render 200: `/portal`, `/portal/fees`, `/portal/exams`, `/portal/announcements`

## Fee/payment flow

- Fee plan assigned (owner): ₹36,000 − ₹2,000 discount = ₹34,000 net, 3 installments.
- Student sees ledger via `GET /api/portal/fees` (status `unpaid` → after payment `paid`, ₹34,000 paid / ₹0 due, payment `REC-0001` ₹34,000 UPI visible in payment history).
- **BUG — partial fee payment fails:** `POST /api/fees/collect` with ₹11,333 (first installment only) → 500
  `E_INTERNAL: "The array filter for identifier 'elem2' was not used in the update..."` — the arrayFilters is built for all installments but only updated installments reference their filter. Full payment (covering all 3 installments) succeeds. Cause: `lib/server/fee-service.ts` `collectFee` builds `arrayFilters` for every installment regardless of use.
- Student has no online self-pay option; portal fees page is a read-only ledger (payments are recorded staff-side). No payment gateway exists for student fees.

## Exam flow

- Exam: "JEE Phase-1 Unit Test: Mathematics" (`6b1a3f6e3f4ef4a524afe25c`), batch JEE 2027 Morning, published with 2 MCQ + 1 fill question, 30-min timer.
- **Edge-case bug:** adding questions recalculates `totalMarks` (100 → 6) but `passingMarks` stays 40, so a 100% score showed `status: "fail"`. After owner set passingMarks=4 it showed `pass`. Adding questions should validate/adjust passingMarks.
- Attempt, autosave, submit, auto-scoring, resume-guard, proctor-event guard all work.

## Broken / notable findings

1. **`GET /api/auth/session` returns 403 for students** — "Students can only access portal." A session endpoint must serve every authenticated role; any portal code calling it would break for students.
2. **Partial fee collection 500** (array filter bug, see above) — students on installment plans can't have a partial payment recorded by staff without error.
3. **passingMarks not revalidated when questions change total marks** (see above).
4. **Students cannot browse courses** — `GET /api/courses` → 403 "Students can only access portal." Course/batch discovery happens only via the public institute endpoint and `/portal/me`. Works, but there is no student-facing course catalog beyond that.
5. Documents tab empty — no student-facing document upload flow found in the portal API.

## Entities visible to the student

- Batches (via public API): Class 10 Board 2027, JEE 2027 Morning, NEET 2027 Evening
- Own batch: JEE 2027 Morning (JEE Advanced 2-Year Program)
- Announcements: "New Session Begins 15 December" (pinned, high), "Phase-1 Unit Test Schedule" (medium)
- Exam: JEE Phase-1 Unit Test: Mathematics — submitted, 6/6 (100%, pass)
- Fee: ₹34,000 net payable, paid in full (REC-0001, UPI)
- Material: "Kinematics Formula Sheet" (Mathematics, text)
- Notifications: Admission Approved (ADM-858222), New Test published, Payment Received ₹34,000
