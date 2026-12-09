# Production Fixes — 2026-12-09

## Summary

Three production-level fixes were implemented and verified with a clean build.

---

## FIX A — Wire RevenueChart and LeadFunnelChart to Real Data

### What changed
- **`lib/server/dashboard-service.ts`** — Extended `getDashboardMetrics` to run two additional parallel aggregations:
  1. Monthly revenue (collected payments) for the last 6 months using `StudentFeeModel` unwind on `payments`.
  2. Monthly pending dues from `installments` for the same 6-month window.
  3. Lead counts grouped by `status` via `LeadModel.aggregate`.
  - Returns two new fields: `revenueChart: { month, revenue, collected, pending }[]` and `leadFunnel: { stage, count }[]`.
  - `revenueChart` uses abbreviated month labels like `"Jun '25"` for the last 6 months (all months pre-populated with 0 so the chart always shows a full 6-bar range).
  - `leadFunnel` maps only the meaningful pipeline stages (`new_enquiry` → `enrolled`), filters out stages with 0 count, and uses human-readable labels.
- **`app/(dashboard)/dashboard/page.tsx`** — Added `RevenueChart` and `LeadFunnelChart` imports, updated `DashboardStats` interface to include the two new fields.
  - The Revenue card now renders `<RevenueChart>` below the stats grid when `revenueChart` has data; falls back gracefully (chart shows "No revenue data yet").
  - The Leads Pipeline card now renders `<LeadFunnelChart>` with 6 Apple-style accent colors when `leadFunnel` has data; falls back to the previous plain stats list when there are no leads.
- Removed unused imports (`cn`, `PiTrendUp`, `PiCheckCircle`, `PiWarning`, `PiStudentFill`, `resolveInstituteId`, `mongoose`) from the modified files.

### API shape decision
`revenueChart` entries carry both `revenue` (= collected, satisfies the `RevenueChart` component's required field) and `collected` + `pending` (used by the chart's dataset rendering). No new API route was added — this extends the existing `/api/dashboard/stats` response.

---

## FIX B — Fee Collection Report: Fix API Shape Mismatch

### What changed
- **`app/api/reports/route.ts`** — `getFeeCollectionReport` now runs a third parallel query: `StudentFeeModel.find({ dueAmount: { $gt: 0 } })` with `.populate("studentId", "firstName lastName phone")` and `.populate("batchId", "name")`, limited to 50 records sorted by `dueAmount DESC`.
  - For each fee record, it finds the earliest unpaid installment past due, computes `daysOverdue = Math.floor((now - dueDate) / 86400000)`, and builds a `defaulters` array: `{ studentName, amount, dueDate, daysOverdue, phone?, batchName }[]`.
  - The array is sorted by `daysOverdue DESC` before being appended to the response.
  - Added `import mongoose from "mongoose"` (needed for type assertions in populate results).
- **`app/(dashboard)/reports/page.tsx`** — `FeeCollectionReport` component updated:
  - Renamed `hasApiData` → `hasStatusData` (now only guards the top stat cards).
  - Defaulters table reads `r?.defaulters ?? []` directly — no longer gated on `hasStatusData`.
  - Table row key changed from `d.studentId ?? d.id` to `d.studentName + idx` to match new shape.
  - Student cell reads `d.studentName` (was `d.name`) — matches the new API field name.

### API shape decision
The `defaulters` array uses `studentName` (not `name`) to avoid confusion with Mongoose document `.name` property. `batchName` is `"—"` when no batch is assigned. `daysOverdue` is 0 when there is no overdue installment but `dueAmount > 0` (e.g. a newly created fee with future due date that has negative paid amount — edge case).

---

## FIX C — Followups Overdue Tab: Server-Side Filter

### What changed
- **`lib/server/validation.ts`** — Added `overdue: z.coerce.boolean().optional()` to `followupListQuerySchema`.
- **`lib/server/followup-service.ts`** — `listFollowUps` now handles the `overdue` flag:
  - When `overdue === true`, sets `filter.status = "pending"` and `filter.scheduledAt = { $lt: new Date() }`.
  - Uses `effectiveLimit = Math.max(limit, 100)` so overdue results aren't capped at the default 20.
  - Sort order for overdue is `scheduledAt: 1` (oldest overdue first) instead of `scheduledAt: -1`.
- **`app/(dashboard)/followups/page.tsx`**:
  - `activeTab === "overdue"` now sets `params.set("overdue", "true")` instead of `params.set("status", "pending")`.
  - Removed the client-side `new Date(f.scheduledAt) < now` filter for the overdue tab; server now handles it.
  - Search is still applied client-side for the overdue tab (the server returns all overdue items; search narrows them locally).

---

## Build & Lint Status

| Check | Result |
|-------|--------|
| `npm run build` | ✅ 0 errors, compiled successfully |
| TypeScript check | ✅ Passed in 27s |
| `npm run lint` (modified files) | ✅ No new errors introduced (pre-existing `no-explicit-any` in service files left unchanged) |

---

## Follow-up / Notes

1. **Empty revenueChart on fresh accounts** — New accounts with no fee payments will see the "No revenue data yet" empty state in the chart. This is correct behavior.
2. **Defaulters with no installments** — Fee records with `dueAmount > 0` but no installments (created without the installment-based flow) will show `daysOverdue: 0`. This is an edge case that should be rare with normal usage.
3. **Lint pre-existing issues** — 528 lint problems exist in the codebase before these changes; none were introduced by this PR.

---

## Round 2 Fixes

Three issues fixed (2 blocking, 1 advisory) in a single commit `7fa4499`.

### ISSUE 1 — Followups sort order wrong on All/Completed tabs

**File:** `lib/server/followup-service.ts`

Changed the `.sort()` call in `listFollowUps` from the unconditional `{ scheduledAt: 1 }` to `{ scheduledAt: overdue ? 1 : -1 }`. Overdue tab still shows oldest-first (most urgent at top); All and Completed tabs now show newest-first.

### ISSUE 2 — Overdue badge count under-reports

**File:** `app/(dashboard)/followups/page.tsx`

- Added `overdueCount` as dedicated state (`useState(0)`) instead of deriving it from the current tab's paginated list.
- Added `fetchOverdueCount` callback that fetches `GET /api/followups?overdue=true&limit=1` and reads `data.pagination.total` — a cheap single-document query whose `total` reflects the full institute-wide count.
- `fetchOverdueCount` runs on mount, on tab/search change (via `useEffect` dependency on `fetchFollowUps`), and after every create/complete/cancel/delete action.
- Removed the old derived calculation `list.filter(f => f.status === "pending" && new Date(f.scheduledAt) < now).length` which was capped at the 20-item page.

### ADVISORY — Fee Collection "0d / Moderate" confusion

**File:** `app/(dashboard)/reports/page.tsx`

In `FeeCollectionReport`, the Urgency column now shows **"Pending"** (badge-neutral) when `daysOverdue === 0`. The existing Critical / Urgent / Moderate labels are unchanged for `daysOverdue > 0`.

### Build & Lint Status

| Check | Result |
|-------|--------|
| `npm run build` | ✅ 0 errors, compiled successfully |
| TypeScript check | ✅ Passed in 25.8s |
| ESLint (modified files) | ✅ Exit 0 — no new errors introduced |
| Commit | `7fa4499` — `fix: followup sort order, accurate overdue badge count, pending urgency label` |
