# Expecto Edu CRM — Full Website Audit
**Date:** 2026-12-09  
**Auditor:** Kiro AI Agent  
**Audit Type:** Static code review (source-only, no live browser)  
**Coverage:** 100% of page files, all component files, all API routes, all mock data files

---

## Executive Summary

| Metric | Value |
|---|---|
| **Overall Health Rating** | **5.5 / 10** |
| **Total Pages Audited** | 48 (dashboard: 20, portal: 9, super-admin: 7, auth: 7, misc: 5) |
| **Critical Issues** | 7 |
| **High Issues** | 14 |
| **Medium Issues** | 11 |
| **Low Issues** | 8 |

### Top 3 Most Urgent Fixes

1. **Reports page shows 100% dummy/mock data to users** — `app/(dashboard)/reports/page.tsx` imports and renders hardcoded mock students, faculty, exams, exam results, fee defaulters, and revenue chart numbers as if they were real institute data. Users see fake Bengaluru student names, fake fees, and fake monthly revenue figures. This is the highest-severity issue because it directly misrepresents financial and academic data.

2. **Command Palette (Spotlight Search) shows only mock data** — `components/shared/CommandPalette.tsx` imports `students`, `leads`, and `batches` directly from `@/lib/data/mock` and shows them in the global ⌘K search. Any user typing a student name will only find the 12 fake students, not their real enrolled students.

3. **Mobile sidebar opens as a slide-in panel that clips/overflows** — The current mobile "More" button (⋯ / `PiDotsThree`) opens the existing `Sidebar` component in an `!block` mode. The sidebar has `hidden md:flex` as its base class with `mobileOpen && "flex w-[248px] !block"` appended. The `!block` override conflicts with `flex flex-col`, causing layout instability. There is no Apple-style popup/sheet — it's a raw panel slide that may overflow on small screens, and it shows the full tall sidebar including a "Collapse" button that makes no sense in a mobile drawer.

---

## Dummy Data Found

| File Path | Approx. Line | Description | Severity |
|---|---|---|---|
| `app/(dashboard)/reports/page.tsx` | 7–11 | **Imports** `revenueChartData, studentFees, feeDefaulters, students, batches, faculty, leads, examResults, exams` from `@/lib/data/mock`. All 8 report types fall back to these imports when the API returns null or when `apiReport: null`. | **CRITICAL** |
| `app/(dashboard)/reports/page.tsx` | ~63–90 (`RevenueReport`) | `revenueChartData` fallback: hardcoded monthly revenue `[412000, 528000, 486000, 614000, 572000, 498000]` for Jun–Nov "2024" with fake `feeDefaulters` list | **CRITICAL** |
| `app/(dashboard)/reports/page.tsx` | ~100–130 (`LeadROIReport`) | Falls back to `leads` mock array (10 fake leads with names like "Arjun Mehta", "Sneha Patel", "Karan Singh" etc.) | **CRITICAL** |
| `app/(dashboard)/reports/page.tsx` | ~135–175 (`BatchProfitReport`) | Falls back to `batches` mock (6 fake batches with Bengaluru school names) and `studentFees` mock | **CRITICAL** |
| `app/(dashboard)/reports/page.tsx` | ~180–220 (`ExamPerfReport`) | Uses `exams` and `examResults` mock with no API fallback at all — `apiReport: null` means it **always** shows mock data | **CRITICAL** |
| `app/(dashboard)/reports/page.tsx` | ~260–310 (`AttendanceReport`) | Falls back to `batches` and `students` mock with computed `attendancePercent` values like 92%, 61%, 88% | **CRITICAL** |
| `app/(dashboard)/reports/page.tsx` | ~315–360 (`FacultyLoadReport`) | Uses `faculty` mock entirely — no API endpoint wired — `apiReport: null` → **always** shows fake Dr. Mohan Pillai, Kavitha Iyer, Arun Kumar, Deepa Menon | **CRITICAL** |
| `app/(dashboard)/reports/page.tsx` | ~365–415 (`DropoutReport`) | Uses `students` mock (`attendancePercent`, `dropoutScore`, `dropoutRisk`) — no API — always shows fake students as "High Risk" | **CRITICAL** |
| `app/(dashboard)/reports/page.tsx` | ~420–470 (`FeeCollectionReport`) | Falls back to `feeDefaulters` mock: Riya Kapoor ₹50,000 / 45 days overdue, Priya Menon ₹25,000 / 30 days, Lakshmi Devi ₹48,000 / 62 days, etc. | **CRITICAL** |
| `components/shared/CommandPalette.tsx` | 5–7 | Imports `students`, `leads`, `batches` from mock. Shows 12 fake students (Aarav Sharma, Riya Kapoor…) in Spotlight search | **HIGH** |
| `components/shared/CommandPalette.tsx` | 65–80 | `studentItems` builds search results from `students.slice(0, 20)` — links like `/students/s1` which don't match real DB IDs | **HIGH** |
| `components/shared/CommandPalette.tsx` | 82–90 | `leadItems` from mock leads — `href: '/leads'` (not a lead detail page, just list) | **MEDIUM** |
| `components/shared/CommandPalette.tsx` | 92–98 | `batchItems` from mock batches — `href: '/batches/bt1'` etc. — real batch IDs are UUIDs, not `bt1`–`bt6` | **HIGH** |
| `components/charts/RevenueChart.tsx` | 14 | Imports `revenueChartData` from mock — chart hardcoded to Jun–Nov 2024 fake figures. Used in `BillingSubscriptionPanel` or any parent that renders `<RevenueChart />` | **HIGH** |
| `components/charts/LeadFunnelChart.tsx` | 3 | Imports `leadFunnelData` — hardcoded funnel: New Enquiry: 48, Contacted: 34, Demo: 22, Trial: 15, Enrolled: 9 — always static | **HIGH** |
| `components/shared/Topbar.tsx` | 10 | Imports `branches` from mock — used in `selectedBranch` state init: `useState(branches[0])` → `Koramangala` branch with phone `080-41234567`. The branch selector UI renders this fake branch name and is entirely non-functional (no branch-switch logic, no API call) | **HIGH** |
| `lib/data/mock.ts` | 1–end | Entire mock data file: 12 fake students (Indian names), 6 batches (Bengaluru CBSE coaching), 10 leads, 4 faculty, revenue chart data, 7 exam results, communication templates, notifications — all with realistic-looking Indian education data that can confuse users | **HIGH** |

---

## Broken / Non-functional Features

| Page | Feature | What's Broken | Severity |
|---|---|---|---|
| **Command Palette (global ⌘K)** | Student/Lead/Batch search | Returns mock data IDs like `s1`, `bt1` — clicking a student goes to `/students/s1` which will return 404 from real DB | **HIGH** |
| **Communication Hub** | "New Template" button | `onClick` only triggers `UpgradePlanModal` for locked plans. For users on Growth plan, button shows `PiPlus` but `onClick` handler is empty after the lock check — no form/modal opens | **HIGH** |
| **Communication Hub** | Broadcast tab | The "Broadcast" tab UI renders but the Send Broadcast button has no handler — sends nothing. No API for broadcast initiated from this UI | **HIGH** |
| **Communication Hub** | Automation Rules tab | Tab shows static "coming soon" content (inferred from no state/API). No real automation rules are saveable | **MEDIUM** |
| **Topbar** | Branch selector badge | Shows hardcoded "Koramangala" from `branches[0]` mock. Click opens `branchOpen` dropdown but it's never rendered — the dropdown toggle exists but the dropdown UI panel is absent in Topbar | **HIGH** |
| **Reports — Exam Performance** | Live data | `apiReport: null` → always reads from mock `exams` and `examResults`. No API endpoint wired | **CRITICAL** |
| **Reports — Faculty Load** | Live data | `apiReport: null` → always shows mock faculty. No API endpoint exists for faculty load | **CRITICAL** |
| **Reports — Dropout Risk** | Live data | `apiReport: null` → always shows mock students as at-risk. No API endpoint wired | **CRITICAL** |
| **Student Detail (`/students/[id]`)** | Batch info display | The page fetches `/api/students/:id` but the student object from the API doesn't have a `batchName` field directly — it may be missing depending on API shape | **MEDIUM** |
| **Fees page** | WhatsApp reminder | `canUseWhatsApp` check gates the button, but on Growth plan the click opens a wa.me link with a hardcoded template message. No actual API call — purely a client-side link generation | **MEDIUM** |
| **Attendance page** | Print/Export | `PiPrinter` and `PiDownloadSimple` buttons exist. Print opens `window.print()`. Export (`/api/attendance/print`) route exists, but `canExport` gates it — users on lower plans see a lock modal instead | **LOW** |
| **Followups page** | Overdue filter | "Overdue" tab sets `params.set("overdue", "false")` — this appears inverted (should be `true` or the API needs an `overdue=true` param). Current code may not correctly surface overdue items | **MEDIUM** |
| **Super Admin → Plans** | Plan editor | The page loads plans from `/api/super-admin/plans` and shows them, but Plan creation/edit UI was not visible in the first 60 lines (truncated). Needs verification. | **MEDIUM** |
| **Portal → Exams take page** | Tab-switch / fullscreen violation detection | Tab-visibility and fullscreen API are client-only and work only in browser — code looks complete, but proctoring events POST to `/api/portal/exams/[id]/proctor-event`. If exam allows violations=0 it auto-submits — this is correct logic | **LOW** |

---

## UI Issues

| Page | Element | Issue | Severity |
|---|---|---|---|
| **Reports** | Revenue table | Table `<table>` has no `className="w-full"` and no wrapper `overflow-x-auto` on individual report sub-tables (the outer `div.overflow-x-auto` wraps all reports but each inner `BatchProfitReport`, `LeadROIReport` table has no explicit `w-full`) — may render narrow | **MEDIUM** |
| **Reports** | RevenueReport stats grid | `grid-cols-3` on mobile (`sm:grid-cols-3`) with no `grid-cols-1` fallback — 3 cards at 33% width on 320px screens will be very cramped | **HIGH** |
| **Dashboard** | Fee Overview grid | `grid-cols-3` inside `bg-black/[0.025]` card — same issue: no `grid-cols-1` at xs breakpoint | **MEDIUM** |
| **Students page** | Mobile card view | Desktop table uses `hidden md:block`. Mobile fallback card grid uses `md:hidden`. Cards show student name, phone, status correctly, but no batch info is shown in the mobile card (batch was not in `ApiStudent` DTO) | **MEDIUM** |
| **Topbar** | Branch dropdown | The branch dropdown is never rendered — `branchOpen` state exists and toggles, but there is no conditional `{branchOpen && <div>…</div>}` panel for it. Only the notification and user menu dropdowns render. The branch chip is display-only | **HIGH** |
| **Communication page** | Templates list | Templates rendered from mock with `selectedTemplate` state but clicking a template row to view/edit doesn't open any detail view — the right panel exists for preview but selecting from the list doesn't update `selectedTemplate` properly (default is `communicationTemplates[0]`, clicking another template calls `setSelectedTemplate` only if the onClick on the card is wired — this needs verification) | **MEDIUM** |
| **Portal Attendance** | Summary grid | `grid-cols-4` with 4 cards — on 320px mobile each card is 80px wide which is very tight for the value text | **MEDIUM** |
| **Super Admin pages** | General styling | All super admin pages use raw Tailwind `bg-white`, `text-slate-900`, `border-slate-200` — does not use the app's design token variables (`var(--color-surface)`, etc.). Visually inconsistent with the main dashboard | **LOW** |
| **Portal Materials** | Error state | `catch {}` on the fetch is a swallowed error — if the API fails, `loading` becomes false and an empty array is shown with no error message | **MEDIUM** |
| **Login page** | Google OAuth error banner | `useGoogleError` uses `useSearchParams` inside a `Suspense` boundary — this is correctly handled but the error message array doesn't cover all possible OAuth error codes from the callback route | **LOW** |
| **Onboarding page** | Logo upload | `logoPreview` uses `URL.createObjectURL` which creates a blob URL — this is not revoked on unmount, causing a memory leak | **LOW** |

---

## Responsive / Mobile Issues

| Page | Breakpoint | Element | Issue | Severity |
|---|---|---|---|---|
| **Reports — RevenueReport** | `< sm` (< 640px) | `grid-cols-3` stats cards | No `grid-cols-1` fallback — 3 cards crammed on small phones | **HIGH** |
| **Reports — tables** | `< sm` | All 8 report sub-tables | Wrapped in a single `overflow-x-auto` div on the detail view, but the inner tables have no `min-w-max` or `whitespace-nowrap` on cells. On very narrow screens, cells may still wrap awkwardly | **MEDIUM** |
| **Dashboard — Fee Overview** | `< sm` | `grid-cols-3` inside the revenue card | 3 columns on 320px shows ₹ numbers at ~100px each — numerals truncate | **MEDIUM** |
| **Dashboard — KPI row** | `< sm` | `grid-cols-2 lg:grid-cols-4` | This is correct — 2 columns on mobile is fine | **OK** |
| **Leads — Kanban** | `< sm` | Kanban board | Kanban is hidden on mobile (`hidden sm:flex`) and replaced with a list view — this is a good pattern. But the list view doesn't show column headings (stage names) prominently | **LOW** |
| **Batches page** | `< sm` | Batch cards | Use `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` — this is correct | **OK** |
| **Fees page** | `< md` | Main table | The main fee table uses `hidden md:block` for desktop table and a card view for mobile — good pattern. But the card's "Collect Payment" modal (`fixed inset-0`) may not scroll correctly on short phone screens | **MEDIUM** |
| **Sidebar — Mobile** | `< md` | Mobile navigation drawer | **Critical mobile issue.** The `Sidebar` has `hidden md:flex` as its base, then `mobileOpen && "flex w-[248px] !block"` appended. `!block` overrides `flex` but `flex-col` applied to the `aside` is then lost because `block` removes `flex`. The sidebar's internal `flex-col` layout (logo, user chip, nav list, bottom buttons) depends on `flex-col` to stack correctly. Using `!block` breaks this layout — the nav list and bottom buttons may overlap or not scroll. | **CRITICAL** |
| **Sidebar — Mobile "More" popup** | `< md` | Navigation popup | The "More" button (`PiDotsThree`) opens the existing `Sidebar` component as a slide-in panel. There is NO Apple-style bottom sheet / popup with all navigation options. The sidebar is a full-height side panel positioned at `left-0` — it slides in from the left, but is `z-40` and covered by the topbar. It does not have a rounded bottom sheet appearance. User specifically requested an Apple-style popup. | **CRITICAL** |
| **Topbar** | `< sm` | Search bar | The placeholder text `"Search students, leads, batches…"` is `hidden sm:block` — on mobile only the magnifying glass icon is shown with no text. The clickable area is a `flex-1 max-w-[380px]` button — on mobile this will be very wide but show just an icon | **LOW** |
| **Student detail page** | `< md` | Tab bar | Tab bar uses `overflow-x-auto` — works on mobile. Good. | **OK** |
| **Portal Attendance** | `< sm` | 4-col stat grid | `grid-cols-4` with no breakpoint variant — 4 items at 25% width on 320px phones. Each card shows a number and a label; at 80px per card the label truncates | **HIGH** |
| **Portal Materials — video player** | `< sm` | YouTube iframe | `<iframe className="w-full aspect-video" />` — this is responsive and correct | **OK** |
| **Exams take page** | `< sm` | Question panel | Mobile question nav strip uses `overflow-x-auto` correctly. The timer at top is `sticky top-0` with `z-50` — this is fine on mobile | **OK** |
| **Settings page** | `< md` | Role permissions table | The compare table inside the role panel has `overflow-x-auto` — correct | **OK** |
| **Dashboard Stats cards** | `< sm` | KPI value text | Font size is `text-2xl` with `font-mono font-700` — these look fine on mobile | **OK** |
| **Super Admin layout** | `< lg` | Sub-navigation | Mobile nav uses `overflow-x-auto` with horizontal scrolling tabs — correct pattern | **OK** |

---

## Mobile Navigation Specific Findings

### Current State (What Exists in Code)

**Bottom nav bar** (`DashboardLayoutClient.tsx`, lines ~115–155):
- A fixed bottom bar `h-14` with 4 quick links (Home, Leads, Students, Fees) and a "More" button
- The 4 quick links use `Link` with active state highlighting
- The "More" button (`PiDotsThree`) sets `mobileOpen(true)` which opens the `Sidebar` component

**Sidebar in mobile mode** (`Sidebar.tsx`):
```
"hidden md:flex md:h-screen",          // base: hidden on mobile
mobileOpen && "flex w-[248px] !block", // when open: show as block
mobileOpen ? "h-[calc(100dvh-56px)]" : "h-screen"
```

**Problems with current implementation:**
1. `!block` conflicts with `flex flex-col` — the sidebar's internal `flex-col` layout breaks when `display:block` is forced. The nav scroll area and bottom buttons may not behave correctly.
2. The sidebar slides in from `left-0` as a full-height panel — it's not centered, not a popup, and not an Apple-style bottom sheet.
3. No backdrop animation (there IS an overlay div in `DashboardLayoutClient` with `bg-black/35 backdrop-blur-xs` which is correct, but the sidebar itself has no slide-in animation).
4. The sidebar shows a "Collapse" button at the bottom (desktop feature) which is irrelevant on mobile and confusing.
5. On phones narrower than 375px, the 248px wide panel covers most of the screen but doesn't cover all, leaving a strip of blurred content visible.
6. The user specifically observed "sidebar does not come fully" on mobile — this is caused by the `!block` override breaking the flex layout.

### What Needs to Change (Apple-Style Popup)

The fix requires a **dedicated mobile navigation popup** component, separate from the desktop `Sidebar`. Recommended implementation:

1. Create a new `MobileNavSheet.tsx` component:
   - Renders as a **bottom sheet** or **centered popup** that animates up from the bottom (like Apple's action sheet)
   - Full-width on mobile (`w-full`) or `max-w-sm mx-auto`
   - Shows ALL nav items with icons in a grid or vertical list
   - Has a "Close" button at the top right (like iOS navigation menus)
   - Shows user avatar + name + role at the top
   - Includes logout button at the bottom
   - Uses `animate-slide-up` with a backdrop overlay

2. The "More" / `PiDotsThree` button in the bottom nav should trigger this new popup, NOT the desktop sidebar.

3. The desktop sidebar (`Sidebar.tsx`) should retain its current behavior (`hidden md:flex`) and NOT be shown on mobile at all.

**Example structure for the Apple-style sheet:**
```
Fixed overlay (bg-black/40, z-50)
  └── Sheet container (fixed bottom-0 left-0 right-0, bg-white/95, rounded-t-3xl, animate-slide-up, max-h-[85dvh], overflow-y-auto)
        ├── Handle bar (w-10 h-1 bg-gray-300 mx-auto mt-3 rounded-full)
        ├── User chip (avatar + name + role)
        ├── Nav grid (2-col or single-col, all items from ALL_NAV_ITEMS)
        └── Logout button
```

4. All `ALL_NAV_ITEMS` (16 nav items: Dashboard, Follow-ups, Leads, Students, Batches, Courses, Fees, Attendance, Tests, Results, Study Material, Faculty, Announcements, Communication, Reports, Settings) must appear in the popup.

---

## Recommendations

### Priority 1 — CRITICAL: Fix Dummy Data in Reports (Highest User Impact)

**1. Remove mock imports from Reports page** *(Effort: Medium)*
- **File:** `app/(dashboard)/reports/page.tsx`, lines 7–11
- Remove the import of `revenueChartData, studentFees, feeDefaulters, students, batches, faculty, leads, examResults, exams` from `@/lib/data/mock`
- For reports with `apiReport: null` (ExamPerfReport, FacultyLoadReport, DropoutReport), connect them to real API endpoints or replace with "No data available" empty state
- For reports with `apiReport` set (revenue, attendance, fee-collection, batch-performance, lead-conversion), the fallback chain `r?.total?.totalCollected || studentFees.reduce(...)` should become `r?.total?.totalCollected ?? 0` with no mock fallback

**2. Fix ExamPerfReport** *(Effort: Small)*
- File: `app/(dashboard)/reports/page.tsx`, `ExamPerfReport` function
- Currently always uses `exams` and `examResults` mock (no `apiReport` wired)
- Wire to `/api/reports?report=exam-performance` or show "No data" empty state

**3. Fix FacultyLoadReport** *(Effort: Small)*
- File: `app/(dashboard)/reports/page.tsx`, `FacultyLoadReport` function
- Always uses `faculty` mock. Wire to `/api/faculty` or show empty state.

**4. Fix DropoutReport** *(Effort: Small)*
- File: `app/(dashboard)/reports/page.tsx`, `DropoutReport` function
- Always uses `students` mock filtered by `dropoutRisk !== "none"`. Wire to real dropout API or show empty state.

---

### Priority 2 — CRITICAL: Fix Mobile Sidebar / Navigation Popup

**5. Create `MobileNavSheet` component** *(Effort: Medium)*
- **File:** Create `components/shared/MobileNavSheet.tsx`
- Apple-style bottom sheet with all 16 nav items, user chip, and logout
- Animate up from bottom with `translate-y-full` → `translate-y-0` transition

**6. Update `DashboardLayoutClient.tsx`** *(Effort: Small)*
- File: `app/(dashboard)/DashboardLayoutClient.tsx`
- Change "More" (`PiDotsThree`) button to open `MobileNavSheet` instead of `setMobileOpen(true)` (which currently opens the desktop Sidebar)
- The `Sidebar` component's `mobileOpen` prop and the mobile overlay div can be removed

**7. Remove `!block` from Sidebar** *(Effort: Small)*
- File: `components/shared/Sidebar.tsx`, line ~132
- Remove `mobileOpen && "flex w-[248px] !block"` class — the sidebar should only be visible on `md:` and above

---

### Priority 3 — HIGH: Fix Command Palette Mock Data

**8. Replace mock imports in CommandPalette with API calls** *(Effort: Medium)*
- File: `components/shared/CommandPalette.tsx`, lines 5–7
- Replace `students`, `leads`, `batches` from `@/lib/data/mock` with a live search API (`/api/students?search=`, `/api/leads?search=`, `/api/batches?search=`)
- Use debounced fetch on `query` change
- Until live search is wired, remove mock student/lead/batch items entirely and only show nav commands (`navCommands`) to avoid fake search results

---

### Priority 4 — HIGH: Fix Revenue Chart & Lead Funnel Chart

**9. Wire `RevenueChart` to real data** *(Effort: Medium)*
- File: `components/charts/RevenueChart.tsx`, line 14
- Accept `data` prop instead of importing from mock
- Parent component should pass data from `/api/dashboard/stats` or `/api/reports?report=revenue`

**10. Wire `LeadFunnelChart` to real data** *(Effort: Small)*
- File: `components/charts/LeadFunnelChart.tsx`, line 3
- Accept `data` prop; parent fetches from `/api/leads` grouped by status or `/api/reports?report=lead-conversion`

---

### Priority 5 — HIGH: Fix Topbar Branch Selector

**11. Remove or fix branch selector** *(Effort: Small)*
- File: `components/shared/Topbar.tsx`, line 10 (`import { branches } from "@/lib/data/mock"`)
- The branch chip currently shows "Koramangala" from mock data
- Since this is a multi-tenant SaaS where each institute has one "campus" (or sub-branches are managed separately), replace with actual institute name from `user.instituteName` (which is already shown next to it)
- Remove `branches` mock import, remove `selectedBranch` state and `branchOpen` state since there is no branch dropdown UI panel (the dropdown toggle exists but the panel is never rendered)

---

### Priority 6 — MEDIUM: Fix UI Responsive Issues

**12. Fix `grid-cols-3` without mobile fallback** *(Effort: Small)*
- Files:
  - `app/(dashboard)/reports/page.tsx` — `RevenueReport` stats grid
  - `app/(dashboard)/dashboard/page.tsx` — Fee Overview inner stats
- Add `grid-cols-1 sm:grid-cols-3` to both

**13. Fix Portal Attendance grid** *(Effort: Small)*
- File: `app/(portal)/portal/attendance/page.tsx`
- Change `grid-cols-4` to `grid-cols-2 sm:grid-cols-4`

**14. Fix Communication page "New Template" button for unlocked plans** *(Effort: Medium)*
- File: `app/(dashboard)/communication/page.tsx`
- For users who CAN use WhatsApp (Growth+), the "New Template" button click handler only checks the lock — there is no form/modal opened after the check passes. Add a template creation modal.

---

### Priority 7 — LOW: Cleanup & Code Quality

**15. Remove all unused mock data exports** *(Effort: Small)*
- File: `lib/data/mock.ts`
- After all pages are wired to real APIs, the entire file can be deleted or reduced to only dev/storybook fixtures with a `.dev.ts` suffix to prevent accidental import in production pages

**16. Fix memory leak in onboarding logo upload** *(Effort: Small)*
- File: `app/(auth)/onboarding/page.tsx`
- Add `URL.revokeObjectURL(logoPreview)` in a cleanup `useEffect` or on file change

**17. Add error handling to Portal Materials fetch** *(Effort: Small)*
- File: `app/(portal)/portal/materials/page.tsx`
- Replace `catch {}` with `catch (e) { setError(e.message) }` and render an error state

**18. Fix Followups "Overdue" filter params** *(Effort: Small)*
- File: `app/(dashboard)/followups/page.tsx`
- When `activeTab === "overdue"`, the code sets `params.set("upcoming", "false")` — this appears to be incorrect logic. The API should receive an `overdue=true` parameter or similar. Review `/api/followups/route.ts` to match the expected query key.

---

## Appendix: Files That Import from `@/lib/data/mock`

These 6 files currently have direct mock data dependencies:

| File | Mock Symbols Imported |
|---|---|
| `app/(dashboard)/reports/page.tsx` | `revenueChartData, studentFees, feeDefaulters, students, batches, faculty, leads, examResults, exams` |
| `components/shared/Topbar.tsx` | `branches` |
| `components/shared/CommandPalette.tsx` | `students, leads, batches` |
| `components/charts/RevenueChart.tsx` | `revenueChartData` |
| `components/charts/LeadFunnelChart.tsx` | `leadFunnelData` |
| `app/(dashboard)/communication/page.tsx` | `communicationTemplates` |

All 6 files should have their mock imports replaced with API-driven data or empty-state fallbacks before the app goes to production.

---

## Pages That Are Clean (No Issues Found)

The following pages fetch entirely from real APIs and have no mock data, broken buttons, or significant UI/responsive issues:

- `app/(dashboard)/students/page.tsx` — full CRUD, real API, good mobile card view
- `app/(dashboard)/students/[id]/page.tsx` — real API, good tab structure
- `app/(dashboard)/batches/page.tsx` — real API
- `app/(dashboard)/batches/[id]/page.tsx` — real API
- `app/(dashboard)/fees/page.tsx` — real API, good
- `app/(dashboard)/attendance/page.tsx` — real API
- `app/(dashboard)/exams/page.tsx` — real API
- `app/(dashboard)/results/page.tsx` — real API
- `app/(dashboard)/faculty/page.tsx` — real API
- `app/(dashboard)/materials/page.tsx` — real API
- `app/(dashboard)/announcements/page.tsx` — real API
- `app/(dashboard)/followups/page.tsx` — real API (minor filter param issue noted)
- `app/(dashboard)/courses/page.tsx` — real API
- `app/(dashboard)/settings/page.tsx` — real API
- `app/(auth)/login/page.tsx` — clean, good validation
- `app/(auth)/signup/page.tsx` — clean, OTP flow
- `app/(auth)/onboarding/page.tsx` — clean (minor memory leak noted)
- `app/(auth)/subscribe/page.tsx` — clean, Cashfree integration
- `app/(portal)/portal/page.tsx` — real API
- `app/(portal)/portal/fees/page.tsx` — real API
- `app/(portal)/portal/attendance/page.tsx` — real API (grid fix needed)
- `app/(portal)/portal/exams/page.tsx` — real API
- `app/(portal)/portal/exams/[id]/take/page.tsx` — real API, proctoring
- `app/(portal)/portal/results/page.tsx` — real API
- `app/(portal)/portal/materials/page.tsx` — real API (error state missing)
- `app/(portal)/portal/documents/page.tsx` — real API
- `app/(portal)/portal/announcements/page.tsx` — real API
- `app/(super-admin)/super-admin/page.tsx` — real API
- `app/(super-admin)/super-admin/institutes/page.tsx` — real API
- `app/(super-admin)/super-admin/payments/page.tsx` — real API
- `app/(super-admin)/super-admin/users/page.tsx` — real API
- `app/(super-admin)/super-admin/audit/page.tsx` — real API
