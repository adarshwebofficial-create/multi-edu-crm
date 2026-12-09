# Working Checklist — Final Production Fixes

Order per plan's safe ordering: 1 → 7 → 5 → 2 → 4 → 3 → 6 (plan checkbox numbering from `final-prod-fixes-plan.md`).

Run `npm run lint` and `npm run build` after each fix; commit individually.

## 1. Comment out Communication nav entry
- [ ] `components/shared/Sidebar.tsx`: block-comment the Communication item (index 13, `href: "/communication"`) in `ALL_NAV_ITEMS`, keep object intact with TODO (WhatsApp API not wired)
- [ ] `app/(dashboard)/communication/page.tsx`: add disabled header comment (do NOT delete the page)
- [ ] No change needed in `MobileNavSheet.tsx` (imports `ALL_NAV_ITEMS` directly)
- [ ] Verify: lint + build pass; "Communication" absent from sidebar

## 7. Super Admin design tokens
- [ ] `app/(super-admin)/super-admin/page.tsx`: replace raw slate/white Tailwind classes with CSS vars (surface, hairline, ink, ink-muted, ink-secondary, canvas) per mapping in plan
- [ ] `app/(super-admin)/super-admin/plans/page.tsx`: toggle `bg-slate-200` → `bg-[var(--color-hairline-strong)]` (~line 52)
- [ ] Leave `SuperAdminLayoutClient.tsx` dark header and audit/security/payments/institutes pages untouched
- [ ] Verify: build passes; `/super-admin` matches app tokens

## 5. Command Palette live search
- [ ] `components/shared/CommandPalette.tsx`: remove mock imports; add `liveResults` + `liveLoading` state, 300ms debounce via `useRef` timer
- [ ] Fetch `/api/students?search=...&limit=5` and `/api/batches?search=...&limit=3` in parallel (read `json.data?.data` — gotcha #5)
- [ ] Append live students + batches to `allItems`; spinner row while loading; clear results on close and on <2 chars; cleanup timer
- [ ] Keyboard nav / `selectedIndex` / `handleSelect` unchanged
- [ ] Verify: build passes; typing 2+ chars shows Students/Batches sections

## 2. Onboarding logo blob URL leak
- [ ] `app/(auth)/onboarding/page.tsx`: revoke old `logoPreview` in `handleLogoChange` before setting new; revoke in both error branches before `setLogoPreview("")`; add `useEffect` cleanup on unmount
- [ ] Verify: lint + build pass

## 4. Topbar branch-selector check (defensive)
- [ ] `components/shared/Topbar.tsx`: confirm institute/plan chip has no `onClick` / `PiCaretDown` / branch dropdown state; add display-only intent comment; remove anything found
- [ ] Verify: build passes; notifications and user menu unaffected

## 3. Delete mock data
- [ ] Re-verify zero imports of `@/lib/data/mock` and `@/lib/data/types` (grep)
- [ ] DELETE `lib/data/mock.ts`, then `lib/data/types.ts`; remove `lib/data/` if empty
- [ ] Verify: build passes with no missing-module errors

## 6. Three report API endpoints + page wiring
- [ ] `app/api/reports/route.ts`: add cases `exam-performance`, `faculty-load`, `dropout-risk` + three handlers per plan (embedded `ExamModel.results[]`; Membership→User→Batch join, `BatchModel.facultyId` is a User `_id`; Student+Attendance(30d)+StudentFee risk logic, high <60% or >₹10,000 due; cap 100; TODO note for aggregation)
- [ ] `app/(dashboard)/reports/page.tsx`: set `apiReport: "exam-performance" | "faculty-load" | "dropout-risk"` for the three REPORTS entries
- [ ] Replace the three stub components with real tables (ExamPerf, FacultyLoad, Dropout + risk badges + summary counts); keep empty states
- [ ] Verify: build passes; reports fetch live data or show empty state

## Final
- [ ] Full `npm run lint` + `npm run build` clean
- [ ] No `@/lib/data/mock` references remain repo-wide
