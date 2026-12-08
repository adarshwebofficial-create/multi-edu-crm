# Exam Engine — Implementation Summary

Generated after all four steps (A, B, C, D) were completed.

---

## Step A — Models (`lib/server/models.ts`)

Extended `IExam` interface and `ExamSchema` with seven new optional fields:
`questionType`, `isPublished`, `publishedAt`, `durationMinutes`, `instructions`,
`showResultsImmediately`, `allowedViolations`.

Added two new Mongoose models:

- **QuestionModel** (`IQuestion`): stores individual exam questions with type
  (`mcq_single`, `mcq_multi`, `fill`, `code`, `subjective`), options, correct answers,
  marks, negative marks, and order. Indexed on `(examId, order)`.
- **ExamAttemptModel** (`IExamAttempt`): stores student exam sessions including answers,
  violation counts, suspicious event log, submission state, and computed scores.
  Unique index on `(examId, studentId)`.

---

## Step B — APIs

### New files created

| File | Endpoints |
|---|---|
| `app/api/exams/[id]/questions/route.ts` | GET (list questions), POST (add question) |
| `app/api/exams/[id]/questions/[qid]/route.ts` | PATCH (update), DELETE (delete + reorder) |
| `app/api/exams/[id]/questions/reorder/route.ts` | POST (bulk reorder) |
| `app/api/exams/[id]/publish/route.ts` | PATCH (publish/unpublish + notify students) |
| `app/api/exams/[id]/attempts/route.ts` | GET (list all student attempts) |
| `app/api/exams/[id]/attempts/[studentId]/route.ts` | GET (single attempt), PATCH (manual grading) |
| `app/api/portal/exams/route.ts` | GET (student: list published exams for their batch) |
| `app/api/portal/exams/[id]/route.ts` | GET (exam detail, strips correct answers) |
| `app/api/portal/exams/[id]/start/route.ts` | POST (create or resume attempt, shuffled questions) |
| `app/api/portal/exams/[id]/answer/route.ts` | PATCH (save a single question answer) |
| `app/api/portal/exams/[id]/submit/route.ts` | POST (auto-score MCQ/fill, finalize attempt) |
| `app/api/portal/exams/[id]/proctor-event/route.ts` | POST (record anti-cheat violation, return shouldAutoSubmit) |

### Modified files

| File | Change |
|---|---|
| `app/api/exams/[id]/route.ts` | Added PATCH handler for exam metadata update |

---

## Step C — Dashboard upgrade (`app/(dashboard)/exams/page.tsx`)

Full rewrite of the exams dashboard page. Key changes:

- **Bug fix**: student count now shows the batch's current enrolled student count
  (not just the students at exam creation time).
- **Create exam modal** gains: `questionType`, `durationMinutes` (with "No timer" toggle),
  `instructions`, `showResultsImmediately`.
- **3-tab detail panel**: Results (backward-compatible marks entry), Questions (builder),
  Attempts (proctoring table with manual grading).
- **Question Builder**: Add/edit/delete/reorder questions per exam. Type-aware inputs
  (MCQ options, fill answer, code language).
- **Publish button**: Publish/Unpublish toggle with guard (at least one question required).
  Sends push notifications to all batch students on publish.
- **Edit exam metadata**: pencil icon → modal pre-filled with current fields.
- **Attempts tab**: lists all submitted attempts with score, violations, tab switches,
  auto-submit flag; "Grade" action for subjective/code questions.

---

## Step D — Student Portal Exam Pages

### Files created / modified

| File | Status | Description |
|---|---|---|
| `app/(portal)/portal/exams/page.tsx` | Created | Exam list with status badges and action buttons |
| `app/(portal)/portal/exams/[id]/take/layout.tsx` | Created | Blank layout (no portal nav, enables full-screen) |
| `app/(portal)/portal/exams/[id]/take/page.tsx` | Created | Full exam-taking experience with anti-cheat |
| `app/(portal)/PortalLayoutClient.tsx` | Modified | Added "Exams" nav tab before "Results" |
| `middleware.ts` | Modified | Added comment confirming `/portal/exams` is covered by `PORTAL_PREFIX` |

### Anti-cheat measures implemented

The take-exam page enforces the following restrictions while the exam is active:

1. **Fullscreen enforcement** — `fullscreenchange` event; violation recorded on exit.
2. **Tab switch detection** — `visibilitychange` event; violation recorded on `document.hidden`.
3. **Window blur / Gemini sidebar** — `window.blur` event; covers Chrome's "Ask Gemini" sidebar,
   alt-tab, and any focus loss to another app.
4. **Copy/cut prevention** — `copy` and `cut` events; `preventDefault()` called.
5. **Context menu block** — `contextmenu` event; `preventDefault()` called.
6. **Keyboard shortcut blocking** — `keydown` handler blocks Ctrl+C/V/X/A/U/S/P, F12,
   Ctrl+Shift+I/J/C (DevTools).
7. **DevTools size detection** — `setInterval(2000)` polling `outerWidth/innerWidth` difference > 160px;
   fires once per detection cycle.

Each violation posts to `POST /api/portal/exams/[id]/proctor-event`. When the response
`shouldAutoSubmit === true` (violation count ≥ `allowedViolations`, default 3), the exam is
auto-submitted client-side.

---

## Known limitations and manual follow-up items

1. **Subjective and code question grading is manual.** The submit API awards 0 marks for
   `subjective` and `code` types. Teachers must use the Attempts → Grade view in the
   dashboard to assign marks and trigger a score update.

2. **Gemini sidebar detection is best-effort.** `window.blur` catches focus loss to the
   Gemini sidebar on Chrome, but Chrome may not consistently fire `blur` for the sidebar
   in all future browser versions. No browser API currently identifies the Gemini sidebar
   specifically.

3. **Fullscreen on mobile** — `requestFullscreen()` is not supported on iOS Safari and may
   be limited on some Android browsers. The exam proceeds even if fullscreen is denied
   (the `.catch(() => {})` suppresses the error), but violations are still tracked via
   `visibilitychange` and `blur`.

4. **Question shuffle is deterministic per student** — uses the last 4 hex chars of studentId
   as a seed. Same student always gets the same question order (useful for resuming).

5. **Partial credit for MCQ multi** — the submit API currently awards full marks only if
   all correct options are selected and nothing else; otherwise 0. Partial credit is not
   implemented.

6. **`ExamResult` sync on submit** — when `showResultsImmediately` is true, the portal
   submit endpoint also writes to the exam's `results[]` subdoc so the existing Results
   tab reflects the score immediately.

---

## End-to-end manual verification

1. **Teacher flow**:
   - Log in as institute owner → `/exams` → Create a new exam (set duration, instructions,
     `showResultsImmediately: true`).
   - Open exam detail → Questions tab → Add at least one MCQ question with correct options.
   - Click "Publish Test" → confirm notification appears in a student account.

2. **Student flow**:
   - Log in as student → `/portal/exams` → "Start Test" on the published exam.
   - Pre-exam screen shows rules → check the agreement box → "Start Test & Enter Fullscreen".
   - Exam enters fullscreen; timer counts down (if set).
   - Answer questions; "Save & Next" after each.
   - Try switching tabs → violation overlay should appear with count.
   - Submit → score appears immediately if `showResultsImmediately` was set.

3. **Auto-submit on violations**:
   - Start exam, then switch tabs 3 times (or the configured `allowedViolations` count).
   - Exam should auto-submit and show submitted screen.

4. **Manual grading** (subjective/code):
   - Teacher → `/exams` → open exam → Attempts tab → "Grade" for the student.
   - Assign marks per answer → save → score updates.
