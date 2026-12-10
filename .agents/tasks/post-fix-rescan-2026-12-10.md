# Expecto Edu CRM — Post-Fix Full Re-Scan
**Date:** 2026-12-10
**Mode:** Read-only static scan (source review, `tsc --noEmit`, targeted `eslint`). No code was modified.
**Baseline:** `.agents/tasks/full-website-audit-2026-12-09.md` plus the fix rounds recorded in `production-fixes-2026-12-09.md` / `prod-fixes-review.md`.

---

## Executive Summary

The previous fix rounds landed successfully: all `@/lib/data/mock` imports are gone (grep over TS/TSX returns zero matches outside `.agents/tasks` planning docs), `lib/data/` no longer exists, the three new report endpoints (exam-performance, faculty-load, dropout-risk) are wired to the reports page with empty-state fallbacks, the mobile Apple-style `MobileNavSheet` is properly mounted in `DashboardLayoutClient`, the followups overdue filter is now server-side (`overdue=true` with a raised effective limit), `RevenueChart`/`LeadFunnelChart` are fed by real data from `/api/dashboard/stats`, and the onboarding blob-URL leak is fixed. `tsc --noEmit` passes with zero errors. Institute scoping via `withInstituteScope` is consistently applied across tenant-owned routes; auth coverage is complete (every non-public route calls `requireAuth*` or `requireRole(["super_admin"])`).

However, the re-scan found **one critical security issue** (real database credentials committed inside `git`-tracked `.env.example`) and **three high-severity regressions in the new report wiring** where the client reads field names the API never sends, so those report tables render zeros for real data.

| Severity | Count |
|---|---|
| CRITICAL | 1 |
| HIGH | 4 |
| MEDIUM | 9 |
| LOW | 5 |

---

## 1. Verified Known Issues (all four still present)

- **(a) Faculty-load counts owners/admins as faculty — CONFIRMED (MEDIUM).**
  `app/api/reports/route.ts`, `getFacultyLoadReport` (~line 320): membership query filters `role: { $nin: ["student", "parent"] }, status: "active"`. This includes `institute_owner`, `admin`, `accountant`, and `counselor`, so owners and admins appear as faculty rows with zero batches. Additional defect in the same handler: it populates `userId` with `"name subjects"`, but the User schema has **no `subjects` field** (grep for `subjects` across `lib/server/models/*.ts` returns nothing), so the Subject(s) column is always "—". Fix: filter to teaching roles (`teacher`, and optionally `counselor`), and store subjects on the User model or derive them from assigned batches.

- **(b) Dropout-risk assumes 100% attendance with no records — CONFIRMED (MEDIUM).**
  `app/api/reports/route.ts`, `getDropoutRiskReport` (~line 476): `totalRecords > 0 ? ... : 100`. A student with zero attendance records is scored as perfect attendance and can only be flagged via fee due. A disengaged student who never gets marked present is never flagged high-risk.

- **(c) 100-student dropout scan cap — CONFIRMED (MEDIUM).**
  Same function (~line 455): `StudentModel.find(...).limit(100)`. Institutes with more than 100 active students silently lose at-risk students from the report. Also N+1: 2–3 queries per student (attendance scan, fee lookup, batch lookup), roughly 300 queries at the cap.

- **(d) Command palette client re-filter drops server matches — CONFIRMED (MEDIUM).**
  `components/shared/CommandPalette.tsx` (~line 130): after the server returns matches, `allItems.filter(item.label.includes(query) || item.sub?.includes(query))` re-filters them. The student search (`lib/server/student-service.ts` listStudents) also matches `phone` and `email` — results found by phone never match label/sub, so they are fetched then hidden. Fix: trust server results (skip the client filter for `student`/`batch` types), or include phone in `sub`.

---

## 2. Regressions in Recent Changes

- **R1 — Revenue report monthly table always shows ₹0K (HIGH).**
  `app/api/reports/route.ts` `getRevenueReport` returns `monthly: [{ month, revenue }]`, but the client (`app/(dashboard)/reports/page.tsx`, `RevenueReport` ~line 80) reads `m.collected` and `m.pending`. Neither field exists in the response, so every month renders Collected ₹0K / Pending ₹0K / Rate 0% even with real payments. Fix: map `revenue` → collected in the API (`{ month, collected: d.revenue, pending: 0 }`) or in the client.

- **R2 — Lead ROI report "Enrolled" always 0 (HIGH).**
  API `getLeadConversionReport` returns `bySource` counts only (no per-source enrolled split). The client (`LeadROIReport`) builds `sourceMap[s.source] = { total: s.count, enrolled: 0 }` — enrolled is never populated, so conversion is 0% and every source shows "Low". Either add an `$facet`/`$group` counting `status: "enrolled"` per source in the API, or derive enrolled from `byStatus` and display it as a total rather than per-source.

- **R3 — Export CSV button broken/misleading on 5 of 8 reports (HIGH).**
  `app/(dashboard)/reports/page.tsx` `handleExport` maps `attendance → "attendance"` but `app/api/export/route.ts` supports only `students | leads | fees` — the Attendance report's export returns 400 "Invalid export type". `exam_perf`, `faculty_load`, and `dropout` map to `"students"`, exporting an unrelated student list. Add the missing export cases (attendance; exam results) or gate the export button per report.

- **R4 — Debounced search race condition (MEDIUM).**
  `CommandPalette.tsx` debounce (~lines 60–120): two rapid queries fire fetches without sequencing or `AbortController`; a slower earlier response can overwrite a newer one, showing stale results. Also the `keydown` `useEffect` (~line 135) has **no dependency array**, re-subscribing on every render. Fix: abort the in-flight fetch in the cleanup, add `[open, filteredItems, selectedIndex]` deps.

- **R5 — Reports page lint gate (MEDIUM).**
  `eslint app/(dashboard)/reports/page.tsx` fails with 17 `@typescript-eslint/no-explicit-any` errors and one `react-hooks/set-state-in-effect` error (line 492, `fetchReportData` called synchronously in the effect body — wrap in a microtask or trigger via the click handler). `MobileNavSheet.tsx` has one `@next/next/no-img-element` warning (user avatar `<img>`).

- **Non-findings (verified clean):** `MobileNavSheet` is correctly gated to `isMobile` in `DashboardLayoutClient.tsx` (desktop sidebar no longer receives `!block`); the followups overdue tab sends `overdue=true` and reads `pagination.total` for the badge; `dashboard-service.ts` returns real `revenueChart` (6-month map, zero-filled) and `leadFunnel` (status-ordered) that the charts consume; portal materials page now has an error state; portal attendance grid is `grid-cols-2 sm:grid-cols-4`; report stat grids are `grid-cols-1 sm:grid-cols-3`.

---

## 3. Security Findings

- **S1 — CRITICAL: Real MongoDB Atlas credentials committed in `.env.example`.**
  The file is tracked by git (`git ls-files` shows `.env.example`) and contains `MONGODB_URI=mongodb+srv://expectoeats_db_user:9sLbOf2BfgCyfSD0@cluster0.hmrj9vc.mongodb.net/...` — a live username/password for the production database, plus a weak placeholder `AUTH_SECRET=sectet_fefkwjfkw`. Anyone with repo access (or a leaked copy) can connect directly to the database. Action: rotate the Atlas password immediately, replace with a placeholder, and purge the string from git history (git filter-repo/BFG). Note: local `.env` is not tracked — only `.env.example` leaks.
  Additionally, `.env.example` is missing entries for `CASHFREE_APP_ID/CASHFREE_ENV/CASHFREE_SECRET_KEY`, `CLOUDINARY_*` (3 vars), `GOOGLE_CLIENT_ID/SECRET`, and `SUPER_ADMIN_SECRET`, all of which are read in code.

- **S2 — Cross-tenant scoping is otherwise sound.** All tenant-owned routes use `withInstituteScope` / `resolveInstituteId`; `lib/server/tenant.ts` overrides any client-supplied `instituteId` with the trusted membership value. Unscoped queries exist only in legitimate places: auth routes (pre-session), `public/*` (active-status, non-sensitive projections), `widget/enquiry` (honeypot + slug lookup), `super-admin/*` (guarded by `requireRole(["super_admin"])`), and `webhooks/cashfree` (HMAC-verified). `exams/*` and `batches/*` by-id routes correctly scope `_id` + `instituteId`.

- **S3 — Defense-in-depth gap (LOW):** `getDropoutRiskReport` resolves the batch via `BatchModel.findById(batchRef)` without institute scoping (route.ts ~line 468). The reference comes from an institute-scoped fee record, so exploitation requires corrupted data, but it should use `withInstituteScope`.

- **S4 — Middleware coverage (OK):** `middleware.ts` protects all non-public paths, enforces rate limits per endpoint class, and validates origin (CSRF). Public API prefixes match the routes that intentionally skip session auth.

---

## 4. Page Sweep Findings

Targeted re-check of the pages touched by the fix rounds, plus pattern greps across all 45 `page.tsx` files (dead links, swallowed catches, missing states):

- **P1 — Communication page still reachable and still half-broken (MEDIUM).** The nav item is commented out in `Sidebar.tsx` (per your instruction), but `/communication` is directly reachable by URL. "New Template" for a Growth+ user still has no handler after the plan check (button does nothing), and the "Automation Rules" tab renders four **hardcoded fake rules** with display-only toggles (`active: true` on "Fee overdue by 3 days" etc.) — this is dummy-data-equivalent UI implying automations that don't exist. Either delete the page, or strip the Automation tab until a real implementation exists.
- **P2 — Fees "WhatsApp reminder" is still a client-side wa.me link** with a hardcoded template (no API), unchanged from baseline (LOW, previously accepted).
- **P3 — Swallowed `catch {}` blocks remain only in the YouTube video-ID parsers** (`materials` pages) — those are safe (URL parsing), and portal materials now renders a proper error state. No other silent catches found.
- **P4 — Reports page grid/overflow responsive issues from the baseline are fixed**; `MobileNavSheet` uses a bottom sheet with drag-to-dismiss, `max-h-[85dvh]`, `overscroll-contain`, safe-area bottom nav — no clipping issue found in code.
- **P5 — MobileNavSheet render-time mutation (LOW):** `prevSection` is mutated during `.map()` in the render body (works because it's a single pass, but it's a React anti-pattern; move to a precomputed array).
- **P6 — Reports "Export CSV" button on mobile hides its label** (`hidden sm:inline` on the only text) leaving an icon-only button (LOW).

---

## 5. Code Health

- `tsc --noEmit`: **0 errors**.
- `console.log`/TODO/FIXME sweep: one intentional TODO in `Sidebar.tsx` (Communication nav disabled pending WhatsApp API). No `console.log` in app code.
- Dead exports: none — `RevenueChart` and `LeadFunnelChart` are now imported by the dashboard page.
- ESLint: 17 `no-explicit-any` errors + 1 `set-state-in-effect` error in `reports/page.tsx` (R5); 1 `<img>` warning in `MobileNavSheet.tsx`.
- No hydration-risk patterns found in the touched client pages (dates are computed inside effects/handlers or rendered identically).
- Untracked repo clutter: many root-level test/plan markdown files and shell scripts (`test-*.sh`, `*-results.md`, `cookies_owner.txt`, `user-flow-output.log`) — `cookies_owner.txt` may contain session cookies and should not be committed (LOW–MEDIUM; recommend moving to `.agents/tasks` or adding to `.gitignore`).

---

## 6. Prioritized Recommendations

1. **Rotate the Atlas DB password and scrub `.env.example` (S1) — do this first, today.**
2. Fix the three report data mismatches: revenue `collected` mapping (R1), lead-ROI enrolled counts (R2), export type support (R3) — HIGH, small diffs.
3. Fix the four known minors: faculty-load role filter + subjects source, dropout attendance default, dropout limit/pagination, palette client re-filter + fetch race (§1, R4).
4. Decide the Communication page's fate: remove the Automation Rules placeholder content and the dead "New Template" handler, or drop the page (P1).
5. Clean lint errors in `reports/page.tsx`; add missing env entries to `.env.example`; gitignore/remove `cookies_owner.txt` and stray logs.
6. Later: batch-lookup optimization for the dropout report (single `$lookup` aggregation), scope the batch `findById` (S3).
