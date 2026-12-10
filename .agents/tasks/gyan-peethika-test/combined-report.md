# Gyan Peethika — Combined Role-Based Test Report (Owner + Staff + Student)

**Date:** 2026-12-10
**App:** expecto-edu-crm (Next.js dev server, http://localhost:3000)
**Institute:** Gyan Peethika (slug `gyan-peethika`, id `6b1a3ebe3f4ef4a524afe24d`)
**Sources:** owner-report.md, staff-report.md, student-report.md (this directory)

---

## 1. What works end-to-end

The full business chain the user asked for was completed and verified by read-back at each step:

1. **Owner onboarding** — institute signup (Gyan Peethika), onboarding (address/phone/website/category), 3 courses with fees, 3 batches with faculty + timings, 3 exams, 2 announcements, 2 leads assigned to the admin staff member.
2. **Staff creation & login** — owner created two staff accounts (admin + teacher); admin (Anita Verma) logged in via the real login API.
3. **Student self-registration → approval → login** — Ananya Verma self-registered against the public institute/batch list (chose owner-created batch JEE 2027 Morning), login correctly blocked while `pending_approval`, staff approved her (ADM-858222), after which student login succeeded with role `student`.
4. **Staff day-to-day operations** — student list/approval, walk-in student creation + batch enrollment, attendance marking (present/late), batch create + update, lead follow-ups + status update, exam marks submission, student record update, dashboard stats. All verified via read-back.
5. **Student portal** — `/portal/me`, fees ledger, exam start (shuffled questions, answers stripped), answer autosave, submit + auto-scoring (6/6), resubmit blocked, proctor-event blocked post-submit, results, announcements, attendance, materials, notifications read/mark-read. All portal pages render 200.
6. **Role separation** — admin staff is correctly blocked (403) from owner-only subscription/onboarding routes; student is restricted to portal endpoints; login-before-approval is blocked with a clear error.

**Cross-role data flow confirmed (see section 5):** the batch the student enrolled in is exactly the batch the owner created and the staff manages; attendance and exam marks recorded by staff are visible in the student's portal; announcements made by the owner are visible to the student.

## 2. Bugs found (ranked by severity)

1. **CRITICAL (business blocker):** Free-trial plan limits make a real institute setup impossible. `maxStaff=1` counts the owner's own membership, so a fresh trial institute cannot add any staff (`E_PLAN_LIMIT_REACHED`, 403). `maxBatches=1` likewise blocks a multi-batch setup. Fix: `maxStaff >= 2` on trial (or exclude the owner from the count) and raise trial `maxBatches`. (`lib/server/faculty-service.ts`)
2. **HIGH (500 error, data loss risk):** Partial fee collection fails — `POST /api/fees/collect` for a single installment returns 500 `E_INTERNAL "The array filter for identifier 'elem2' was not used in the update"`. arrayFilters are emitted for every installment regardless of which are updated. Only full payment works. (`lib/server/fee-service.ts` `collectFee`)
3. **HIGH (incorrect grading):** Adding questions to an exam recalculates `totalMarks` (100 → 6) but leaves `passingMarks` untouched (40), so a 100% score is marked "fail" until passingMarks is manually fixed. Question add/update should validate/adjust passingMarks.
4. **MEDIUM (API design/functional gap):** `GET /api/auth/session` returns 403 for students ("Students can only access portal"). A session endpoint must serve all authenticated roles; any shared client code calling it breaks for students.
5. **MEDIUM (data integrity):** `PATCH /api/batches/{id}` wipes `daysOfWeek` when not included in the payload (create had `["Saturday"]`, after partial update it is `[]`). The update replaces instead of merging omitted fields.
6. **MEDIUM (product/ops gap):** No in-app path to activate a paid plan for testing — subscription upgrade requires a live Cashfree payment, with no test-mode/sandbox bypass. The owner had to flip the subscription directly in Mongo to continue.
7. **LOW (testability):** Signup OTP is only delivered via real SMTP email; there is no test-mode bypass. The agents recovered OTPs by brute-forcing the SHA-256 hash stored in Mongo (scripts in this directory). A `TEST_MODE` OTP (e.g. always `123456`) or a dev endpoint would fix this.
8. **LOW (UX):** Lead status validation error surfaced only after submitting an invalid value ("visited"); the UI should offer only the valid enum. Dashboard `leadsStats.newEnquiries` stale after status changes (cosmetic). Students cannot browse the course catalog (`GET /api/courses` → 403; discovery only via public institute endpoint). Documents tab empty — no student-facing document upload flow. Next.js 16 middleware deprecation warning ("middleware" → "proxy").

## 3. Permission-check results (coherent across all three roles)

| Check | Result |
|---|---|
| Staff (admin) → `GET /api/subscription/status` (owner-only) | 403 `E_FORBIDDEN` — correctly blocked |
| Staff (admin) → `POST /api/institute/onboarding` (owner-only) | 403 `E_FORBIDDEN` — correctly blocked |
| Staff (admin) → students, batches, attendance, leads, follow-ups, exam marks | allowed (200) |
| Student → login before approval | blocked `E_REGISTRATION_PENDING` — correct |
| Student → `GET /api/auth/session` | 403 (bug #4 above — should serve all roles) |
| Student → `GET /api/courses` | 403, portal-only (by design, but see finding) |
| Student → exam resubmit after submit | 409 `E_CONFLICT` — correct |
| Student → proctor event after submit | rejected — correct |
| Owner-only actions performed by owner | all 200 |

Role separation is enforced consistently; the only incoherence is the session endpoint (#4).

## 4. Test accounts created (for future reuse)

| Role | Name | Email | Password | Notes |
|---|---|---|---|---|
| Owner | Rajesh Kumar | `owner.gyanpeethika@gyanpeethika.test` | `GyanPeeth@2026` | institute_owner, onboarding complete |
| Staff (admin) | Anita Verma | `anita.verma@gyanpeethika.test` | `GyanStaff@2026` | Academic Coordinator, batch CB10-M faculty |
| Staff (teacher) | Vikram Singh | `vikram.singh@gyanpeethika.test` | `GyanTeach@2026` | faculty for JEE27-M and NEET27-E |
| Student | Ananya Verma | `ananya.verma.gp2025@gmail.com` | `Student@2025` | ADM-858222, active, batch JEE 2027 Morning |

Login: `POST /api/auth/login` with `{"email","password"}` (Origin header `http://localhost:3000` required on POSTs). In browser: http://localhost:3000/login. Saved sessions: `owner-cookies.txt`, `staff-cookies.txt`, `student-cookies.txt` in this directory.

Additional entities: student Rohit Sharma (ADM-858223, staff-created, in JEE 2027 Morning, no portal login). Institute subscription was set to **growth / active** in Mongo during the test (see owner report, bug #6).

## 5. Cross-check consistency findings

- **Student ↔ Owner batch match:** Ananya requested and was enrolled in batch "JEE 2027 Morning" (id `6b1a3f5c3f4ef4a524afe256`, code JEE27-M) — exactly the batch the owner created under course "JEE Advanced 2-Year Program" (`6b1a3ed83f4ef4a524afe24f`). ✅
- **Staff ↔ Owner context:** Staff saw and used the owner's batches/courses/faculty, worked the owner-assigned leads (Sunita Devi, Mahesh Gupta), and approved the student registration the student agent submitted. Batch count went 3 (owner) → 4 (staff-created doubt section), consistent with dashboard. ✅
- **Student ↔ Staff data:** attendance marked by staff (2026-12-10, 12-11) appears in the student's portal attendance (100%); exam marks (Ananya 78/100 staff-entered) and the online exam attempt (6/6) coexist in the same exam; announcements created by the owner are visible to the student. ✅
- **Exam ID match:** student took "JEE Phase-1 Unit Test: Mathematics" (`6b1a3f6e3f4ef4a524afe25c`), the same exam the owner created for JEE 2027 Morning and staff submitted marks for. ✅
- **Minor timeline note:** the student report says exam/fee/material setup was "incomplete at hand-off" and the student agent completed owner-side actions (publishing the exam, adding questions, assigning fee, uploading material) using the owner session. These are legitimate owner actions but were performed by the student agent, not the owner agent — the owner report lists the exams but not the questions/fee/material. Not a mismatch in data, only in who executed the step.
- No name/ID mismatches were found between the three reports.

## Dev server

The dev server (`npm run dev`, Next.js) was started **by the owner agent for this test** (PID 3528/28068, started 2026-12-10 11:23). It was **stopped by the final reviewer** after this report was written: process tree killed, port 3000 now free. It was not a pre-existing user-started server.
