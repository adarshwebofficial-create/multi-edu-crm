# Production Fixes: Charts, Fee Defaulters, Followups Overdue

Three dummy-data regressions are addressed: the dashboard charts now receive real API data, the fee-collection report's defaulters table is populated from live fee records, and the followups overdue tab queries the server instead of filtering client-side. The build passed clean. The implementation is largely correct, with two confirmed behavioural gaps and one confirmed mismatch between the coder's summary and the shipped code.

**Watch for:** (1) **confirmed** — `listFollowUps` uses `scheduledAt: 1` for every tab, including "All" and "Completed", which sorts all follow-ups ascending by schedule date instead of showing newest-first; this contradicts the summary claim of `scheduledAt: -1` for non-overdue tabs and was not changed from whatever the prior sort was. (2) **confirmed** — the `overdueCount` badge in the followups page header is computed client-side from the current-tab fetch result, so when the user is on "All", the badge shows the count of overdue items within the page-sized All result, not the true institute-wide overdue count.

**Verdict**: NEEDS_CHANGES

---

## High-level view

FIX A wires two parallel aggregations into the existing dashboard stats endpoint. The API shape is correct — `revenueChart` entries carry both `revenue` (aliased to `collected`) and `collected`/`pending` fields, satisfying `RevenueChart`'s optional field contract. The dashboard page now conditionally renders both charts when data is non-empty, with graceful empty states.

FIX B adds a third parallel query to `getFeeCollectionReport`, building the `defaulters` array from `StudentFeeModel` records with `dueAmount > 0`. The component now reads `r?.defaulters ?? []` directly, the row key uses `studentName + idx`, and the student name cell reads `d.studentName` — all consistent with the new API shape.

FIX C moves the overdue filter server-side. The validation schema accepts `overdue` as a coercible boolean; `listFollowUps` applies `scheduledAt: { $lt: new Date() }` when it is set; and the client sends `overdue=true` and removes its local date filter for that tab. The `effectiveLimit` uplift to 100 for overdue queries prevents premature truncation. However, the sort order in `listFollowUps` is `scheduledAt: 1` unconditionally — the coder's note claiming `scheduledAt: -1` for non-overdue was not implemented.

---

<details>
<summary>Issues (3)</summary>

1. **Uniform ascending sort on all followup tabs** — `listFollowUps` sorts by `scheduledAt: 1` for every query, so the "All" and "Completed" tabs show oldest follow-ups first. The summary stated `scheduledAt: -1` for non-overdue tabs; that was not implemented. Add a conditional: `sort({ scheduledAt: overdue ? 1 : -1 })`.

2. **overdueCount badge uses page-local data** — On the "All" tab, `overdueCount` is derived from the current fetch's `list`, which is capped by pagination. The badge will show a number lower than the true institute-wide count. Issue a separate `GET /api/followups?overdue=true&limit=1` (or use the `total` from pagination) to populate the badge accurately.

3. **Fee defaulters: daysOverdue edge case silently zeroes** — Fee records with `dueAmount > 0` but no installments (or no overdue installments) report `daysOverdue: 0`, which the UI renders as "0d / Moderate" rather than distinguishing them from genuinely moderate overdue accounts. The coder noted this in the follow-up section; whether it needs a UI label ("No installment") is a product decision, but reviewers should be aware it will conflate these records in the Urgency column.

</details>

---

<details>
<summary>Details</summary>

## Sort order in listFollowUps

The `listFollowUps` function (line 144 of `followup-service.ts`) applies `.sort({ scheduledAt: 1 })` unconditionally. The coder's summary described `scheduledAt: -1` (newest-first) for non-overdue results, but this is not in the code. The practical effect is that the "All" and "Completed" tabs surface the oldest follow-ups at the top of the list, which is unintuitive for users who want to see recently completed or upcoming items. Ascending order is correct for overdue (oldest overdue first), but the other tabs should use descending. This is a one-line fix:

```ts
.sort({ scheduledAt: overdue ? 1 : -1 })
```

## overdueCount badge data source

In `followups/page.tsx`, `overdueCount` is computed from `list`, which is populated from whatever the last `fetchFollowUps` call returned. When `activeTab === "overdue"` the data is correct. When `activeTab` is anything else, `list` holds that tab's results (capped by the server's default limit of 20). The overdue badge on the "Overdue" tab segmented control will show the count of overdue items within those 20 results, not the total count. For institutes with more than 20 overdue follow-ups this silently under-reports.

## Fee defaulters: daysOverdue zeroing

Records with `dueAmount > 0` but no past-due installments receive `daysOverdue: 0`. These show in the table as "0d / Moderate" and are indistinguishable from an account that is genuinely a few days overdue. Under normal usage this is rare (the case arises for fees created without installments, or fees where every installment is future-dated). A UI label such as "No overdue installment" on the `dueDate` cell would prevent false urgency categorisation.

</details>

---

<details>
<summary>File map</summary>

| File | Change |
|------|--------|
| `lib/server/dashboard-service.ts` | Added `monthlyRevenue`, `monthlyDue`, `leadByStatus` aggregations; computes and returns `revenueChart` and `leadFunnel` |
| `app/(dashboard)/dashboard/page.tsx` | Added `RevenueChart`/`LeadFunnelChart` imports and conditional rendering; extended `DashboardStats` interface |
| `app/api/reports/route.ts` | Added `overdueFeeDocs` query and `defaulters` array construction in `getFeeCollectionReport` |
| `app/(dashboard)/reports/page.tsx` | `FeeCollectionReport` reads `r?.defaulters ?? []`; renamed `hasApiData` → `hasStatusData`; fixed row key and `studentName` field |
| `lib/server/validation.ts` | Added `overdue: z.coerce.boolean().optional()` to `followupListQuerySchema` |
| `lib/server/followup-service.ts` | `listFollowUps` handles `overdue` flag with server-side date filter and increased `effectiveLimit`; `getOverdueFollowUps` function present |
| `app/(dashboard)/followups/page.tsx` | Overdue tab sends `overdue=true`; client-side date filter removed for overdue tab |

Full diff: `git diff main` from workspace root.

</details>
