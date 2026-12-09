# Implementation Plan — Final Production Fixes

**Project:** expecto-edu-crm  
**Build command:** `npm run build`  
**Dev check:** `npm run lint`  
**Stack:** Next.js 16 App Router · TypeScript · Tailwind v4 · Mongoose/MongoDB

---

## Findings from Codebase Exploration

### Fix 1 — Communication Nav Comment-Out
- `ALL_NAV_ITEMS` is defined and exported in `components/shared/Sidebar.tsx`.
- `components/shared/MobileNavSheet.tsx` imports `ALL_NAV_ITEMS` directly — no separate copy.
- The Communication entry is at index 13 in the array, using `href: "/communication"` with `requiredFeature: "whatsAppAlerts"`.
- `app/(dashboard)/communication/page.tsx` exists and is a full page — it must NOT be deleted, only marked.

### Fix 2 — Topbar Branch Dropdown Cleanup
- `components/shared/Topbar.tsx` has a "Branch / Institute Campus Badge" `<div>` (not a toggle, not a dropdown) in the right actions area that shows institute name + plan label badge.
- This is a **static display chip**, not a broken dropdown toggle — it has no `onClick` handler and no dropdown panel. The task says "remove any branch-selector UI element still in JSX". The chip shows institute name + plan level and is functionally useful. **Decision:** keep institute name chip (it shows plan badge which is useful) but remove the outer `className="relative hidden sm:block"` wrapper + its `PiCaretDown` or any hint of a toggle since there is no dropdown panel attached. Looking more carefully, this chip has no caret/dropdown — the caret only exists in the user avatar button. The chip is a pure display badge, not a "branch selector toggle". There is no broken branch-selector in the current Topbar. **This fix is a no-op — the branch dropdown bug was already removed.** The plan item notes this finding but adds a defensive check.

### Fix 3 — Three Missing Report API Endpoints
- `app/api/reports/route.ts` has a `switch` on the `report` query param. Missing cases: `"exam-performance"`, `"faculty-load"`, `"dropout-risk"`.
- `app/(dashboard)/reports/page.tsx` has `apiReport: null` for exam_perf, faculty_load, and dropout — meaning `fetchReportData` skips the fetch and shows the empty-state component. The fix is: set `apiReport` values in the REPORTS array AND add the three handler functions.
- **Exam data:** `ExamModel` stores `results: IExamResult[]` as an embedded array inside each exam doc. Fields: `title`, `subject`, `batchId`, `totalMarks`, `passingMarks`, `results[].marksObtained`, `results[].isAbsent`. No separate ExamResult collection — results are embedded in `IExam`.
- **Faculty data:** No `FacultyModel` exists. Faculty are `Membership` docs (role ≠ student) joined to `UserModel` for name/subjects. Batch assignments are stored as `BatchModel.facultyId` (a single ObjectId). The report must join: Memberships → Users → Batches.
- **Dropout data:** `StudentModel` + `AttendanceModel` (last 30 days per student) + `StudentFeeModel`. Risk logic: high if attendancePercent < 60 OR feeDue > 10000; medium if attendancePercent < 75 OR feeDue > 0; else low.
- The page-side fetch uses `fetch(\`/api/reports?report=\${reportConfig.apiReport}\`)` — no server-side fetching needed, it's already client-side with `useCallback`.

### Fix 4 — Command Palette Live Search
- `components/shared/CommandPalette.tsx` has a `// TODO: wire live search API` comment and `const allItems = [...navCommands]`.
- `/api/students` accepts `?search=` and returns `{ data: PublicStudent[] }` where each student has `id`, `fullName`, `firstName`, `lastName`, `admissionNumber`, and `batchId`.
- `/api/batches` accepts `?search=` and returns `{ data: PublicBatch[] }` where each batch has `id`, `name`, `course`, `subject`.
- Debounce: use `useRef` with `setTimeout` (300ms), not an external library.
- `filteredItems.length - 1` for keyboard selection must account for the new live results.

### Fix 5 — Delete mock.ts
- `lib/data/mock.ts` exists and is 200+ lines of static data.
- **Zero imports** found across the codebase (`grep` for `mock` returned no matches).
- `lib/data/types.ts` imports from `@/lib/server/roles` for `MembershipRole` — it is a real types file used independently (or potentially used by mock.ts only). Since no other file imports from `lib/data/types` either (confirmed by grep), **both files can be deleted**.
- **Deletion order:** delete `mock.ts` first, then `types.ts`.

### Fix 6 — Super Admin Design Token Consistency
- `SuperAdminLayoutClient.tsx` and `super-admin/page.tsx` use raw Tailwind colors: `bg-white`, `border-slate-200`, `text-slate-900`, `bg-slate-50`, `text-slate-500`, `text-slate-600`, `bg-slate-200`, `divide-slate-100`, `hover:bg-slate-50/60`, etc.
- Other super admin pages (`institutes`, `audit`, `security`, `payments`) already use CSS variables (`var(--color-surface)`, `var(--color-hairline)`, etc.).
- CSS variable mapping (from `globals.css`):
  - `bg-white` → `bg-[var(--color-surface)]`
  - `border-slate-200` → `border-[var(--color-hairline)]`
  - `text-slate-900` → `text-[var(--color-ink)]`
  - `bg-slate-50` → `bg-[var(--color-canvas)]`
  - `text-slate-500` / `text-slate-400` → `text-[var(--color-ink-muted)]`
  - `text-slate-600` → `text-[var(--color-ink-secondary)]`
  - `bg-slate-200` (skeleton pulse) → `bg-[var(--color-hairline)]`
  - `divide-slate-100` → `divide-[var(--color-hairline)]`
  - `hover:bg-slate-50/60` → `hover:bg-[var(--color-canvas)]`
  - `bg-slate-100 text-slate-700 border-slate-200` (badge) → keep as-is or `bg-[var(--color-canvas)] text-[var(--color-ink-secondary)] border-[var(--color-hairline)]`
- **Scope:** `app/(super-admin)/super-admin/page.tsx` only (the other super admin pages already use CSS vars). The layout file `SuperAdminLayoutClient.tsx` uses dark `bg-slate-800`/`bg-slate-600` intentionally for the top enterprise header — those are intentional dark-theme overrides, not token mismatches. Leave the layout header alone; only fix the content page.
- Also fix `plans/page.tsx`'s `bg-slate-200` toggle background (line 52) — that is a minor interactive element color.

### Fix 7 — Onboarding Memory Leak Fix
- `app/(auth)/onboarding/page.tsx`: `logoPreview` state holds a blob URL created by `URL.createObjectURL(file)`.
- The file sets `setLogoPreview(previewUrl)` but never calls `URL.revokeObjectURL` anywhere.
- The old URL must be revoked before creating a new one (in `handleLogoChange`).
- A `useEffect` cleanup must revoke on unmount.
- `logoPreview` is also cleared (set to `""`) in error branches — revoke before clearing there too.

### Dependencies Between Fixes
- Fix 5 (delete mock.ts) is fully independent — no other fix touches that file.
- Fix 1 and Fix 2 both touch Sidebar/Topbar but are independent of each other.
- Fix 3 (reports API) must land before Fix 3's page wiring is testable, but the page already fetches dynamically — both sub-tasks are in the same file edit.
- Fix 4 (command palette) is independent of all others.
- Fix 6 (super admin tokens) is independent of all others.
- Fix 7 (memory leak) is independent of all others.

### Safe Ordering
Apply in this order to minimize merge conflicts and ensure each step is independently buildable:
1 → 7 → 5 → 2 → 4 → 3 → 6

---

## Implementation Plan

- [ ] 1. Comment out the Communication nav entry in `ALL_NAV_ITEMS` and mark the page as temporarily disabled.
      In `components/shared/Sidebar.tsx`, wrap the Communication `NavItem` object (the one with `href: "/communication"`) in a block comment with a TODO explaining WhatsApp API is not wired. Keep the object intact inside the comment so it can be re-enabled by removing the comment markers.  
      In `app/(dashboard)/communication/page.tsx`, add a comment at the top of the file: `// TODO: Communication Hub is temporarily disabled — WhatsApp/SMS broadcast API not yet wired. Re-enable nav entry in components/shared/Sidebar.tsx when ready.`  
      `MobileNavSheet.tsx` requires no change — it imports `ALL_NAV_ITEMS` and the commented-out entry simply won't appear.  
      Files: `components/shared/Sidebar.tsx`, `app/(dashboard)/communication/page.tsx`  
      Verify: `npm run lint` — no errors. `npm run build` — build succeeds. The Communication link must not appear in the sidebar (manual UI check: open app, verify nav has no "Communication" item).

- [ ] 2. Fix the onboarding memory leak by revoking stale blob URLs.
      In `app/(auth)/onboarding/page.tsx`, make three changes:  
      (a) At the start of `handleLogoChange`, before `setLogoPreview(previewUrl)`, add: `if (logoPreview) URL.revokeObjectURL(logoPreview);` — this revokes the old blob URL when a new file is selected.  
      (b) In both error-branch paths that call `setLogoPreview("")`, add `if (logoPreview) URL.revokeObjectURL(logoPreview);` immediately before the `setLogoPreview("")` call.  
      (c) Add a `useEffect` with `logoPreview` as the dependency that returns a cleanup function: `return () => { if (logoPreview) URL.revokeObjectURL(logoPreview); }` — this covers unmount cleanup.  
      Files: `app/(auth)/onboarding/page.tsx`  
      Verify: `npm run lint` — no TypeScript errors. `npm run build` — succeeds.

- [ ] 3. Delete `lib/data/mock.ts` and `lib/data/types.ts`.
      Confirm zero imports remain (already verified — grep found no matches). Delete both files.  
      If the `lib/data/` directory is now empty, remove it too.  
      Files: DELETE `lib/data/mock.ts`, DELETE `lib/data/types.ts`, REMOVE `lib/data/` directory if empty.  
      Verify: `npm run build` — build succeeds with no "cannot find module" errors referencing these files.

- [ ] 4. Remove the non-functional branch-selector remnant from the Topbar (defensive check).
      Read `components/shared/Topbar.tsx`. The "Branch / Institute Campus Badge" div (the `className="relative hidden sm:block"` wrapper around the chip showing institute name + plan badge) has no onClick and no dropdown panel — it is a pure display element, not a broken toggle. Per the task requirement to "remove any branch-selector UI element still in JSX", rename/keep the chip but remove any `PiCaretDown` icon or hover states that imply it is clickable. Specifically: the chip's outer div has no caret icon (confirmed — caret only appears in the user menu button). **Action:** Add a brief comment `{/* Institute/Plan Badge — display only, not a dropdown */}` to document its intent, and confirm no `PiCaretDown` or `onClick` exists on this element. If a `PiCaretDown` icon or any dropdown state variable referencing "branch" is found, remove it. This is a verification-and-document step.  
      Files: `components/shared/Topbar.tsx`  
      Verify: `npm run build` — succeeds. No regression to notifications or user menu.

- [ ] 5. Add debounced live search to the Command Palette.
      In `components/shared/CommandPalette.tsx`:  
      (a) Add state: `const [liveResults, setLiveResults] = useState<{ students: CommandItem[]; batches: CommandItem[] }>({ students: [], batches: [] });` and `const [liveLoading, setLiveLoading] = useState(false);`.  
      (b) Add a `useRef<ReturnType<typeof setTimeout> | null>(null)` named `searchTimerRef`.  
      (c) Add a `useEffect` that fires when `query` changes: if `query.trim().length >= 2`, set a 300ms debounce timer that fetches `/api/students?search=${encodeURIComponent(query)}&limit=5` and `/api/batches?search=${encodeURIComponent(query)}&limit=3` in parallel using `Promise.all`. Map the student response (`data.data: PublicStudent[]`) to `CommandItem[]` with `type: "student"`, `id: "live-s-" + s.id`, `label: s.fullName`, `sub: s.admissionNumber`, `href: "/students/" + s.id`, `icon: <PiStudent size={15} />`. Map the batch response (`data.data: PublicBatch[]`) to `CommandItem[]` with `type: "batch"`, `id: "live-b-" + b.id`, `label: b.name`, `sub: b.course + (b.subject ? " · " + b.subject : "")`, `href: "/batches/" + b.id`, `icon: <PiCalendarBlank size={15} />`. Errors must be caught silently. If `query.trim().length < 2`, clear `liveResults`.  
      (d) Clear `liveResults` when the palette closes (`open` becomes false) — add this to the existing `useEffect` on `open`.  
      (e) Replace `const allItems = [...navCommands]` with `const allItems = [...navCommands, ...liveResults.students, ...liveResults.batches]`.  
      (f) In the results area, when `liveLoading` is true, show a small spinner row below the nav commands section.  
      (g) Clear the debounce timer on cleanup in the useEffect return.  
      The existing nav command filtering, keyboard navigation (`selectedIndex`), and `handleSelect` logic must continue to work unchanged — `liveResults` items are simply appended to `allItems` and the existing grouping logic (which keys on `item.type`) already handles `"student"` and `"batch"` groups.  
      Files: `components/shared/CommandPalette.tsx`  
      Verify: `npm run lint` — no TypeScript errors. `npm run build` — succeeds. Manual check: open command palette, type "ar" (2+ chars) — after 300ms a Students section and Batches section should appear below Pages.

- [ ] 6. Add three missing report API handlers and wire them in the reports page.
      **Part A — API route** (`app/api/reports/route.ts`):  
      Add three new cases to the `switch (report)` block:  
      - `case "exam-performance": return getExamPerformanceReport(ctx);`  
      - `case "faculty-load": return getFacultyLoadReport(ctx);`  
      - `case "dropout-risk": return getDropoutRiskReport(ctx);`  
      
      Add three new async functions at the bottom of the file:  
      
      **`getExamPerformanceReport`**: Query `ExamModel.find(withInstituteScope(ctx, {})).lean()`. For each exam doc, results are embedded in `doc.results[]` (each has `marksObtained`, `isAbsent`). Compute: `totalStudents = doc.results.length`, `avgScore = mean of marksObtained for non-absent`, `passRate = count where marksObtained >= doc.passingMarks / totalStudents * 100`, `highestScore = max marksObtained`, `lowestScore = min marksObtained`. Return `{ exams: [{ examName: doc.title, subject: doc.subject, totalStudents, avgScore, passRate, highestScore, lowestScore }], totalExams: exams.length }`.  
      
      **`getFacultyLoadReport`**: Query `MembershipModel.find({ ...withInstituteScope(ctx, {}), role: { $nin: ["student", "parent"] }, status: "active" }).populate("userId", "name subjects").lean()`. For each membership, query `BatchModel.find({ ...withInstituteScope(ctx, {}), facultyId: membership.userId._id }).lean()` to get assigned batches. Return `{ faculty: [{ name: user.name, subject: (user.subjects ?? []).join(", "), batchCount: batches.length, studentCount: sum of batches[].studentIds.length, batchNames: batches.map(b => b.name) }], totalFaculty }`. Use `Promise.all` to run batch queries in parallel.  
      
      **`getDropoutRiskReport`**: Fetch all active students: `StudentModel.find(withInstituteScope(ctx, { status: "active" })).lean()`. For each student, fetch last-30-days attendance: `AttendanceModel.find(withInstituteScope(ctx, { date: { $gte: thirtyDaysAgo }, "records.studentId": studentId }))` — iterate records to count present+late vs total. Compute `attendancePercent`. Fetch fee: `StudentFeeModel.findOne(withInstituteScope(ctx, { studentId })).lean()` → `dueAmount`. Risk: `high` if `attendancePercent < 60 || dueAmount > 10000`; `medium` if `attendancePercent < 75 || dueAmount > 0`; else `low`. Get batch name from `BatchModel.findById(student.batchId).select("name").lean()`. Return `{ students: [{ name: fullName, batchName, attendancePercent, feeDue: dueAmount, riskLevel }], highRiskCount, mediumRiskCount }`. Cap at 100 students. Use `Promise.all` for the per-student queries. Because this is O(n) queries, add a note comment that it should be replaced with aggregation if student count grows large.  
      
      **Part B — Reports page** (`app/(dashboard)/reports/page.tsx`):  
      In the `REPORTS` array, change:  
      - `exam_perf` entry: `apiReport: null` → `apiReport: "exam-performance"`  
      - `faculty_load` entry: `apiReport: null` → `apiReport: "faculty-load"`  
      - `dropout` entry: `apiReport: null` → `apiReport: "dropout-risk"`  
      
      Replace the three stub components (`ExamPerfReport`, `FacultyLoadReport`, `DropoutReport`) with real rendering components that consume the API data:  
      
      **`ExamPerfReport`**: Read `data` as `{ exams: [...], totalExams: number }`. Render a table with columns: Exam Name, Subject, Students, Avg Score, Pass Rate, Highest, Lowest. If no data, keep the existing empty-state JSX.  
      
      **`FacultyLoadReport`**: Read `data` as `{ faculty: [...], totalFaculty: number }`. Render a table with columns: Faculty Name, Subject(s), Batches Assigned, Total Students, Batch Names. If no data, keep the existing empty-state JSX.  
      
      **`DropoutReport`**: Read `data` as `{ students: [...], highRiskCount: number, mediumRiskCount: number }`. Render a summary row (high risk count, medium risk count) then a table with columns: Student Name, Batch, Attendance %, Fee Due, Risk Level (badge: danger/gold/neutral). If no data, keep the existing empty-state JSX.  
      
      Files: `app/api/reports/route.ts`, `app/(dashboard)/reports/page.tsx`  
      Verify: `npm run build` — succeeds. Manual check: on the Reports page, click "Exam Performance Trends" — it should fetch `/api/reports?report=exam-performance` and display either real data or the empty state (not the old empty-state hardcoded component that ignored `data`).

- [ ] 7. Replace raw Tailwind colors with CSS variable tokens in Super Admin pages.
      **Target file: `app/(super-admin)/super-admin/page.tsx`**  
      Apply these replacements throughout the file:  
      - `bg-white` → `bg-[var(--color-surface)]`  
      - `border-slate-200` → `border-[var(--color-hairline)]`  
      - `text-slate-900` → `text-[var(--color-ink)]`  
      - `text-slate-500` → `text-[var(--color-ink-muted)]`  
      - `text-slate-400` → `text-[var(--color-ink-muted)]`  
      - `text-slate-600` → `text-[var(--color-ink-secondary)]`  
      - `bg-slate-50` → `bg-[var(--color-canvas)]`  
      - `bg-slate-200` (skeleton pulse div) → `bg-[var(--color-hairline)]`  
      - `divide-slate-100` → `divide-[var(--color-hairline)]`  
      - `hover:bg-slate-50/60` → `hover:bg-[var(--color-canvas)]`  
      - `bg-slate-100 text-slate-700 border-slate-200` (onboarding badge) → `bg-[var(--color-canvas)] text-[var(--color-ink-secondary)] border-[var(--color-hairline)]`  
      - `hover:border-slate-300` → `hover:border-[var(--color-hairline-strong)]`  
      - `text-slate-400 group-hover:text-slate-700` → `text-[var(--color-ink-muted)] group-hover:text-[var(--color-ink)]`  
      
      **Target file: `app/(super-admin)/super-admin/plans/page.tsx`**  
      Replace the toggle's `bg-slate-200` (the off-state background color, line ~52) with `bg-[var(--color-hairline-strong)]`.  
      
      **Leave untouched:** `SuperAdminLayoutClient.tsx` header uses dark `bg-slate-800` / `bg-slate-600` as intentional enterprise dark theme — do not change those. The `audit`, `security`, `payments`, and `institutes` pages already use CSS variables — do not touch them.  
      
      Files: `app/(super-admin)/super-admin/page.tsx`, `app/(super-admin)/super-admin/plans/page.tsx`  
      Verify: `npm run build` — succeeds. Manual check: open `/super-admin` — cards should use the same surface/hairline/ink colors as the rest of the app, and respond correctly to any future dark mode additions.

---

## Summary of Files Changed

| File | Change |
|------|--------|
| `components/shared/Sidebar.tsx` | Comment out Communication nav entry |
| `app/(dashboard)/communication/page.tsx` | Add disabled header comment |
| `components/shared/Topbar.tsx` | Defensive check / add intent comment |
| `app/(auth)/onboarding/page.tsx` | Revoke blob URLs on change and unmount |
| `lib/data/mock.ts` | **DELETE** |
| `lib/data/types.ts` | **DELETE** |
| `components/shared/CommandPalette.tsx` | Debounced live search for students + batches |
| `app/api/reports/route.ts` | Add exam-performance, faculty-load, dropout-risk handlers |
| `app/(dashboard)/reports/page.tsx` | Wire apiReport values + real rendering components |
| `app/(super-admin)/super-admin/page.tsx` | Replace raw Tailwind with CSS variable tokens |
| `app/(super-admin)/super-admin/plans/page.tsx` | Replace `bg-slate-200` toggle with CSS var |

## Gotchas

1. **Faculty load report uses MembershipModel, not a FacultyModel** — there is no dedicated Faculty MongoDB model. Faculty are Membership records with non-student roles. The `BatchModel.facultyId` field is a single ObjectId pointing to the User's `_id`, not the Membership's `_id`.

2. **Exam results are embedded in ExamModel**, not a separate collection — `ExamModel.results[]` is the embedded array. No separate `ExamResultModel` exists.

3. **Dropout risk report is O(n) per-student queries** — acceptable for small institutes (< 500 students) but should be replaced with an aggregation pipeline long-term. Add a TODO comment.

4. **batchListQuerySchema already supports `?search=`** — confirmed in `lib/server/validation.ts`. The `?limit=` param is also supported (max 100). Command Palette can pass both.

5. **Student list API returns `data.data`** (the outer `data` key comes from `withApiHandler`'s response wrapper, then there is a nested `data` key from `listStudents`). Confirmed: `withApiHandler` wraps the return value in `{ success: true, data: <return value> }`, and `listStudents` returns `{ data: PublicStudent[], pagination: {...} }`. So the final response shape is `{ success: true, data: { data: PublicStudent[], pagination: {...} } }`. Command Palette must read `json.data?.data` for students and `json.data?.data` for batches.

6. **mock.ts and types.ts have zero imports** — both are safely deletable. No other file in the codebase imports from either path.

7. **Super admin layout header** (`SuperAdminLayoutClient.tsx`) uses intentional dark `bg-slate-800` — this is correct product design for the enterprise admin shell. Do NOT replace those with CSS variables.
