# Implementation Summary — Subscribe Flow Upgrade (task-subscribe-upgrade)

Verification: `npm run build` passes with zero TypeScript/ESLint errors. New routes appear in the build output: `/api/subscription/status`, `/super-admin/users/[id]`. Nothing is staged or committed — all changes remain in the working tree, per task rules.

## PART 1 — Subscribe page: Free Trial card + two-step flow + payment redesign

- Added the Free Trial card as the first card of the plan grid (dashed border, FREE badge, ₹0/7 days), driven by a local limits list and `FREE_TRIAL_PLAN` from `lib/plans.ts` (not edited, per R7). Grid is now `lg:grid-cols-4 sm:grid-cols-2`.
- Trial-used detection: `recentPayments.length > 0 || subscriptionStatus !== "trial"`, plus a flip to the disabled "Trial Used" state when the POST returns the "already used its free trial" error. Trial POST sends only `{action:"start_trial"}`; the subscription API route is untouched.
- Two-step flow via URL query params on the same route (`/subscribe?plan=X&cycle=Y`), behind a `Suspense` wrapper for `useSearchParams` (Next 15 prerender requirement). Step 1 renders only title, billing toggle, 4 cards, and a Continue CTA (disabled until a paid plan is selected). Step 2 renders a compact plan summary with a "← Change Plan" link plus the payment section only.
- `selectedPlan`/`billingCycle` are initialized from the URL in the `useState` initializers, so the UPI URI / QR never flash the default plan's amount (R2). The `?cf_order_id=` Cashfree mount verification runs in both steps.
- Payment section redesigned into cards: plan summary, Cashfree "Instant Activation" card (existing `handlePayWithCashfree` logic untouched), Manual UPI card with 1-click mobile intent + QR grid, inline discount code input with green "You save ₹X", numbered UTR sub-card (Pay → Copy UTR → Submit), and a "Start free 7-day trial →" link when the trial is unused.

## PART 2 — Real-time UTR approval + rejection email + notifications

- New `GET /api/subscription/status` endpoint (role-gated to `institute_owner`) returning the latest payment's status, planId, cycle, and fresh institute subscription fields including `rejectionReason`.
- 8-second polling in the subscribe page once a UTR is submitted: pending shows a pulsing "Verifying payment" indicator; approved refreshes the session and redirects to `/dashboard` after 2s; rejected shows a red banner with the reason and a link to resubmit. Interval cleared on outcome, unmount, and post-redirect; polling also resumes on page reload when a pending payment exists.
- `sendPaymentRejectionEmail` added to `lib/server/email.ts` (amber/red theme, UTR, plan, amount, reason, "Submit New Payment" CTA to `/subscribe`), called fire-and-forget in the payments API reject branch, gated by `isEmailConfigured()`.
- Both approve and reject branches resolve the active institute_owner membership and fire `createNotification` fire-and-forget: `subscription_approved` (success, link `/dashboard`) and `subscription_rejected` (warning, link `/subscribe`). Both types already existed in the model enum, so no model changes were needed.

## PART 3 — Receipt email redesign

- `wrapEmailLayout` now renders the CRM logo (`NEXT_PUBLIC_APP_URL + /logo.png`, 36px) above the wordmark in the dark header, with a conditional text-only fallback when the env is unset — additive, so OTP/trial/rejection emails keep rendering (R1).
- `sendPaymentReceiptEmail` fully redesigned, exported signature unchanged (both call sites — super-admin approve and the Cashfree activation in `lib/server/cashfree.ts` — untouched): "Payment Receipt" pill, 56px green checkmark circle with "Payment Successful", blue institute name, 34px blue amount, monospace transaction-id pill, validity from → till, billing cycle row, 2-column feature grid (first 4 features), and a "Go to Dashboard →" CTA.

## PART 4 — Super-admin user detail page

- New `GET` handler on `app/api/super-admin/users/[id]/route.ts` (existing file, alongside the existing PATCH/DELETE): validates 24-hex id, excludes `passwordHash`, 404s on missing user, and aggregates user, populated memberships (with institute subscription fields), per-owner student counts + last 3 payments, and per-membership student profiles.
- New `app/(super-admin)/super-admin/users/[id]/page.tsx` client page: back button, profile header (avatar, name, email, status badge, last login, member since), membership cards, owner "Institute Details" section (subscription card with red expiry styling when past or within 7 days, student count, recent payments table), student card for student memberships, and Suspend/Activate/Force-reset/Delete actions reusing the existing PATCH/DELETE endpoints, navigating back to the list after delete.
- Users-list rows made clickable (`cursor-pointer` + `router.push` to the detail route); all four action buttons call `e.stopPropagation()` so actions don't trigger navigation.

## Files

Created:
- `app/api/subscription/status/route.ts`
- `app/(super-admin)/super-admin/users/[id]/page.tsx`
- `app/api/super-admin/users/[id]/` (GET added to an existing route file — directory is newly tracked)

Modified:
- `app/(auth)/subscribe/page.tsx`
- `app/api/super-admin/payments/[id]/route.ts`
- `app/api/super-admin/users/[id]/route.ts`
- `app/(super-admin)/super-admin/users/page.tsx`
- `lib/server/email.ts`

Untouched by design: `lib/plans.ts` (read-only per R7), `app/api/subscription/route.ts`, all Cashfree routes/webhook, and the receipt email's call sites.

## Deviations from spec / review-driven changes

- First review (NEEDS_CHANGES) findings were fixed: (1) Free Trial card now shows the spec-mandated "Tests + Announcements" and "150 MB Study Material Storage" lines via a local limits list instead of the raw `FREE_TRIAL_PLAN.highlights`; (2) trial activation errors now render visibly on Step 1; (3) the polling effect's reload-resume race was fixed (the early-return guard no longer permanently skips polling when auth hasn't hydrated).
- Final review (APPROVED) noted two non-blocking items, accepted as-is (see Known limitations): the trial card copy vs. actual trial feature gating, and unbounded polling retries on network failure.

## Known limitations / follow-up items

- **Trial card overpromises (product decision)**: the card advertises "Tests + Announcements" and "150 MB storage", but `FREE_TRIAL_PLAN` in `lib/plans.ts` gates announcements/study materials off and sets `storageMb: 0`. The spec mandated the copy and `lib/plans.ts` was off-limits, so either enable those in the trial config or soften the card copy.
- **Polling has no backoff/retry cap**: failed/non-200 status fetches are retried every 8s for as long as the page is open. Add a retry cap or exponential backoff.
- Student detail card shows the batch id as a raw string (no batch name resolution) — flagged out of scope in the FEAT-002 report.
- No automated test framework exists; verification is `npm run build` plus code-path reading. Dev-runtime SMTP and live approve/reject flows were not executed by the reviewer.
