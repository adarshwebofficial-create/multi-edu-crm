# Implementation Plan — Dummy Data Removal & Responsive Fixes

## Overview

Six files import from `@/lib/data/mock` for UI rendering. Two chart components accept no props and are entirely driven by mock data. Two portal pages have minor hardening issues. The work is ordered so that chart components are fixed before the pages that consume them.

---

- [ ] 1. Fix `RevenueChart` — accept a `data` prop instead of reading from mock.

  **What to do:** Remove the `revenueChartData` import. Change the component signature to `function RevenueChart({ data }: { data?: { month: string; revenue: number; collected?: number; pending?: number }[] })`. Build Chart.js dataset arrays from the `data` prop. When `data` is `undefined` or `data.length === 0`, render the empty state div instead of the `<Line>` chart:

  ```tsx
  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-full min-h-[180px] text-[var(--color-muted)] text-[13px]">
        No revenue data yet
      </div>
    );
  }
  ```

  Derive `labels` as `data.map(d => d.month)`, `collected` as `data.map(d => d.collected ?? d.revenue ?? 0)`, `pending` as `data.map(d => d.pending ?? 0)`.

  **Files:** `components/charts/RevenueChart.tsx`

  **Verify:** `npx tsc --noEmit` — no TypeScript errors on this file.

---

- [ ] 2. Fix `LeadFunnelChart` — accept a `data` prop instead of reading from mock.

  **What to do:** Remove the `leadFunnelData` import. Change the component signature to:

  ```tsx
  interface FunnelItem { stage: string; count: number; color: string; }
  function LeadFunnelChart({ data }: { data?: FunnelItem[] })
  ```

  When `data` is `undefined` or `data.length === 0`, render:

  ```tsx
  <div className="flex items-center justify-center h-full min-h-[180px] text-[var(--color-muted)] text-[13px]">
    No lead data yet
  </div>
  ```

  Replace all references to `leadFunnelData` inside the render with `data`. The `max` variable becomes `data[0].count`.

  **Files:** `components/charts/LeadFunnelChart.tsx`

  **Verify:** `npx tsc --noEmit` — no TypeScript errors on this file.

---

- [ ] 3. Fix `CommandPalette` — remove all mock imports and mock-derived item arrays.

  **What to do:**
  - Remove all three mock imports: `students`, `leads`, `batches` from `@/lib/data/mock`.
  - Delete the `studentItems`, `leadItems`, and `batchItems` arrays (the `.slice(0, 20).map(...)` blocks).
  - Remove them from the `allItems` spread: change `const allItems = [...navCommands, ...studentItems, ...leadItems, ...batchItems]` to just `const allItems = [...navCommands]`.
  - Add a comment above `allItems`:
    ```ts
    // TODO: wire live search API for students/leads/batches
    const allItems = [...navCommands];
    ```
  - Leave all modal/keyboard/UI behavior completely intact. The search still filters `navCommands` when a query is typed.

  **Files:** `components/shared/CommandPalette.tsx`

  **Verify:** `npx tsc --noEmit` — no errors. Open the command palette in the browser; nav links appear; no crashes.

---

- [ ] 4. Fix `Topbar` — remove mock `branches` import and dead branch-selector state.

  **What to do:**
  - Remove the line `import { branches } from "@/lib/data/mock";`
  - Remove `const [selectedBranch, setSelectedBranch] = useState(branches[0]);`
  - Remove `const [branchOpen, setBranchOpen] = useState(false);`
  - The branch chip/badge UI (the `<div className="relative hidden sm:block">` block that wraps `PiBuildings` and the institute name) is **kept** — it already reads from `user.instituteLogo` / `user.instituteName` / `user.subscriptionPlan` and has nothing to do with the mock `branches` array. The only mock usage was the initialisation of `selectedBranch` state which is never rendered.
  - Remove `setBranchOpen(false)` calls in the notification button's `onClick` and the user menu button's `onClick`, since `branchOpen` state is gone.
  - In the click-outside overlay condition, remove `branchOpen` from the `||` guard: change `{(branchOpen || notifOpen || userMenuOpen) && ...}` to `{(notifOpen || userMenuOpen) && ...}`. Also remove `setBranchOpen(false)` from the overlay's `onClick`.

  **Files:** `components/shared/Topbar.tsx`

  **Verify:** `npx tsc --noEmit` — no errors. Topbar renders; institute name, notifications, and user menu all work.

---

- [ ] 5. Fix `Reports` page — remove all mock imports; replace mock fallbacks with null-safe expressions or empty states.

  This is the largest change. Apply these sub-steps in order within the same edit:

  **5a — Remove the import line entirely:**
  ```ts
  import {
    revenueChartData, studentFees, feeDefaulters, students,
    batches, faculty, leads, examResults, exams,
  } from "@/lib/data/mock";
  ```

  **5b — `RevenueReport` component:** Replace mock fallback chain with null-safe expressions:
  - `totalCollected`: `r?.total?.totalCollected ?? 0`
  - `totalDue`: `r?.total?.totalDue ?? 0`
  - `totalBilled`: `r?.total?.totalBilled ?? 0`
  - `collectionPct`: `r?.recoveryRate ?? (totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0)`
  - Remove `monthlyData` variable (it was unused in render).
  - Replace the `<tbody>` rows that map over `revenueChartData.labels` with:
    ```tsx
    {(r?.monthly ?? []).map((m: any) => {
      const col = m.collected ?? 0;
      const pen = m.pending ?? 0;
      const tot = col + pen;
      const rate = tot > 0 ? Math.round((col / tot) * 100) : 0;
      return (
        <tr key={m.month}>
          <td className="font-heading font-600 text-sm">{m.month}</td>
          <td className="font-mono text-sm text-[var(--color-success)]">₹{(col/1000).toFixed(0)}K</td>
          <td className="font-mono text-sm text-[var(--color-danger)]">₹{(pen/1000).toFixed(0)}K</td>
          <td className="font-mono text-sm">₹{(tot/1000).toFixed(0)}K</td>
          <td>
            <div className="flex items-center gap-2">
              <div className="w-20 h-1.5 bg-[var(--color-canvas)] rounded-full overflow-hidden border border-[var(--color-hairline)]">
                <div className="h-full rounded-full bg-[var(--color-success)]" style={{ width: `${rate}%` }} />
              </div>
              <span className="font-mono text-xs">{rate}%</span>
            </div>
          </td>
        </tr>
      );
    })}
    ```
    When `r?.monthly` is empty, the table body is empty — add a no-data row:
    ```tsx
    {(r?.monthly ?? []).length === 0 && (
      <tr><td colSpan={5} className="text-center py-6 text-sm text-[var(--color-ink-muted)]">No monthly data available yet.</td></tr>
    )}
    ```

  **5c — `LeadROIReport` component:** Remove the `else` branch that iterates over `leads`. The function already handles the `bySource.length > 0` case properly with API data. For the empty case, show an empty-state inside the table:
  - Delete: `} else { leads.forEach((l) => { ... }); }` block.
  - After `bySource.forEach(...)`, add a guard: when `bySource.length === 0` render:
    ```tsx
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <PiUsers size={32} className="text-[var(--color-ink-muted)] mb-3" />
      <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No data available</p>
      <p className="text-xs text-[var(--color-ink-muted)] mt-1">Lead source breakdown will appear once leads are added.</p>
    </div>
    ```
  - Also remove the `leads` import usage; `sourceMap` construction now only runs when `bySource.length > 0`.

  **5d — `BatchProfitReport` component:** Remove the mock fallback branch. When `apiBatches.length === 0` (no API data), show empty state instead of rendering mock batch rows:
  ```tsx
  if (!hasApiData) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <PiCalendarBlank size={32} className="text-[var(--color-ink-muted)] mb-3" />
        <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No data available</p>
        <p className="text-xs text-[var(--color-ink-muted)] mt-1">Batch profitability will appear once fee data is recorded.</p>
      </div>
    );
  }
  ```
  Remove the `else` branch that maps over `batches` and joins with `studentFees`/`students`.

  **5e — `ExamPerfReport` component (apiReport: null):** Completely replace the current implementation that maps over `exams`/`examResults`/`batches` with a static empty state:
  ```tsx
  function ExamPerfReport({ data }: { data?: ReportData }) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <PiExam size={32} className="text-[var(--color-ink-muted)] mb-3" />
        <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No data available</p>
        <p className="text-xs text-[var(--color-ink-muted)] mt-1">Exam performance trends will appear once test results are recorded.</p>
      </div>
    );
  }
  ```

  **5f — `AttendanceReport` component:** Remove the fallback `return` block (the second `<table>` block) that maps over `batches` and `students`. When `!hasApiData`, show empty state:
  ```tsx
  if (!hasApiData) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <PiCheckSquare size={32} className="text-[var(--color-ink-muted)] mb-3" />
        <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No data available</p>
        <p className="text-xs text-[var(--color-ink-muted)] mt-1">Attendance data will appear once daily sessions are recorded.</p>
      </div>
    );
  }
  ```

  **5g — `FacultyLoadReport` component (apiReport: null):** Replace entirely with static empty state:
  ```tsx
  function FacultyLoadReport({ data }: { data?: ReportData }) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <PiChalkboardTeacher size={32} className="text-[var(--color-ink-muted)] mb-3" />
        <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No data available</p>
        <p className="text-xs text-[var(--color-ink-muted)] mt-1">Faculty load data will appear once batch assignments are configured.</p>
      </div>
    );
  }
  ```

  **5h — `DropoutReport` component (apiReport: null):** Replace entirely with static empty state:
  ```tsx
  function DropoutReport({ data }: { data?: ReportData }) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <PiPulse size={32} className="text-[var(--color-ink-muted)] mb-3" />
        <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No data available</p>
        <p className="text-xs text-[var(--color-ink-muted)] mt-1">Dropout risk scores will appear once student activity data accumulates.</p>
      </div>
    );
  }
  ```

  **5i — `FeeCollectionReport` component:** Replace the `feeDefaulters` fallback with null-safe expressions:
  - `totalOverdue`: `hasApiData ? ... : 0`
  - `defaulterCount`: `hasApiData ? ... : 0`
  - Replace the `<tbody>` rows that map over `feeDefaulters` with:
    ```tsx
    {hasApiData
      ? (r?.defaulters ?? []).map((d: any) => ( /* existing shape */ ))
      : null}
    {!hasApiData && (
      <tr><td colSpan={5} className="text-center py-6 text-sm text-[var(--color-ink-muted)]">No defaulter records yet.</td></tr>
    )}
    ```
    If the API returns a `defaulters` array in the response use it; if not, the no-data row shows. Check `r?.defaulters` exists in the API response — if the shape doesn't include it, the no-data row covers it safely.

  **Files:** `app/(dashboard)/reports/page.tsx`

  **Verify:** `npx tsc --noEmit` — no errors. Navigate to /reports, open each report card — no console errors about undefined reads.

---

- [ ] 6. Fix `Communication` page — remove mock `communicationTemplates` import and usage.

  **What to do:**
  - Remove `import { communicationTemplates } from "@/lib/data/mock";`
  - Add state for templates: `const [templates, setTemplates] = useState<typeof communicationTemplates>([]);`
    Since there is no `/api/communication/templates` endpoint wired, initialise to empty array.
  - Change `const [selectedTemplate, setSelectedTemplate] = useState(communicationTemplates[0]);` to `const [selectedTemplate, setSelectedTemplate] = useState<(typeof templates)[0] | null>(null);`
  - In the Templates tab, replace the left-column `communicationTemplates.map(...)` list with `templates.map(...)`.
  - Guard the right-column preview: when `selectedTemplate === null`, render an empty state:
    ```tsx
    {selectedTemplate === null ? (
      <div className="flex flex-col items-center justify-center py-16 text-center h-full">
        <PiChatCircle size={32} className="text-[var(--color-ink-muted)] mb-3" />
        <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No templates yet</p>
        <p className="text-xs text-[var(--color-ink-muted)] mt-1">Create your first WhatsApp template using the button above.</p>
      </div>
    ) : (
      /* existing preview JSX using selectedTemplate.name, .body, .category, .variables */
    )}
    ```
  - Add `PiChatCircle` to the existing `react-icons/pi` import line.
  - Keep the "New Template" button, plan lock banner, tabs, and Automation Rules tab exactly as they are.

  **Risk:** `communicationTemplates` type must be inferred or explicitly typed. Use `typeof communicationTemplates[0]` from the existing import before removing it, or define a local `Template` interface:
  ```ts
  interface Template { id: string; name: string; category: string; body: string; variables: string[]; }
  const [templates, setTemplates] = useState<Template[]>([]);
  ```

  **Files:** `app/(dashboard)/communication/page.tsx`

  **Verify:** `npx tsc --noEmit` — no errors. /communication page renders with empty template list and empty-state message.

---

- [ ] 7. Responsive fix — `Dashboard` page Fee Overview grid.

  **What to do:** In `app/(dashboard)/dashboard/page.tsx`, find the `grid grid-cols-3` in the Fee Overview card and change it to `grid grid-cols-1 sm:grid-cols-3`. This prevents the three-column "Total Revenue / Outstanding Dues / Defaulters" stat row from cramping on mobile.

  Exact string to find:
  ```tsx
  <div className="grid grid-cols-3 gap-4 p-4 bg-black/[0.025] ...
  ```
  Change `grid-cols-3` to `grid-cols-1 sm:grid-cols-3`.

  **Files:** `app/(dashboard)/dashboard/page.tsx`

  **Verify:** `npx tsc --noEmit` — no errors. At 375px viewport width the three stats stack vertically.

---

- [ ] 8. Responsive fix — Portal Attendance summary grid.

  **What to do:** In `app/(portal)/portal/attendance/page.tsx`, find the `grid grid-cols-4` in the Summary section and change it to `grid grid-cols-2 sm:grid-cols-4`.

  Exact string to find:
  ```tsx
  <div className="grid grid-cols-4 gap-3">
  ```
  Change to `grid grid-cols-2 sm:grid-cols-4`.

  **Files:** `app/(portal)/portal/attendance/page.tsx`

  **Verify:** `npx tsc --noEmit` — no errors. At 375px viewport the four stats render in two columns.

---

- [ ] 9. Bug fix — Portal Materials page: replace empty `catch {}` with proper error handling.

  **What to do:** In the `load()` function inside the `useEffect`, the catch block is `catch {}` which silently swallows errors. Replace it with:
  ```tsx
  const [error, setError] = useState<string | null>(null);
  ```
  Add `setError` state at the top of the component (alongside the existing `useState` declarations), then:
  ```tsx
  } catch (e: any) {
    console.error("Failed to load materials:", e);
    setError(e?.message ?? "Failed to load materials");
  }
  ```
  Render the error below the loading check:
  ```tsx
  if (error) return (
    <div className="py-10 text-center text-sm text-red-600">{error}</div>
  );
  ```
  Add this check after `if (loading) return ...`.

  **Files:** `app/(portal)/portal/materials/page.tsx`

  **Verify:** `npx tsc --noEmit` — no errors. `catch` block no longer silently fails.

---

- [ ] 10. Bug fix — Followups page overdue tab URL param (investigation finding).

  **What to do:** After reading `followupListQuerySchema` and `followup-service.ts`, the current overdue tab behaviour is correct:
  - It sends `status=pending&upcoming=false`.
  - `z.coerce.boolean()` parses `"false"` as `false`, so `if (upcoming)` in the service is falsy — no `scheduledAt` filter is applied server-side.
  - All pending follow-ups come back and the client-side filter (`f.status === "pending" && new Date(f.scheduledAt) < now`) correctly narrows to overdue ones.

  However, `upcoming=false` is unnecessary noise. Remove it for cleanliness:
  ```ts
  if (activeTab === "overdue") {
    params.set("status", "pending");
    // No upcoming param — client-side date filter handles overdue narrowing
  }
  ```
  Also add a `search` param for the overdue tab (currently it's excluded because the `if (activeTab === "overdue")` block returns early before the `if (search)` line is reached). Fix the params construction to always append `search` when set, regardless of tab:
  ```ts
  if (search) params.set("search", search);
  // then tab-specific params below
  if (activeTab === "pending") params.set("status", "pending");
  if (activeTab === "completed") params.set("status", "completed");
  if (activeTab === "overdue") params.set("status", "pending");
  ```

  **Files:** `app/(dashboard)/followups/page.tsx`

  **Verify:** `npx tsc --noEmit` — no errors. Switching to Overdue tab fetches pending items; client-side date filter shows past-due ones only.

---

## Dependency Order

Items 1–2 (chart components) must be completed before item 5 (reports page) if the reports page is ever updated to use them directly. Currently the reports page does not import `RevenueChart` or `LeadFunnelChart` so items 1–4 are independent of each other. Items 5–10 are also independent of each other. Safe execution order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10.

## Risks

| Risk | Mitigation |
|---|---|
| `RevenueChart` or `LeadFunnelChart` used in another page not found in search | The grep for `import.*RevenueChart` returned only the chart file itself — neither component is imported elsewhere yet. |
| Communication page `selectedTemplate` type becomes `null` and downstream JSX accesses `.name` | Guarded with the `selectedTemplate === null` empty-state check in item 6. |
| Fee Collection report `r?.defaulters` path may not match API response shape | Used null coalescing `r?.defaulters ?? []`; the no-data row is the safe fallback. |
| Removing `branchOpen` state from Topbar breaks the click-outside overlay logic | Explicitly addressed in item 4 — remove `branchOpen` from the overlay condition. |
| Reports page still imports `getAvatarUrl` from `@/lib/utils` for `FacultyLoadReport` which is now deleted | Remove the `getAvatarUrl` import when deleting `FacultyLoadReport`. |
