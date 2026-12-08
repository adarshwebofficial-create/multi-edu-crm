# Implementation Summary — Multi-Bug Fix (7 bugs)

Build verified: `npm run build` exits 0, no TypeScript errors.  
Commits: `b44cb4f`, `625f5b9`, `064888e`, `edae9ff`

---

## Bug 1 — Attendance default was "present" instead of null

**File:** `lib/server/attendance-service.ts`

Changed the fallback status for students with no saved record from `"present"` to `null`. Added `studentPhotoUrl` to each enrolled-student record so the profile photo renders correctly on the attendance page. Updated the stats aggregation to skip null-status records so the present/absent/late counts only reflect rows that have been explicitly marked.

---

## Bug 2 — Attendance page UI: type mismatch and save with null records

**File:** `app/(dashboard)/attendance/page.tsx`

Extended the `AttStatus` type to include `null`. Updated the stats calculation to count only marked (non-null) rows in the denominator. Filtered out null-status rows before POSTing to the save endpoint, so unmarked students are never submitted.

---

## Bug 3 — Faculty & Staff page showed students

**File:** `lib/server/faculty-service.ts`

Added `role: { $nin: ["student"] }` to the `MembershipModel.find()` query inside `listFaculty()`. Students are now excluded at the database query level.

---

## Bug 4 — Navbar showed hardcoded "Main" badge; institute logo gated behind a plan feature

**File:** `components/shared/Topbar.tsx`

Removed the `hasPlanFeature("customLogoOnReceipts")` gate so the institute logo always renders when present. Replaced the static `"Main"` badge with a plan-aware badge: Trial (amber), Starter (blue), Growth (emerald), Pro (purple), derived from `user.subscriptionPlan` and `user.subscriptionStatus`.

---

## Bug 5 — Fees receipt: missing institute branding, Print button appeared in receipt modal and downloaded PDF

**File:** `app/(dashboard)/fees/page.tsx`

Added institute logo and name to the receipt modal header with a colored top-border accent. Removed the Print button from the modal footer (Download and Close remain). Added the institute logo to the downloaded HTML receipt template and applied a top-border accent to the printed page style.

---

## Bug 6 — Student portal fees page: no receipt download after owner marks fees paid

**Files:** `lib/server/portal-service.ts`, `app/(portal)/portal/fees/page.tsx`

Extended `getPortalFees()` to fetch and return `institute.name` and `institute.logoUrl`. Added a "Payment History" section to the student portal fees page that lists every payment record and provides a "Download Receipt" button. The receipt is generated client-side as HTML (same style as the owner-side receipt) so no new API route was needed.

---

## Bug 7 — Transfer button crashed; follow-up creation silently failed

**Files:** `app/(dashboard)/students/[id]/page.tsx`, `lib/server/validation.ts`, `app/(dashboard)/followups/page.tsx`

**Transfer crash:** The `/api/batches` endpoint returns paginated data as `{ data: { data: [...] } }`. The `openTransferModal` handler was reading `data.data` directly (an object, not an array), causing a crash. Fixed to `data.data?.data || data.data || []`.

**Follow-up creation failure:** The `followupCreateSchema` Zod schema had a `.refine()` that required either `leadId` or `studentId`, which blocked creation of general follow-ups not tied to any lead or student. Removed the refine. Added inline error display in the follow-up modal so failures surface to the user instead of silently failing.
