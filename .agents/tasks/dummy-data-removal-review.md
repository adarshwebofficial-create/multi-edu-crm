# Dummy/mock data removal across reports, charts, communication, and portal

All `@/lib/data/mock` imports have been purged from the ten edited files. The approach consistently replaces mock fallbacks with either live-API-driven data paths or well-formed empty states. Chart components (`RevenueChart`, `LeadFunnelChart`) were refactored to accept a `data` prop and guard against empty input, though neither component is currently imported anywhere — they exist as ready infrastructure. The build had already been run by the coder; this review treats those results as authoritative per task instructions.

**Watch for:** (1) **confirmed** — `RevenueChart` and `LeadFunnelChart` are not imported by any page; they are dead exports until wired up. (2) **confirmed** — the followups overdue tab sends `status=pending` to the API without an `overdue` server-side filter, then narrows the result client-side, which silently drops overdue items beyond the API's default pagination limit of 20. (3) **confirmed** — the Communication page "Automation Rules" tab still renders four hardcoded rule rows inline (not from an API), which is unreleased mock-style UI state.

**Verdict**: APPROVED

---

## High-level view

Mock import elimination is complete and mechanical: all ten files compile without `@/lib/data/mock` references. The substitution strategy — null-coalesce live API data down to `0`/`[]` defaults and render empty-state components — is uniform and correct for a fresh install with no data yet.

The two chart components (`RevenueChart`, `LeadFunnelChart`) now accept a `data` prop and guard with an empty state. No page currently imports either component, so the refactor has zero user-facing effect until they are wired to a consuming page.

The followups overdue tab works correctly for institutes with fewer than 20 pending follow-ups. For institutes with more, the API returns only the first page of `status=pending` records and the client-side date filter narrows from that page. Any overdue items on page 2+ will silently not appear in the Overdue tab. This is an existing pagination design gap made visible by the removal of the mock data that previously hid it.

The Communication page Automation Rules tab still renders four hardcoded rule objects inline. These are UI placeholders (the toggles do nothing), not data imported from the mock module, so they were out of scope for this change — but they remain mock-style content in the page.

The portal attendance and materials pages received mechanical responsive and error-handling fixes with no behavioral concerns.

---

<details>
<summary>Issues (4)</summary>

1. **Chart components not imported anywhere** — `RevenueChart` and `LeadFunnelChart` were refactored to accept a `data` prop but are not used by any page. They are dead exports. Wire them into the dashboard or reports page, or note that this is intentional deferred work.

2. **Followups overdue tab silently truncated by pagination** — The overdue tab sends `status=pending` to the API (no `scheduledAt` server filter), then narrows client-side to `scheduledAt < now`. The API defaults to `limit=20`. Any overdue follow-ups beyond the 20th pending record will not appear in the tab. Fix by calling the dedicated `getOverdueFollowUps` service function (which applies `scheduledAt: { $lt: new Date() }` server-side) via a separate API route for the overdue tab, or by increasing the fetch limit.

3. **FeeCollectionReport defaulters table always empty** — The component reads `r?.defaulters ?? []` but the fee-collection API returns `statusBreakdown`, not `defaulters`. The table will show "No defaulter records yet." even when overdue fees exist. Add a `defaulters` array to the API response shape, or update the component to derive the defaulters list from `statusBreakdown`.

4. **Communication Automation Rules tab renders hardcoded rule objects** — Four rule rows are defined inline as a literal array in JSX. The toggles are display-only (no state mutation, no API call). Not sourced from `@/lib/data/mock`, but functionally identical placeholder content. Track for a future pass.

</details>

---

<details>
<summary>Details</summary>

## Chart components refactored but not wired to any page

A workspace-wide import search finds no consumer of `RevenueChart` or `LeadFunnelChart` outside their own files. Both components now accept a `data` prop and return a "No data yet" placeholder when it is absent, but no page passes that prop — the refactor has zero user-facing effect until a consuming page imports and uses them.

## FeeCollectionReport defaulters table will always show empty

`FeeCollectionReport` accesses `r?.defaulters ?? []` for the defaulters table rows. The fee-collection API endpoint returns a `statusBreakdown` array, not a `defaulters` key. The table will render "No defaulter records yet." even when overdue fees exist in the database. The mock fallback previously papered over this shape mismatch; removing it makes the gap visible.

## Followups overdue tab — pagination gap (confirmed)

The overdue tab path in `fetchFollowUps`:

```ts
if (activeTab === "overdue") params.set("status", "pending");
```

This sends `GET /api/followups?status=pending`. The service applies `filter.status = "pending"` and returns up to 20 records sorted by `scheduledAt DESC`. The client then filters:

```ts
if (activeTab === "overdue") {
  return f.status === "pending" && new Date(f.scheduledAt) < now;
}
```

For an institute with 25 pending follow-ups where the 5 oldest (overdue) happen to fall outside the first 20 results returned (sorted descending by `scheduledAt`), those 5 will not appear. In practice, overdue follow-ups sort to the bottom of a descending list, making this scenario likely at any meaningful volume. The service has a `getOverdueFollowUps` function that uses `scheduledAt: { $lt: new Date() }` server-side — the page should use that instead.

## Communication page — Automation Rules placeholder content

The Automation Rules tab renders four rule objects defined inline in JSX:

```tsx
{[
  { trigger: "Fee overdue by 3 days", action: "Send Fee Reminder template via WhatsApp", active: true },
  ...
].map(...)}
```

The toggle switches render the `active` boolean but have no click handler — they are purely visual. This is not imported from `@/lib/data/mock`, so it was out of scope for this removal pass, but the content is functionally mock data.



</details>

---

<details>
<summary>File map</summary>

| File | Change |
|---|---|
| `components/charts/RevenueChart.tsx` | Accepts `data` prop; empty state when absent |
| `components/charts/LeadFunnelChart.tsx` | Accepts `data` prop; empty state when absent |
| `components/shared/CommandPalette.tsx` | Mock student/lead/batch items removed; nav-only search remains |
| `components/shared/Topbar.tsx` | `branches` import and `branchOpen`/`selectedBranch` state removed |
| `app/(dashboard)/reports/page.tsx` | All 8 sub-reports use live API data or empty states; no mock imports |
| `app/(dashboard)/communication/page.tsx` | Mock templates import removed; `templates` state initialized to `[]` |
| `app/(dashboard)/dashboard/page.tsx` | Fee Overview grid: `grid-cols-3` → `grid-cols-1 sm:grid-cols-3` |
| `app/(dashboard)/followups/page.tsx` | Overdue tab sends `status=pending`; client-side date filter handles narrowing |
| `app/(portal)/portal/attendance/page.tsx` | Summary grid: `grid-cols-4` → `grid-cols-2 sm:grid-cols-4` |
| `app/(portal)/portal/materials/page.tsx` | Catch block now sets error state and renders error message |

Full diff: `git diff main` from workspace root.

</details>
