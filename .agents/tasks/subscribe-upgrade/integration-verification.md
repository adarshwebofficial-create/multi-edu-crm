# Iteration 1 — Cross-FEAT Integration Verification

Date: 2025 (iteration 1, no review.json yet)

## Build

`npm run build` — PASSED, zero TypeScript/ESLint errors. All new routes present in the build output:
`/api/subscription/status`, `/api/super-admin/users/[id]` (GET), `/super-admin/users/[id]`.

## Seam traces (all verified against actual code)

1. **Subscribe page polling ↔ status endpoint**
   - `GET /api/subscription/status` returns `{ status, subscriptionStatus, subscriptionExpiresAt, paymentId, planId, billingCycle, rejectionReason }` wrapped by `withApiHandler` as `{ success: true, data: {...} }`.
   - Client polls `fetch("/api/subscription/status")`, reads `json.data`, checks `data.status === "approved" && data.subscriptionStatus === "active"` (matches the approve branch, which sets `InstituteModel.subscriptionStatus: "active"`), and `data.rejectionReason` on reject. Envelope and field names match. ✅
   - Polling interval (8s), cleanup on unmount and post-redirect, resume on reload when a pending payment exists (recentPayments is sorted `createdAt: -1`). ✅

2. **Email call sites ↔ signatures**
   - `sendPaymentRejectionEmail({ to, instituteName, planName, billingCycle, amountPaid, utrNumber, rejectionReason })` — payments route reject branch matches the exported signature exactly. ✅
   - `sendPaymentReceiptEmail` — both call sites (`app/api/super-admin/payments/[id]/route.ts` approve branch, `lib/server/cashfree.ts` activation) pass `{ to, instituteName, planName, billingCycle, amountPaid, transactionId, paidAt, validTill, features }`, matching the signature (unchanged by the redesign). ✅
   - `getPlanConfig(payment.planId, "active")` resolves paid plans correctly (planId is validated against paid plan ids on UTR submit). ✅
   - `wrapEmailLayout` logo is conditional on `NEXT_PUBLIC_APP_URL` (additive, R1 safe). ✅

3. **User detail page ↔ GET API shape**
   - GET returns `{ user: { id, name, email, phone, photoUrl, status, designation, qualification, experience, createdAt, lastLoginAt }, memberships: [{ id, instituteName, instituteSlug, role, status, joinedAt, institute: { subscriptionPlan, subscriptionStatus, subscriptionExpiresAt, subscriptionBillingCycle } | null, studentCount?, recentPayments?[], studentProfile? }] }`.
   - `app/(super-admin)/super-admin/users/[id]/page.tsx` consumes exactly these fields (`json.data.user`, `json.data.memberships`). ✅
   - Detail page action buttons reuse the existing PATCH (`suspend`/`activate`/`force-reset-password`) and DELETE endpoints. ✅

4. **Other integration points**
   - `verify-discount` response `{ valid, code, discountType, discountValue, discountAmount, finalAmount }` matches the client's `json.data` mapping. ✅
   - Users list rows: `cursor-pointer` + `router.push` on `<tr>`, `stopPropagation()` on all four action buttons. ✅
   - `subscription_approved` / `subscription_rejected` exist in the Notification type enum; `createNotification` fires fire-and-forget with `.catch()` in both approve/reject branches. ✅
   - `Button` component supports the `icon` / `iconPosition` props used by the new subscribe page. ✅

## Result

No integration defects found — no code changes were needed in this iteration. Nothing committed (all changes remain uncommitted per task rules).
