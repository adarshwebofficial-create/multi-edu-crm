# Exam System Investigation Report

## Summary Answers (direct)

1. **IExam fields**: `instituteId`, `batchId`, `title`, `subject`, `examDate`, `totalMarks`, `passingMarks`, `results[]` (embedded `IExamResult`), `createdBy`, `updatedBy`, `createdAt`, `updatedAt`. **No** questions array, no published flag, no timer, no type (MCQ/code/fill-in-the-blank).
2. **IExamResult fields**: `studentId`, `marksObtained` (Number, default 0), `isAbsent` (Boolean, default false), `remarks` (optional string). That is the full extent — no score breakdown, no question-level responses.
3. **Student exam-taking page**: Does **not** exist. Zero pages under `app/(portal)/` for taking/attempting a live exam.
4. **Question model**: Does **not** exist anywhere in `lib/server/models.ts` or any other model file.
5. **Published/draft concept**: Does **not** exist on `IExam`. The only occurrence of "published" is the notification type string `"exam_result_published"` in the notification enum — it is never used to gate visibility of an exam to students.
6. **Proctoring/security code**: Does **not** exist anywhere. No `visibilitychange`, `fullscreen`, tab-switch detection, copy-paste blocking, or any exam lockdown mechanism anywhere in the codebase.
7. **Portal Exams tab**: Does **not** exist. The portal nav (in `PortalLayoutClient.tsx`) has: Overview, Attendance, My Fees, **Results**, Documents, Materials, Announcements. "Results" shows past marks entered by faculty — not a live exam-taking interface.

---

## Evidence by Question

### Q1 — IExam fields

**File**: `lib/server/models.ts`, lines ~1138–1172 (IExam interface + ExamSchema)

```
IExam {
  instituteId: ObjectId   // tenant isolation
  batchId: ObjectId       // which batch this exam belongs to
  title: string           // e.g. "Unit Test 1 — Kinematics"
  subject: string         // e.g. "Physics"
  examDate: Date
  totalMarks: number      // e.g. 100
  passingMarks: number    // e.g. 35
  results: IExamResult[]  // embedded sub-docs, one per enrolled student
  createdBy?: ObjectId
  updatedBy?: ObjectId
  createdAt / updatedAt   // timestamps
}
```

There is no `type` discriminator (MCQ, code, fill-in-blank, etc.), no `questions` array, no `timer` / `durationMinutes`, no `isPublished` / `status` / `publishedAt` field. The model is a pure marks-ledger, not an interactive exam platform.

**Validation schema** (`lib/server/validation.ts`, `examCreateSchema`): accepts `batchId`, `title`, `subject`, `examDate`, `totalMarks`, `passingMarks`. No question or type fields.

---

### Q2 — IExamResult fields

**File**: `lib/server/models.ts`, ExamResultSchema

```
IExamResult {
  studentId: ObjectId
  marksObtained: number  (default 0, min 0)
  isAbsent: boolean      (default false)
  remarks?: string       (max 200 chars)
}
```

No per-question breakdown, no submission timestamp, no attempt data.

---

### Q3 — Student exam-taking page

**Portal file tree** (complete listing of `app/(portal)/`):
```
app/(portal)/
  layout.tsx
  PortalLayoutClient.tsx
  portal/
    page.tsx              (overview/dashboard)
    attendance/page.tsx
    fees/page.tsx
    results/page.tsx      ← shows past marks only, read-only
    documents/page.tsx
    materials/page.tsx
    announcements/page.tsx
```

No `exams/`, `take-test/`, `test/[id]/`, or any interactive exam page exists.

The `portal/results/page.tsx` fetches `/api/portal/results`, which calls `getPortalResults()` in `lib/server/portal-service.ts`. That function queries `ExamModel` for documents where `results.studentId` matches the student, then maps each exam to a read-only row (`{ examId, title, subject, examDate, totalMarks, marksObtained, isAbsent, percent, status }`). It is a report view, not an exam session.

---

### Q4 — Question model

Searched `lib/server/models.ts` for: `Question`, `IQuestion`, `QuestionModel`, `questionSchema`. **Zero matches.** No Question collection exists in the database schema.

---

### Q5 — Published/draft concept

Searched `lib/server/models.ts` for: `isPublished`, `published`, `draft`. The **only** match is the notification type enum string `"exam_result_published"` (line ~1398). This is a notification label, not a field on `IExam`.

The `getPortalResults()` service returns **all** exams where the student has a results sub-document, with no published filter — there is currently zero concept of a draft vs. published state. Every exam with marks is visible to the student.

---

### Q6 — Proctoring/security code

Searched entire codebase for: `proctor`, `fullscreen`, `visibilitychange`, `tab switch`, `cheat`, `prevent copy`, `F11`, `lockdown`. **Zero matches** in application code. The only `visibilitychange` reference is in `.agents/tasks/payment-redesign-plan.md` (a planning document, not live code), and the only `fullscreen` is `allowFullScreen` on a YouTube embed iframe.

No browser security measures exist: no fullscreen enforcement, no tab-switch detection, no copy-paste blocking, no Gemini/AI blocker, no network request interception during exam.

---

### Q7 — Portal Exams tab

**File**: `app/(portal)/PortalLayoutClient.tsx`, navItems array (lines ~79–87):

```typescript
const navItems = [
  { label: "Overview",      href: "/portal" },
  { label: "Attendance",    href: "/portal/attendance" },
  { label: "My Fees",       href: "/portal/fees" },
  { label: "Results",       href: "/portal/results" },   // ← read-only marks view
  { label: "Documents",     href: "/portal/documents" },
  { label: "Materials",     href: "/portal/materials" },
  { label: "Announcements", href: "/portal/announcements" },
];
```

There is no "Exams", "Tests", or "Take Test" tab. The "Results" tab is a marks report, not a test-taking interface.

---

## Conclusions

The current exam system is a **marks ledger** only. A teacher creates an exam record (title, subject, date, total marks), and later enters student scores manually. Students can only view their historical marks in the portal. There is no interactive exam engine at all.

### Gap analysis against the requested feature set

| Required feature | Current state |
|---|---|
| MCQ / Code / Fill-in-blank / Mix question types | Completely absent — no Question model |
| Teacher creates questions and attaches to exam | Not possible — no questions array on IExam |
| Publish button — exam only visible to students after publish | No `isPublished` field; all exams with results are always visible |
| Student takes exam in portal | No exam-taking page exists |
| Timer / duration enforcement | No timer field on IExam |
| Anti-cheat: tab-switch detection | Zero proctoring code |
| Anti-cheat: fullscreen lock | Zero proctoring code |
| Anti-cheat: copy-paste blocking | Zero proctoring code |
| Anti-cheat: Gemini/AI sidebar blocker | Zero proctoring code (Note: Chrome's "Ask Gemini" cannot be blocked from a web app — the only mitigation is behavioral monitoring + honor-system; some sites use `visibilitychange` + `blur` to flag tab-leaving) |

---

## Recommendations (do not implement — planning only)

### New models needed

1. **Question model** (`IQuestion`): `examId`, `type` (enum: `mcq | fill | code`), `text`, `options[]` (for MCQ), `correctAnswer`, `marks`, `order`. Index on `examId`.
2. **Extend IExam**: add `isPublished: boolean` (default `false`), `durationMinutes: number`, `type` (`mixed | mcq | fill | code`), and optionally `startWindow` / `endWindow` for timed access.
3. **ExamAttempt model** (`IExamAttempt`): `examId`, `studentId`, `startedAt`, `submittedAt`, `answers[]` (`{ questionId, answer, marksAwarded }`), `totalMarksObtained`, `isSubmitted`, `tabSwitchCount`. Index on `examId + studentId` unique.

### New API routes needed

- `POST /api/exams/[id]/questions` — add/update questions (teacher)
- `PATCH /api/exams/[id]/publish` — toggle `isPublished` (teacher/owner)
- `POST /api/portal/exams/[id]/start` — create/resume ExamAttempt (student)
- `POST /api/portal/exams/[id]/submit` — finalize attempt (student)
- `GET /api/portal/exams` — list published exams for student's batch

### Portal pages needed

- `app/(portal)/portal/exams/page.tsx` — list upcoming/active published exams
- `app/(portal)/portal/exams/[id]/take/page.tsx` — exam-taking interface (locked, fullscreen, timer)

### Anti-cheat approach (what is realistic in a browser)

| Technique | Feasibility |
|---|---|
| Fullscreen enforcement via `requestFullscreen()` + exit listener | Feasible — warn + auto-submit on exit |
| `visibilitychange` / `blur` tab-switch detection | Feasible — flag + count switches; auto-submit after N violations |
| `copy`, `cut`, `contextmenu` prevention via event listeners | Feasible — prevents casual copy-paste |
| Gemini / AI sidebar | **Cannot be blocked** from a web app — Chrome extensions and sidebar panels operate outside the page's JavaScript context. The only viable approach is to log tab-switch events (Gemini opens in a new panel/tab, triggering `visibilitychange`) and auto-submit the exam or flag the attempt for teacher review |
| Clipboard API monitoring | Partial — can intercept `paste` on the page but cannot read clipboard contents |

### Teacher/owner controls needed

- Dashboard exam creation flow: add question builder (MCQ option editor, fill-in-blank, code editor with expected output)
- "Publish" button on exam detail — sets `isPublished: true`, triggers `exam_result_published` notification to batch students
- Attempt review panel — view each student's submitted answers, flag tab-switch count

### Migration note

The existing `IExam.results[]` sub-document is used for the current marks-entry flow. After adding `ExamAttempt`, auto-scoring (MCQ/fill) can populate `IExamResult.marksObtained` on submission, keeping the existing results view working without changes. Code-type questions still require manual review and score entry.
