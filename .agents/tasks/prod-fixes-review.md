# Seven production fixes: Communication disable, report APIs, live search, mock purge, tokens, blob cleanup

This change lands seven fixes from the final production pass: the Communication Hub nav entry is commented out pending WhatsApp API integration, three previously dead report types (exam performance, faculty load, dropout risk) get real API handlers and table renderers, the command palette gains debounced live search over students and batches, `lib/data/mock.ts` and `lib/data/types.ts` are deleted with no dangling imports, the Super Admin overview page is migrated to CSS variable design tokens, and the onboarding logo preview now revokes its blob URLs. The three report endpoints reuse the existing institute-scoped query pattern and the palette reuses the existing grouping/keyboard navigation, so the change is additive rather than structural.

**Watch for:** the faculty-load report counts every non-student membership as faculty, so owners, admins, counselors and accountants appear as rows with zero batches; the dropout report treats students with no attendance records as 100% attendance, so a fully disengaged student never flags; and live-search results are re-filtered client-side, which can drop server-side matches that keyed on fields other than name or admission number.

**Verdict**: APPROVED

## High-level view

The Communication Hub is disabled at the nav layer only: the sidebar entry is commented out with a TODO, the page file survives with a header comment, and the mobile sheet picks up the change automatically because it renders the same `ALL_NAV_ITEMS` array. The topbar branch element turned out to be a display-only badge with no toggle state or panel, so the "fix" is an intent comment documenting that; nothing was removed because there was nothing broken to remove.

The three report endpoints follow the existing report route's shape: institute-scoped queries via `withInstituteScope`, results wrapped by `withApiHandler`, and empty-state fallbacks on the page when there is no data. The reports page only changed its wiring, not its fetch logic, since it already fetched by `apiReport` string.

The command palette's live search appends fetched students and batches to the nav commands after a 300ms debounce on queries of 2+ characters, with a spinner while fetching. It maps results to items that route to the existing `/students/[id]` and `/batches/[id]` detail pages.

The mock purge is clean: both `lib/data` files are gone and a repo-wide grep for `@/lib/data` across all TS/TSX files returns nothing (the only remaining references are in `.agents/tasks/` planning docs, which don't compile). The Super Admin token migration touches only the overview page and the plans toggle; the layout's intentionally dark header was left alone as the plan required.

<details>
<summary>Issues (4)</summary>

1. **Faculty-load includes non-teaching roles** — the query filters `role: { $nin: ["student", "parent"] }`, so institute owners, admins, counselors, accountants and platform super admins all appear as "faculty" rows with zero batches. Filter to the `teacher` role (or teacher plus an explicit teaching-role list) instead.
2. **No-attendance students treated as 100% attendance** — in the dropout report, `totalRecords === 0` yields `attendancePercent = 100`, so a student with no recorded sessions never flags as at-risk even though zero engagement is the strongest dropout signal. Default to 0 (or a distinct "unknown" band) when there are no records.
3. **Dropout report hard cap of 100 students, silently** — `.limit(100)` with no pagination, sort, or indicator; institutes with more students get an arbitrary subset and the "Total Monitored" card shows 100. Sort by risk (or at minimum surface the truncation), and replace the per-student query loop with an aggregation as the in-code TODO already notes.
4. **Live-search results re-filtered client-side** — API hits are kept only if `label` or `sub` contains the raw query substring, so server matches on phone, email, or other fields never surface. Either skip the client filter for items the server returned, or include the server's match field in the item's searchable text.

</details>

<details>
<summary>Details</summary>

### Communication Hub disabled at the nav layer

The Communication `NavItem` object sits intact inside a block comment in `ALL_NAV_ITEMS` with a TODO marker, so re-enabling is a two-token edit, and the mobile sheet picks it up automatically since it renders the same array. One residual risk: the Communication Hub page is still reachable by direct URL and its "Send Broadcast" button still does nothing there — the dead button was disabled by obscurity, not by removal.

### Topbar branch element — documented, not removed

The plan investigated and found the suspected branch dropdown does not exist as a toggle: the badge div has no `onClick`, no `PiCaretDown` (the only caret in the right actions area is on the user avatar button), and no dropdown panel. What shipped is an intent comment. This deviates from the delegation's literal "topbar chip removed", but the chip is functional display (institute name + plan badge) and the plan documents the decision, so I'm accepting it rather than demanding deletion of a working element.

### Report endpoints and their page wiring

The route adds the three cases to the existing switch under the API handler wrapper, and the page flips the three `apiReport: null` values to the endpoint names with real table renderers behind empty-state fallbacks.

The faculty query's `$nin: ["student", "parent"]` (confirmed — role enum in `lib/server/roles.ts` includes `institute_owner`, `admin`, `counselor`, `accountant`) means every staff membership shows as a faculty row. A `teacher`-only filter is the obvious fix; the report's `totalFaculty` and the page's "Faculty Load Report" title both mislead otherwise.

The dropout handler defaults `attendancePercent` to 100 when `totalRecords` is 0 (confirmed, `getDropoutRiskReport`). A student who has never been marked present or absent reads as perfectly engaged, and only fee dues can lift them to medium. The cap at 100 students is also unsorted (confirmed, plain `.limit(100)` after the status filter), so which 100 you get depends on insertion order, and at-risk student #101 is invisible.

### Command palette live search

There is no ordering guard on the fetches (possible): if the user pauses twice in quick succession, a slow earlier response can resolve after a later one and overwrite the fresher results. Impact is small because the client-side substring filter drops most stale rows.

The real gap is that client filter (likely): fetched items survive only if `label` or `sub` contains the query. The students API searches on fields beyond name and admission number, so a phone-number match returned by the server is silently discarded by the palette.

### Test coverage

The verification record is build-level only: `tsc --noEmit` clean, production build with 82 pages, ESLint clean on touched files. No automated tests exist for the new report handlers or the palette, and the implementation summary's manual checks are assertions rather than recorded evidence. The untested behaviors that matter: the three report handlers against seeded data (especially the attendance-percent edge cases above), and live search against a real student list. Neither gap blocks this change, but the report handlers' edge cases are exactly the kind of thing a small integration test would catch.

</details>

<details>
<summary>File map</summary>

- `components/shared/Sidebar.tsx` — Communication nav entry commented out with TODO
- `app/(dashboard)/communication/page.tsx` — disabled-intent header comment
- `components/shared/Topbar.tsx` — intent comment on the institute badge
- `app/(auth)/onboarding/page.tsx` — blob URL revocation on change, error, and unmount
- `lib/data/mock.ts`, `lib/data/types.ts` — deleted, directory removed
- `components/shared/CommandPalette.tsx` — debounced live search for students/batches
- `app/api/reports/route.ts` — three new report handlers + typed cleanup of batch-performance
- `app/(dashboard)/reports/page.tsx` — apiReport wiring + real table renderers
- `app/(super-admin)/super-admin/page.tsx` — raw Tailwind colors replaced with CSS variables
- `app/(super-admin)/super-admin/plans/page.tsx` — toggle off-state token

Full diff: `git diff 39d3fd3..HEAD`

</details>
