# Implementation Plan — Reports Fix & Premium UI Redesign

> **Worktree:** `c:\Users\Adarsh\Desktop\agency\multi-edu-crm\expecto-edu-crm`
> **Verification command:** `npm run build` (zero TypeScript errors = passing)
> **Charting library:** `chart.js` + `react-chartjs-2` (already installed — no new packages)
> **No new npm packages needed.**

---

## Investigation Findings

### Schema (from `lib/server/models.ts`)

| Model | Key fields relevant to reports |
|---|---|
| `StudentFee` | `instituteId`, `paidAmount` (Number), `dueAmount` (Number), `netPayable` (Number), `status` ("paid"/"partial"/"overdue"/"unpaid"), `batchId`, `payments[]` (each has `amount: Number`, `paidDate: Date`), `installments[]` |
| `Batch` | `instituteId`, `name`, `course`, `studentIds[]`, `maxCapacity`, `facultyId` |
| `Student` | `instituteId`, `firstName`, `lastName`, `admissionNumber`, `status` |
| `Attendance` | `instituteId`, `batchId`, `date` (string "YYYY-MM-DD"), `records[]` (studentId, status: "present"/"absent"/"late"/"excused") |
| `Exam` | `instituteId`, `title`, `subject`, `totalMarks`, `passingMarks`, `results[]` (studentId, marksObtained, isAbsent), `resultsPublished` |
| `Membership` | `instituteId`, `userId` → `User.name`, `User.subjects`, `role`, `status` |
| `Lead` | `instituteId`, `source`, `status` ("enrolled" = converted) |

### Root causes of all 8 reports showing 0 / no data

**Revenue Report (critical — ₹45,000 showing as ₹0):**
- `getRevenueReport()` monthly aggregate returns `{ month: d._id, revenue: d.revenue }` but the UI `RevenueReport` component reads `m.collected` and `m.pending` — both are `undefined`, so both render as `₹0K` in every row.
- Fix: change the return map to `{ month: d._id, collected: d.revenue, pending: 0 }`.
- The total stats (`totalCollected`, `totalDue`) are computed correctly from `$sum of $paidAmount` / `$sum of $dueAmount` and the UI reads `r?.total?.totalCollected` — this SHOULD work if the StudentFee doc's `paidAmount` field is set to 45000. If it still shows 0, it means the `$push: {payments}` succeeded but the `$inc: {paidAmount}` in `recordPayment()` atomically failed — diagnose by checking the actual doc.

**Fee Collection Summary (critical — 0 students):**
- `getFeeCollectionReport()` monthly aggregate unwinds `$payments` and groups by `$payments.paidDate` — returns `{ _id: "YYYY-MM", collected, count }`. The UI does not render the monthly array; it renders `statusBreakdown` and `defaulters`. Those parts are correct. The "0 students" symptom comes from the UI's `defaulterCount` computation: `statusBreakdown.filter(s => s.status === "overdue").reduce(...)` — if the student is "paid" (not "overdue"), defaulterCount is 0, which is correct. The misleading "0 students" in the KPI is the defaulters count being 0 (not total students). The statusBreakdown should show `{status: "paid", count: 1}` — that IS working, the UI just shows it as a stat card below the first two. This is a UI display bug: the first two KPI cards are hardcoded as "Defaulters" and "Total Overdue" which will both be 0 for a fully-paid student — the UI looks broken even when data is correct.

**Batch Profitability:**
- Logic correct. If `batchId` is not set on the StudentFee document (fee was assigned without selecting a batch), the per-batch aggregate finds 0 fees. No pipeline bug. Returns correct empty state.

**Exam Performance Trends:**
- Logic correct but `doc.results` could be `undefined` on old docs — add `Array.isArray()` guard.

**Attendance Compliance:**
- Logic correct. Returns empty if no attendance recorded.

**Faculty Load Report:**
- Logic correct. Returns empty if no batches have `facultyId` set.

**Dropout Risk Summary:**
- Logic correct. If no active students, returns empty.

**Lead Source ROI:**
- Logic correct. Returns empty if no leads exist.

---

## TASK 1 — API Fixes

- [ ] 1. **Fix Revenue Report monthly field name mismatch** in `getRevenueReport()`.
      The monthly aggregate correctly sums `$payments.amount` per month and names the result `revenue`. The UI reads `m.collected` and `m.pending`. Fix: in the return statement, change the `.map()` from `{ month: d._id, revenue: d.revenue }` to `{ month: d._id, collected: d.revenue, pending: 0 }`.
      Also add a `$match: { 'payments.paidDate': { $exists: true } }` stage after `$unwind: "$payments"` to skip documents with no payment dates, preventing null group keys.
      Files: `app/api/reports/route.ts`
      Verify: `npm run build` passes. With dev server running, GET `/api/reports?report=revenue` returns `data.monthly[0].collected > 0`.

- [ ] 2. **Fix Revenue Report total returning 0 — defensive guard**.
      The `totalStats` aggregate (`$sum of $paidAmount`) is correct but add a `$match: { paidAmount: { $gt: 0 } }` before the group stage to avoid scanning unpaid docs. Also rename `totalBilled` to match the schema field name (it uses `$sum: "$netPayable"` which is correct).
      Add a parallel `$sum: "$paidAmount"` check: if `totalCollected` is still 0 after the fix, log `ctx.institute._id` and `StudentFeeModel.countDocuments(withInstituteScope(ctx, {}))` to surface any instituteId mismatch during development.
      Files: `app/api/reports/route.ts`
      Verify: Revenue Report shows ₹45K in the "Total Collected" card.

- [ ] 3. **Fix Fee Collection Summary UI display logic** so it shows meaningful data for a fully-paid student.
      The API data is correct (statusBreakdown has `{status:"paid", count:1}`). The UI's first two KPI cards are "Defaulters" (always 0 if nobody is overdue) and "Total Overdue" (also 0). Add a third dynamic card computed from `statusBreakdown`: show "Total Students" (sum of all status counts), "Total Collected" (pulled from a new field in the API response), and "Fully Paid" (count where `status="paid"`).
      In `getFeeCollectionReport()`, add `totalCollected: monthlyData.reduce((s,d) => s + (d.collected??0), 0)` to the return body. Also add the top-level `$sum` aggregate for `paidAmount` similar to the revenue report.
      Files: `app/api/reports/route.ts`, `app/(dashboard)/reports/page.tsx`
      Verify: Fee Collection Summary shows "1 paid" account.

- [ ] 4. **Fix ExamPerformanceReport null-safety**.
      Add `const results = Array.isArray(doc.results) ? doc.results : [];` in `getExamPerformanceReport()` instead of `const results = doc.results ?? []` to guard against corrupt documents.
      Files: `app/api/reports/route.ts`
      Verify: `npm run build` passes.

- [ ] 5. **Add `$limit` to Attendance daily output** to prevent unbounded result sets on institutes with long attendance history.
      Change existing `{ $sort: { _id: 1 } }` to be followed by `{ $limit: 60 }` (60 days max). Already has this but confirm it's present.
      Files: `app/api/reports/route.ts`
      Verify: `npm run build` passes.

---

## TASK 2 — Premium UI Redesign

All changes are in the **single file**: `app/(dashboard)/reports/page.tsx`

The file is `"use client"` and contains all 8 report view components inline. No new files needed.

- [ ] 6. **Register Chart.js Bar and Doughnut components** at the top of the file.
      Add imports: `import { Bar, Doughnut } from "react-chartjs-2"` and register `BarElement, ArcElement, CategoryScale, LinearScale, Tooltip, Legend` from `"chart.js"`.
      The `ChartJS.register(...)` call should be at module level (before any component function). This is the same pattern as `components/charts/RevenueChart.tsx`.
      Files: `app/(dashboard)/reports/page.tsx`
      Verify: `npm run build` passes (no "Chart is not registered" runtime errors).

- [ ] 7. **Upgrade the Reports Index page**.
      Replace the current `<button>` grid with the following layout:
      1. Page header: `<h1>` "Reports & Analytics" + `<p>` subtitle, same as now.
      2. Category filter: a row of pill buttons using the `.apple-segmented` / `.apple-segmented-item` / `.apple-segmented-item-active` CSS classes from `globals.css`. Pills: "All", "Finance", "Academic", "Marketing", "Operations", "Retention". Add a `categoryFilter` state (string, default "All").
      3. Report card grid (filtered by category): each card uses the `.apple-card` CSS class (glassmorphism from `globals.css`). Card anatomy: 48px icon circle (using CSS var colors per category), title in `font-heading font-700`, tag badge, description in `text-[var(--color-ink-muted)]`, `PiArrowRight` chevron on hover. Apply `.stagger-children` to the grid for staggered entry animations.
      Files: `app/(dashboard)/reports/page.tsx`
      Verify: Index renders with category filter, clicking "Finance" shows only 3 Finance reports.

- [ ] 8. **Upgrade the report header (open-report view)**.
      When `activeReport` is set, replace the current plain header with a `Card` component (from `components/ui/card.tsx`) containing: back button, 48px icon circle, `<h1>` title, `<p>` description, category tag badge, and Export CSV `Button`. Use `padding="md"` on the Card.
      Files: `app/(dashboard)/reports/page.tsx`
      Verify: Opening any report shows the new header card.

- [ ] 9. **Upgrade RevenueReport component**.
      1. Replace the 3 plain stat boxes with `KpiCard` components (from `components/shared/KpiCard.tsx`): "Total Collected" (`isMonetary`, `prefix="₹"`, `changeDirection="up"` if collected>0), "Total Due" (`isMonetary`, `prefix="₹"`, `changeDirection="down"` if due>0), "Collection Rate" (`suffix="%"`).
      2. Add a Line chart ABOVE the monthly table using the existing `RevenueChart` component from `components/charts/RevenueChart.tsx`. Pass `data={r?.monthly ?? []}` — the fixed API now returns `{month, collected, pending}` which matches the `RevenueChart` prop interface.
      3. Keep the monthly breakdown table below the chart. Wrap it in a `Card` component.
      Files: `app/(dashboard)/reports/page.tsx`
      Verify: Revenue Report shows 3 animated KPI cards + Line chart + table.

- [ ] 10. **Upgrade FeeCollectionReport component**.
       1. Replace 3 stat boxes with `KpiCard` components: "Total Students" (sum of all status counts), "Fully Paid" (count where status=paid), "Overdue" (count where status=overdue).
       2. Add a Doughnut chart showing the status breakdown. Use Chart.js `Doughnut` imported in step 6. Dataset: labels from `statusBreakdown.map(s => s.status)`, data from `statusBreakdown.map(s => s.count)`, backgroundColor: paid=`#34C759`, partial=`#FF9500`, overdue=`#FF3B30`, unpaid=`rgba(142,142,147,0.5)`.
       3. Layout: Doughnut chart on the right (200×200px), defaulters table on the left, in a CSS grid `grid-cols-1 lg:grid-cols-[1fr_220px]`.
       4. Upgrade defaulter rows: add colored dot (red/amber/green) before student name, stack name + phone, show amount in large `font-mono`.
       Files: `app/(dashboard)/reports/page.tsx`
       Verify: Fee Collection shows Doughnut chart + upgraded table.

- [ ] 11. **Upgrade ExamPerfReport component**.
       1. Add 3 KPI cards: "Total Exams" (exams.length), "Avg Pass Rate" (mean of all passRate values), "Top Score" (max of all highestScore values).
       2. In the table, replace the plain `{e.passRate}%` cell with a mini horizontal progress bar + the percentage, color-coded green/amber/red.
       3. Wrap table in a `Card` component.
       Files: `app/(dashboard)/reports/page.tsx`
       Verify: Exam Performance shows 3 KPI cards and progress bars in table.

- [ ] 12. **Upgrade AttendanceReport component**.
       1. Add 3 KPI cards: "Total Sessions" (`apiDaily.length`), "Avg Attendance" (mean of all `d.percentage`), "Below 75%" (count of days where `d.percentage < 75`).
       2. Add a Bar chart above the table. Use `Bar` from `react-chartjs-2`. Dataset: labels = last 15 dates from `apiDaily`, data = `d.percentage`. Bar colors: dynamic based on value using `backgroundColor: apiDaily.map(d => d.percentage >= 85 ? '#34C759' : d.percentage >= 75 ? '#FF9500' : '#FF3B30')`. Chart height: 200px.
       3. Keep the existing daily table below.
       Files: `app/(dashboard)/reports/page.tsx`
       Verify: Attendance shows 3 KPI cards + Bar chart + daily table.

- [ ] 13. **Upgrade BatchProfitReport component**.
       1. Add 3 KPI cards: "Total Batches" (`apiBatches.length`), "Avg Utilization" (mean of `b.occupancy`), "Total Collected" (sum of `b.totalCollected`, `isMonetary=true, prefix="₹"`).
       2. Keep the existing utilization progress bar in table rows.
       3. Wrap table in a `Card` component.
       Files: `app/(dashboard)/reports/page.tsx`
       Verify: Batch Profitability shows 3 KPI cards.

- [ ] 14. **Upgrade LeadROIReport component**.
       1. Add 3 KPI cards: "Total Leads" (sum of `bySource[].count`), "Enrolled" (from `byStatus` where status="enrolled", if available, else 0), "Best Source" (source with highest count, as a text label — use `suffix=""` and pass the count as `value`).
       2. Keep the existing source breakdown table.
       Files: `app/(dashboard)/reports/page.tsx`
       Verify: Lead ROI shows 3 KPI cards.

- [ ] 15. **Upgrade FacultyLoadReport component**.
       1. Add 3 KPI cards: "Total Faculty", "Total Batches" (sum of `f.batchCount`), "Total Students" (sum of `f.studentCount`).
       2. Keep the existing table.
       Files: `app/(dashboard)/reports/page.tsx`
       Verify: Faculty Load shows 3 KPI cards.

- [ ] 16. **Upgrade DropoutReport component**.
       1. Replace the 3 plain stat boxes with `KpiCard` components: "High Risk" (danger color via `changeDirection="down"`), "Medium Risk", "Total Monitored".
       2. In the table, add a colored left-border or background tint per row: high risk rows get `className="bg-[var(--color-danger)]/[0.025]"` applied inline.
       3. Wrap the table in a `Card` component.
       Files: `app/(dashboard)/reports/page.tsx`
       Verify: Dropout Risk shows 3 animated KPI cards with risk-colored rows.

---

## TASK 3 — Build Quality

- [ ] 17. **Final TypeScript audit and build verification**.
       Confirm:
       - All new `KpiCard` usages pass `value: number` (not string) — use `Number(computed)` where needed.
       - All `Bar` and `Doughnut` Chart.js registrations are at module level before any component function uses them.
       - No unused imports introduced.
       - `react-chartjs-2` and `chart.js` are already in `package.json` dependencies — no install needed.
       - The `Bar` chart `options.scales.y` uses `type: 'linear'` (already registered via `LinearScale`).
       - `KpiCard` `change` prop is optional — only pass it when a meaningful delta is available.
       Run `npm run build` from the worktree root. Expected: 0 errors, 0 warnings related to these changes.
       Files: `app/(dashboard)/reports/page.tsx`, `app/api/reports/route.ts`
       Verify: `npm run build` exits 0.

---

## Implementation Order

Items 1–5 (API fixes) must be done before items 6–16 (UI redesign) because the UI components read specific field names from the API response. Item 17 is last.

Items 6 (chart registration) must be done before items 9, 10, 11, 12 (which use `Bar`/`Doughnut`).

Items 7–8 (index + header) are independent of items 9–16 (individual report upgrades) and can be done in parallel logically, but since they're all in one file, implement top-to-bottom.

## No new npm packages

Chart.js (`^4.5.1`) and `react-chartjs-2` (`^5.3.1`) are already in `package.json`.
`KpiCard`, `Card`, `Button` components already exist.
`react-icons/pi` already installed.
Zero new dependencies needed.
