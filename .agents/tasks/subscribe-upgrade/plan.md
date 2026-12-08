# Implementation Plan — Subscribe Flow Upgrade (4 Parts)

Project: expecto-edu-crm (Next.js App Router + Mongoose/MongoDB). No test framework exists — verification is `npm run build` (zero TS errors) plus `npm run dev` manual checks. All changes stay **uncommitted**.

Decisions made during exploration (do not re-decide):

- **D1 — Two-step flow via query params** (`/subscribe?plan=X&cycle=Y`), single `page.tsx`, no new route segments. The page reads `useSearchParams()`; Step 1 renders when no `plan` param, Step 2 when present. The Cashfree `?cf_order_id=` mount-effect must keep working in both steps.
- **D2 — Status endpoint** at `app/api/subscription/status/route.ts` using `requireRole(["institute_owner"])` and `ctx.institute._id` (pattern proven in `app/api/subscription/route.ts` GET).
- **D3 — Notification types `subscription_approved` / `subscription_rejected` ALREADY exist** in `NOTIFICATION_TYPES_OWNER` (`lib/server/models.ts:1378-1387`) and `createNotification` / `createNotificationsForInstituteStaff` already exist in `lib/server/notification-service.ts`. No model changes needed.
- **D4 — `app/api/super-admin/users/[id]/route.ts` ALREADY exists** (PATCH suspend/activate/force-reset, DELETE). Part 4a adds a `GET` export to that same file. The detail page's action buttons reuse those PATCH/DELETE actions.
- **D5 — Email logo**: `NEXT_PUBLIC_APP_URL` is a required, validated env var (`lib/server/env.ts`) and `public/logo.png` exists. Build the logo URL as `${process.env.NEXT_PUBLIC_APP_URL}/logo.png`; `wrapEmailLayout` is module-private in `lib/server/email.ts`, so the change is made inside it directly.

Risks / notes for coders:

- **R1** — `wrapEmailLayout` is used by ALL emails (OTP, trial, receipt). The logo change must be additive (img + text fallback) so OTP/trial emails keep rendering.
- **R2** — The subscribe page builds `upiUri`/`qrImageUrl` from `finalAmount`, which depends on `selectedPlan` + `billingCycle` + `appliedDiscount`. When navigating to Step 2, the plan/cycle must be initialized from URL params on mount BEFORE the QR renders (initialize state lazily from `searchParams` in the `useState` initializers or a controlled effect) to avoid a flash of the default growth/monthly QR.
- **R3** — Polling must stop on approved/rejected and on unmount (`clearInterval` in the effect cleanup). Guard against the poller firing after `router.replace("/dashboard")`.
- **R4** — The reject branch of the payments API currently returns immediately; the new email + notification calls must be fire-and-forget (`void ... .catch()`) so approval latency is unaffected.
- **R5** — The users list row has existing action buttons with their own `onClick`; add `stopPropagation` on each so the new row-level `onClick` (navigate to detail) doesn't double-fire. Buttons are inside `<td>`s rendered per user; the `<tr>` gets `cursor-pointer` and `onClick={() => router.push(...)}`.
- **R6** — CSS tokens used in super-admin pages: `var(--color-surface)`, `var(--color-hairline)`, `var(--radius-md)`, `var(--color-ink-secondary)`, `var(--color-danger)`, `var(--color-success)`. Follow the styling of `app/(super-admin)/super-admin/users/page.tsx`.
- **R7** — `PaymentFeatureConfig.storageMb` for free trial is 0 in `lib/plans.ts`, but the user asked the card to show "150 MB storage". The spec text says limits "from lib/plans.ts FREE_TRIAL_FEATURES" — use `FREE_TRIAL_PLAN` values (15 students / 1 admin / 1 batch / Tests + Announcements / storage as configured). Do not edit `lib/plans.ts`.

Per-part file lists (for per-part coders if not using FEAT artifacts):

- PART 1: `app/(auth)/subscribe/page.tsx` (only file).
- PART 2: `app/api/subscription/status/route.ts` (new), `app/(auth)/subscribe/page.tsx` (polling), `lib/server/email.ts` (rejection email), `app/api/super-admin/payments/[id]/route.ts` (notifications + rejection email call).
- PART 3: `lib/server/email.ts` (only file).
- PART 4: `app/api/super-admin/users/[id]/route.ts` (add GET), `app/(super-admin)/super-admin/users/[id]/page.tsx` (new), `app/(super-admin)/super-admin/users/page.tsx` (row onClick).

---

## PART 1 — Subscribe page: Free Trial card + two-step flow + payment redesign

- [ ] 1.1 Add the Free Trial card as the FIRST card of the plan grid in `app/(auth)/subscribe/page.tsx`.
      Rendered from a local constant derived from `FREE_TRIAL_PLAN` (`lib/plans.ts` — import it). Card content: name "Free Trial", tagline "Start without paying — 7 days full access", price ₹0, limits 15 students / 1 admin login / 1 batch / Tests + Announcements / 150 MB storage. Grid changes from `md:grid-cols-3` to `lg:grid-cols-4 sm:grid-cols-2`. Distinct styling: subtle dashed border, a "FREE" badge where other cards show `plan.badge` ("Most Popular"/"Full Power"). Button "Start Free Trial" calls the existing trial POST (`/api/subscription` with `{action:"start_trial"}` — send no `planId`, keep the API route untouched); on success `refresh()` + `router.push("/dashboard")` as today. Trial-used detection: `GET /api/subscription` returns `institute.subscriptionStatus` and `recentPayments` but not `subscriptionSelectedAt`, so treat the trial as used when `recentPayments.length > 0 || institute.subscriptionStatus !== "trial"`; in that state render a disabled "Trial Used" button. Also if the POST returns the "already used its free trial" error, flip the card to the disabled state.
      Files: `app/(auth)/subscribe/page.tsx`
      Verify: `npm run build` passes; `npm run dev` → the 4th (first) card renders with dashed border, FREE badge, ₹0.

- [ ] 2. Two-step flow via URL query params (same file).
      Use `useSearchParams()` from `next/navigation` (the page must be wrapped in `<Suspense>` at the default-export level or `searchParams` read via `window.location.search` in a mount effect — prefer `useSearchParams` + `Suspense` wrapper component, Next.js 15 requires Suspense for `useSearchParams` in prerendered pages). Step 1 (no `?plan`): render ONLY title + billing toggle + the 4 plan cards + a "Continue to Payment →" CTA button (disabled until a paid plan is selected; hidden/absent when only trial is selected). Continue does `router.push(\`/subscribe?plan=${selectedPlan}&cycle=${billingCycle}\`)`. Step 2 (`?plan=X&cycle=Y` valid, X ∈ starter|growth|enterprise): initialize `selectedPlan`/`billingCycle` from the params (D2/R2), render a compact plan summary card at top ("← Change Plan" link → `router.push("/subscribe")`) and ONLY the payment section. On mount with `?plan` present, go straight to Step 2. Trial card click never navigates to Step 2. The existing `?cf_order_id=` mount verification must still run (test by loading `/subscribe?plan=growth&cycle=monthly&cf_order_id=x`).
      Files: `app/(auth)/subscribe/page.tsx`
      Verify: `npm run build`; dev: `/subscribe` shows cards only; Continue navigates to `/subscribe?plan=X&cycle=Y` showing payment only.

- [ ] 3. Redesign the payment section (Step 2 only) into clean cards (same file, one item — the whole section is restyled together).
      Structure: (a) **Plan summary card** — plan name, price/cycle, 2–3 key features from `plan.highlights`, "← Change Plan" link. (b) **Section A — Cashfree** (only when `cashfreeEnabled`): card with `PiShieldCheck` shield icon, "Instant Activation" badge, "Pay ₹X Now" button wired to the EXISTING `handlePayWithCashfree` (logic untouched). (c) **Section B — Manual UPI** card: two-column grid (mobile 1-click `upiUri` intent link left, QR `qrImageUrl` right), discount code as inline input + "Apply" button (existing `handleVerifyDiscount`), applied savings shown in green ("You save ₹X"), then a UTR sub-card with numbered steps (1 Pay → 2 Copy UTR → 3 Submit), 12-digit input, "Submit Payment Proof" button (existing `handleSubmitUtr` logic untouched, including its success → `utrSuccessMsg`). (d) Bottom link "Start free 7-day trial →" only when the trial is unused. Styling: cards use `bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)]` with consistent spacing; keep the existing blue `#1E40AF` accent used on this page.
      Files: `app/(auth)/subscribe/page.tsx`
      Verify: `npm run build`; dev walkthrough of Step 2: QR amount matches selected plan/cycle + discount; UTR submit still POSTs and shows the success banner; Cashfree button unchanged.

## PART 2 — Real-time UTR approval + rejection email + notifications

- [ ] 4. Create `GET app/api/subscription/status/route.ts` (new file).
      `withApiHandler` + `requireRole(["institute_owner"])` + `ensureMongoConnected()`; `SubscriptionPaymentModel.findOne({ instituteId: ctx.institute._id }).sort({ createdAt: -1 }).lean()`; also fetch the institute (`ctx.institute` may be stale — `InstituteModel.findById(ctx.institute._id).lean()`). Return `{ status: payment?.status ?? "none", subscriptionStatus, subscriptionExpiresAt, paymentId, planId, billingCycle, rejectionReason: payment?.rejectionReason ?? null }` (all dates ISO strings). `export const dynamic = "force-dynamic"`.
      Files: `app/api/subscription/status/route.ts`
      Verify: `npm run build`; dev: with a pending UTR payment, `curl -b <owner cookie> http://localhost:3000/api/subscription/status` returns `{ status: "pending", ... }`.

- [ ] 5. Add polling in the subscribe page (depends on 4 and PART 1 items).
      When `utrSuccessMsg` is set (UTR submitted): `setInterval` 8000ms → `fetch("/api/subscription/status")`. `status:"pending"` → show pulsing indicator "Verifying payment — we'll notify you here when approved" (animated blue dot, existing `PiSpinner` or CSS `animate-pulse`). `status:"approved"` → green success banner, `await refresh()`, 2s delay, `router.replace("/dashboard")`, clear interval. `status:"rejected"` → red banner showing `rejectionReason`, clear interval, also show "← Choose a different way to pay" link back to `/subscribe?plan=...`. Cleanup interval on unmount and before navigation (R3).
      Files: `app/(auth)/subscribe/page.tsx`
      Verify: `npm run build`; manual: submit UTR, approve in super-admin → within ~8s page shows approval and redirects to `/dashboard`; reject → red banner with reason, no redirect.

- [ ] 6. Add `sendPaymentRejectionEmail` to `lib/server/email.ts` and call it on reject; add approve/reject notifications in `app/api/super-admin/payments/[id]/route.ts`.
      Email (amber/red theme, `#B45309`/`#B3432D` accents): heading "Payment Not Verified", body shows UTR, plan name, amount, and the rejection reason, CTA button "Submit New Payment" → `${process.env.NEXT_PUBLIC_APP_URL}/subscribe`. Same `wrapEmailLayout`/nodemailer pattern as `sendPaymentReceiptEmail`; export it. In the payments API **reject branch**: after `payment.save()`, fire-and-forget `sendPaymentRejectionEmail({ to: payment.userEmail, instituteName, planName, amount, utrNumber, rejectionReason })` guarded by `isEmailConfigured()` (R4). In **both branches** (approve and reject): look up the owner via `MembershipModel.findOne({ instituteId: payment.instituteId, role: "institute_owner", status: "active" }).lean()`; if found, fire-and-forget `createNotification({ instituteId, recipientUserId: owner.userId, type: "subscription_approved" | "subscription_rejected", title, message, link, severity })` — types already exist in the model enum (D3). Approve: title "Subscription Activated ✓", message `Your ${planCfg.name} plan is active until ${expiry.toLocaleDateString("en-IN")}`, link "/dashboard", severity "success". Reject: title "Payment Not Verified", message `Payment for ${planName} not verified: ${reason}`, link "/subscribe", severity "warning".
      Files: `lib/server/email.ts`, `app/api/super-admin/payments/[id]/route.ts`
      Verify: `npm run build`; manual: approve a pending payment → owner has a `subscription_approved` Notification doc and received receipt email; reject another → `subscription_rejected` doc + rejection email.

## PART 3 — Receipt email redesign

- [ ] 7. Add the logo to `wrapEmailLayout` (same signature, private function).
      Above the "Expecto EduCRM" text in the dark `#161618` header: `<img src="${process.env.NEXT_PUBLIC_APP_URL}/logo.png" alt="Expecto EduCRM" style="height:36px;max-height:36px;display:block;border:0;" />` with the existing text below it; when `NEXT_PUBLIC_APP_URL` is unset (should not happen — it's a required env), fall back to text-only (conditional string building) (D5, R1).
      Files: `lib/server/email.ts`
      Verify: `npm run build`; trigger any email (e.g. OTP) in dev → header shows the logo.

- [ ] 8. Redesign `sendPaymentReceiptEmail` (identical exported signature and call sites).
      Body: dark hero header strip with logo + "Payment Receipt" label; large green CSS checkmark circle (table-cell with `border-radius:50%;background:#E8F7EE;color:#1B9E4B;font-size:28px;` containing "✓") + "Payment Successful" heading; institute name in blue `#0A84FF`; receipt card: Plan (bold), Amount (extra-large `font-size:34px;color:#0A84FF;` "₹X"), Transaction ID (monospace gray pill `background:#F2F2F7;border-radius:8px;padding:4px 10px;font-family:monospace;`), "Valid from → till" row, billing cycle row; then a 2-column `<table>` of `✓ feature` for the first 3–4 features; CTA button "Go to Dashboard →" (`background:#0A84FF;color:#FFF;` linking `${NEXT_PUBLIC_APP_URL}/dashboard`); footer keeps support email (already in layout). Call sites: `app/api/super-admin/payments/[id]/route.ts` (approve) and the Cashfree activation path — both pass `features` already, no signature change.
      Files: `lib/server/email.ts`
      Verify: `npm run build`; manual: approve a UTR payment with SMTP configured → receipt email has logo, checkmark circle, 2-col features, dashboard CTA.

## PART 4 — Super-admin user detail page

- [ ] 9. Add `GET` handler to the existing `app/api/super-admin/users/[id]/route.ts` (D4).
      `requireRole(["super_admin"])`, validate 24-hex id (same regex as PATCH). Aggregate: `UserModel.findById(id).select("-passwordHash").lean()`; `MembershipModel.find({ userId }).populate("instituteId").lean()` (one per membership, includes institute name/slug/subscription fields via populate); for each membership where `role === "institute_owner"`: fetch `StudentModel.countDocuments({ instituteId })` and last 3 `SubscriptionPaymentModel.find({ instituteId }).sort({createdAt:-1}).limit(3).lean()`; for each membership where `role === "student"`: `StudentModel.findOne({ instituteId, userId: user._id }).lean()`. Return `{ user: {...publicUser fields, designation, createdAt, lastLoginAt}, memberships: [{ instituteName, instituteSlug, role, status, joinedAt, institute: {subscriptionPlan, subscriptionStatus, subscriptionExpiresAt, subscriptionBillingCycle} , studentCount?, recentPayments?, studentProfile? }] }` — shape it however the page consumes it, but include all listed data. 404 when user missing.
      Files: `app/api/super-admin/users/[id]/route.ts`
      Verify: `npm run build`; dev: `curl -b <super-admin cookie> http://localhost:3000/api/super-admin/users/<userId>` returns the combined object for an owner and for a student.

- [ ] 10. Create `app/(super-admin)/super-admin/users/[id]/page.tsx` (client component, styling per R6 / the list page).
      Layout top→bottom: back button "← All Users" (`router.push("/super-admin/users")`); profile header card (avatar via the same `UserAvatar` initials/photo logic — copy the helper from the list page or extract to a shared local copy, name, email, phone, status badge, last login, member since); Memberships section — one card per membership (institute name, role badge, status, joined date); if any owner membership: "Institute Details" section with subscription card (plan badge, status, expiry — red styling when `subscriptionExpiresAt` is past or within 7 days), student count, recent payments table (plan, amount, UTR, status, date); if student membership: student card (admission no, status, batch, fees summary as available on the student doc); actions row: Suspend/Activate, Force reset, Delete — reuse the exact PATCH/DELETE calls + confirm dialog from the list page (R5 pattern), navigating back to the list after delete. Fetch via `useApi` or plain fetch to the new GET endpoint, with a loading skeleton.
      Files: `app/(super-admin)/super-admin/users/[id]/page.tsx`
      Verify: `npm run build`; dev: navigate from users list → detail page renders fully for an owner and a student.

- [ ] 11. Make users-list rows clickable (list page).
      `const router = useRouter()`; each user `<tr>` gets `className="cursor-pointer"` and `onClick={() => router.push(\`/super-admin/users/${user.id}\`)}`; every action button inside the row gets `e.stopPropagation()` added to its existing onClick (suspend, activate, force-reset, delete) (R5).
      Files: `app/(super-admin)/super-admin/users/page.tsx`
      Verify: `npm run build`; dev: clicking a row opens the detail page; clicking an action button does NOT navigate.

## Final

- [ ] 12. Full verification + summary.
      Run `npm run build` (zero errors). Walk the dev flows: Step1→Step2 navigation, trial card activation, UTR submit→approve→redirect, reject→banner, receipt email, user detail. Write the summary to `.agents/tasks/subscribe-upgrade/implementation-summary.md`. Ensure nothing is committed (`git status` shows uncommitted changes only).
