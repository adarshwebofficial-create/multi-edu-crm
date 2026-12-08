# Subscribe Page & Payment Flow — Investigation Report

Generated for workflow step: READ-ONLY investigation (no code changes made).

---

## Summary Answers

1. **subscribe/page.tsx structure**: Single-page component — plan selector, billing cycle toggle, Cashfree instant pay section, UPI QR + mobile 1-click pay, discount code input, UTR submission form, and free trial button all rendered on one page. No routing to a separate payment page.
2. **UTR approval notification**: The user receives zero real-time feedback. After submitting UTR the page shows a static success banner ("will be verified in 15–30 minutes"). There is no polling, no websocket, no push notification to the subscribe page. The institute owner only learns of approval/rejection via their email (sent during `PATCH /api/super-admin/payments/[id]`), and only if SMTP is configured.
3. **Payment receipt email HTML**: Uses `wrapEmailLayout()` — dark `#161618` header with text-only "Expecto EduCRM" branding (no logo image), plus a structured receipt table (Plan, Amount, Transaction ID, Payment Date, Valid Till) and a feature list. No actual `<img>` logo tag.
4. **Super-admin user detail page**: Does NOT exist. `app/(super-admin)/super-admin/users/` contains only `page.tsx` (the list). There is no `[id]/page.tsx`, no user profile view.
5. **Cashfree post-payment redirect**: After Cashfree popup closes, the subscribe page calls `verifyCashfreeOrder(orderId)` which calls `POST /api/subscription/cashfree/verify`. On success it calls `router.replace("/dashboard")` after a 1200 ms timeout. The `returnUrl` for Cashfree also appends `?cf_order_id=` back to `/subscribe` as a fallback; a `useEffect` on mount checks for that param and auto-calls `verifyCashfreeOrder`.
6. **Cashfree webhook URL**: `{origin}/api/webhooks/cashfree` — set dynamically in `create-order/route.ts` from `req.headers.get("origin") || process.env.NEXT_PUBLIC_APP_URL`.
7. **Subscribe page routing**: No routing split. The entire flow (plan selection + payment methods) is one page. Clicking "Selected Plan" does nothing except visually highlight the card — it does not navigate to a payment page.

---

## Detailed Evidence

### 1. subscribe/page.tsx — Structure & State

**File**: `app/(auth)/subscribe/page.tsx`

The page is a single React component (~780 lines). All UI sections render together unconditionally:

- **Header**: BrandLogo + institute name chip + logout button.
- **Title section**: "Step 3 of 3 — Activate Your Workspace" + billing cycle toggle (Monthly / Annual).
- **Plan cards grid** (`md:grid-cols-3`): Renders Starter / Growth / Enterprise. Cards are clickable to set `selectedPlan` state. The card button says "Selected Plan" or "Choose X" but does not navigate anywhere.
- **Payment section** (single `<div>`, always visible after cards):
  - Cashfree block (only if `cashfreeEnabled === true`): instant pay button with popup checkout.
  - UPI section header.
  - Discount code form (`POST /api/subscription/verify-discount`).
  - Dual QR + mobile 1-click pay grid.
  - UTR submission form (`POST /api/subscription`).
  - Free trial button at the bottom (`POST /api/subscription` with `action: "start_trial"`).

**State variables**:
```
selectedPlan: PlanId ("growth" default)
billingCycle: BillingCycle ("monthly" default)
livePlans: Record<string, {monthlyPrice, annualPrice}> | null  (from /api/plans)
upiConfig: {upiId, payeeName, notePrefix}  (from GET /api/subscription)
cashfreeEnabled: boolean
appliedDiscount: {code, type, value, discountAmount, finalAmount} | null
utrNumber, submittingUtr, utrSuccessMsg, utrErrorMsg
payingCashfree, cashfreeStatusMsg, cashfreeErrorMsg
activatingTrial
```

**Key computed values**:
- `baseAmount`: uses `livePlans` from `/api/plans` if present, falls back to `SUBSCRIPTION_PLANS[pid]` hardcoded prices.
- `finalAmount`: `appliedDiscount.finalAmount` if discount applied, else `baseAmount`.
- `upiUri`: dynamically built from `upiConfig.upiId`, `finalAmount`, and `txnNote`.
- `qrImageUrl`: `https://api.qrserver.com/v1/create-qr-code/` with UPI URI encoded.

**API calls made by the page**:
| Method | URL | Purpose |
|--------|-----|---------|
| GET | `/api/subscription` | Fetch UPI config, cashfree status |
| GET | `/api/plans` | Fetch live plan prices |
| POST | `/api/subscription/verify-discount` | Validate discount code |
| POST | `/api/subscription` (body: `{action:"start_trial"}`) | Activate free trial |
| POST | `/api/subscription` (body: `{planId, billingCycle, utrNumber, discountCode}`) | Submit UTR |
| POST | `/api/subscription/cashfree/create-order` | Create Cashfree order |
| POST | `/api/subscription/cashfree/verify` | Verify Cashfree payment |

---

### 2. Payment APIs

#### `app/api/subscription/route.ts`

**GET**: Returns institute info, UPI config from `PlatformSetting` (key: `platform_upi`), Cashfree enabled flag, and 5 recent payment records.

**POST – `start_trial`**:
- Checks `freshInstitute.subscriptionSelectedAt` to prevent re-use.
- Sets `subscriptionPlan: "free_trial"`, `subscriptionStatus: "trial"`, 7-day expiry.
- Sets `subscriptionSelectedAt` to prevent re-routing through `/subscribe`.
- Sends `sendFreeTrialEmail` (fire-and-forget).
- Returns success → client calls `refresh()` then `router.push("/dashboard")`.

**POST – UTR submission** (no `action` field):
- Validates `planId`, `billingCycle`, UTR length ≥ 6.
- Checks `SubscriptionPaymentModel` for duplicate pending/approved UTR.
- Resolves price from `PlanConfigModel` (DB) or `PLAN_PRICES_FALLBACK` (hardcoded).
- Validates discount code from `DiscountCodeModel`.
- Creates `SubscriptionPaymentModel` with `status: "pending"`.
- Sets `subscriptionSelectedAt` on institute (stops `/subscribe` gate from re-firing).
- Returns success message: "verified within 1–2 hours". **No notification trigger, no email.**

#### `app/api/subscription/verify-discount/route.ts`

Validates code against `DiscountCodeModel`: active, not expired, within `maxUses`, meets `minOrderValue`. Returns `{valid, code, discountType, discountValue, discountAmount, finalAmount}`.

#### `app/api/super-admin/payments/[id]/route.ts` — `PATCH`

**approve action**:
- Calculates expiry: `+1 year` (annual) or `+30 days` (monthly) from `now`.
- Sets payment `status: "approved"`, records `approvedBy`, `approvedAt`, `subscriptionStart`, `subscriptionEnd`.
- Updates Institute: `subscriptionPlan`, `subscriptionStatus: "active"`, `subscriptionBillingCycle`, `subscriptionExpiresAt`.
- Increments `DiscountCode.usedCount` if applicable.
- Calls `sendPaymentReceiptEmail` (fire-and-forget) — **the only approval notification**.

**reject action**:
- Sets payment `status: "rejected"` and `rejectionReason`.
- **No rejection email or notification is sent anywhere.**

#### `app/api/subscription/cashfree/create-order/route.ts`

- Validates plan, billing cycle, optional discount code.
- Calls `createCashfreeOrder` from `lib/server/cashfree.ts`.
- `returnUrl`: `{origin}/subscribe?cf_order_id={orderId}` (or `/settings?tab=Billing&cf_order_id=` if `source=settings`).
- `notifyUrl` (webhook): `{origin}/api/webhooks/cashfree`.
- Saves a `SubscriptionPaymentModel` with `paymentGateway: "cashfree"`, `status: "pending"`.
- Returns `{orderId, cfOrderId, paymentSessionId, amount, environment}`.

#### `app/api/subscription/cashfree/verify/route.ts`

- Finds `SubscriptionPaymentModel` by `gatewayOrderId` scoped to the authenticated institute.
- If already `approved`, returns `{paid: true, alreadyApproved: true}`.
- Calls `getCashfreeOrder(orderId)` — if `order_status !== "PAID"`, returns `{paid: false}`.
- If PAID: calls `getCashfreeOrderPayments` to get bank reference, then calls `activateSubscriptionFromCashfreeOrder`.
- Returns `{paid: true, activated, subscriptionEnd}`.

#### `app/api/webhooks/cashfree/route.ts`

- Verifies HMAC-SHA256 signature (timestamp + rawBody, `CASHFREE_SECRET_KEY`).
- On `PAYMENT_SUCCESS_WEBHOOK` with `payment_status === "SUCCESS"`: calls `activateSubscriptionFromCashfreeOrder`.
- Returns `{success: true}` always (200). The activation is idempotent via `findOneAndUpdate` with `{status: "pending"}` filter.

---

### 3. Email System (`lib/server/email.ts`)

**SMTP setup**: `nodemailer` via Brevo relay (`smtp-relay.brevo.com:587`). Config from env: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.

**Email functions**:
| Function | Purpose |
|----------|---------|
| `sendOtpEmail` | Signup / login / forgot-password OTP |
| `sendPaymentReceiptEmail` | Sent on UTR approval (by super-admin) and on Cashfree success |
| `sendFreeTrialEmail` | Sent on `start_trial` action |

**Logo in emails**: The `wrapEmailLayout` header is a pure HTML/CSS block:
```html
<td style="padding:24px 28px;border-bottom:..;background:#161618;">
  <span style="font-size:18px;font-weight:700;color:#FFFFFF;">Expecto</span>
  <span style="font-size:12px;font-weight:600;color:#0A84FF;...">EduCRM</span>
</td>
```
**No `<img>` tag, no logo URL.** The branding is text-only.

**Receipt email structure** (`sendPaymentReceiptEmail`):
- Green "Payment Successful" badge pill.
- "Thank you, {instituteName}!" heading.
- Summary paragraph with plan + billing cycle.
- 5-row receipt table: Plan, Amount Paid (blue, larger), Transaction/Ref ID (monospace), Payment Date, Valid Till (green, bold).
- Feature list (`✓ feature`).
- Footer: "Expecto EduCRM · Coaching Institute Operating System" + support email.

---

### 4. Super-admin Users Page

**File**: `app/(super-admin)/super-admin/users/page.tsx`

Renders a table with columns: User (name + email + phone + avatar), Role(s) (membership badges), Institute, Status, Last Login, Actions.

Row actions: Suspend/Activate toggle, Force password reset, Delete permanently.

No click-to-view-profile behavior. The `<tr>` for each user has `hover:bg-[var(--color-canvas)]` but no `onClick`, no `<Link>`, no navigation.

**No `/super-admin/users/[id]` detail page exists** — confirmed by `file_search` and `grep_search` both returning no results.

**Super-admin users API** (`app/api/super-admin/users/route.ts`): Returns paginated list with `id, name, email, phone, photoUrl, status, createdAt, lastLoginAt, memberships[]`. No detail endpoint exists (no `[id]` route handler found).

---

### 5. Routing After Payment

**UTR flow (manual)**:
- After submission: client stays on `/subscribe`. Shows `utrSuccessMsg` banner. No redirect, no polling.
- After super-admin approves: `sendPaymentReceiptEmail` fires. The client has no mechanism to detect approval (no polling route, no websocket, no SSE). The user must refresh their session or re-login to pick up the updated `subscriptionStatus`.
- **`/api/subscription/status`**: Does not exist — confirmed by `file_search` returning no results.

**Cashfree flow**:
- Popup closes → client calls `verifyCashfreeOrder(orderId)` immediately.
- If verified: `router.replace("/dashboard")` after 1200 ms.
- If `returnUrl` redirect (browser fallback): page mounts, `useEffect` detects `?cf_order_id=` in URL, calls `verifyCashfreeOrder` automatically.
- Webhook (`/api/webhooks/cashfree`) is a server-side safety net — it activates even if the client never verifies.

**Free trial flow**:
- On success: `refresh()` then `router.push("/dashboard")` immediately.

---

### 6. Models

#### `ISubscriptionPayment` (all fields)
```
instituteId, instituteName, instituteSlug, userEmail
planId: "starter" | "growth" | "enterprise"
billingCycle: "monthly" | "annual"
originalAmount, discountCode?, discountAmount, finalAmount
utrNumber (required)
paymentGateway?: "manual_upi" | "cashfree"
gatewayOrderId?, gatewayPaymentId?
status: "pending" | "approved" | "rejected"
rejectionReason?, approvedBy?, approvedAt?
subscriptionStart?, subscriptionEnd?
createdAt, updatedAt
```

#### `IDiscountCode` (all fields)
```
code (unique, uppercase)
discountType: "percentage" | "flat"
discountValue (min 1)
minOrderValue (default 0)
maxDiscountAmount?
maxUses (default 100)
usedCount (default 0)
expiresAt?
isActive (default true)
notes?
createdAt, updatedAt
```
**Validity window**: Active while `isActive === true`, current date ≤ `expiresAt` (if set), and `usedCount < maxUses`. There is no auto-deactivation — `expiresAt` is checked in application code on each use, not via a TTL index.

#### `IInstitute` subscription fields
```
subscriptionPlan: "free_trial" | "starter" | "growth" | "enterprise" (default "free_trial")
subscriptionStatus: "trial" | "active" | "expired" | "grace_period" (default "trial")
subscriptionExpiresAt?: Date
subscriptionBillingCycle?: "monthly" | "annual"
subscriptionSelectedAt?: Date  — set when owner first picks a plan or starts trial
```
**Subscription expiry**: Monthly = 30 days from approval; Annual = 1 calendar year from approval. No automatic status flip from "active" → "expired" — that's checked in application code via `isPlanActive()` in `lib/plans.ts`.

#### `IUser` fields
```
name, email, emailNormalized, passwordHash
status: AccountStatus
tokenVersion, avatarInitials?, phone?, photoUrl?
designation?, qualification?, experience?, subjects?[]
lastLoginAt?, createdAt, updatedAt
```

---

### 7. Plans Config (`lib/plans.ts`)

| Plan | Monthly | Annual | Students | Staff | Batches | Storage |
|------|---------|--------|----------|-------|---------|---------|
| Free Trial | ₹0 | ₹0 | 15 | 1 | 1 | 0 MB |
| Starter | ₹100 | ₹999 | 60 | 1 | 3 | 150 MB |
| Growth | ₹199 | ₹1,999 | 250 | 5 | 10 | 2 GB |
| Pro Enterprise | ₹499 | ₹4,999 | ∞ | ∞ | ∞ | 10 GB |

Prices can be overridden per-plan in DB via `PlanConfigModel` (fetched by `/api/plans`). The subscribe page fetches live prices and uses them when available.

The subscribe page currently renders only Starter / Growth / Enterprise cards (not Free Trial). The free trial is a separate button at the bottom of the payment section.

---

## Conclusions & Gaps

### Critical gaps to fix

1. **No plan-select → payment-page routing**: The user request requires that clicking a plan's button navigates to a separate payment page. Currently the whole flow is one monolithic page — plan cards and all payment options are always visible simultaneously.

2. **No real-time approval notification**: After UTR submission the client goes dark. There is no polling, SSE, or webhook reaching the browser. The user must wait for email (which requires SMTP) or manually refresh. The request requires a highlight/notify when approval happens.

3. **Rejection is completely silent**: `PATCH /api/super-admin/payments/[id]` with `action: "reject"` saves `rejectionReason` to DB but sends no email, fires no notification. The user has no way to know their payment was rejected.

4. **Email receipt has no logo image**: The `wrapEmailLayout` header is text-only. The user request specifies an institute logo in the receipt email.

5. **Super-admin user detail page is missing entirely**: No `/super-admin/users/[id]` page or API route. Clicking a user row does nothing. The request requires a full profile detail view with institute section for owners.

6. **Free Trial card is not shown as a card in the plan grid**: The user requested a 4th card (1st position) for the free trial. Currently it's just a small button at the bottom.

### Notes for the planning agent

- The subscribe page split (plan-select step → payment step) needs the page to track a `step` state ("select" | "payment") or split into two routes. Given Next.js App Router, adding a `?step=payment&plan=growth&cycle=monthly` query-param approach is simplest without creating new route segments.
- The real-time approval notification for UTR is best implemented via polling `GET /api/subscription` (which already returns `recentPayments` with statuses) — no websocket infrastructure exists in this codebase.
- The email logo can be a hosted PNG URL (`process.env.NEXT_PUBLIC_APP_URL + /logo.png` or a CDN URL in env) added to `wrapEmailLayout`.
- The user detail page needs a new route `app/(super-admin)/super-admin/users/[id]/page.tsx` and API route `app/api/super-admin/users/[id]/route.ts`. The users list page needs `onClick` or `<Link>` on each row to navigate there.
- The notification model (`INotification`) already has `subscription_approved` and `subscription_rejected` types. The approve/reject API just needs to call `NotificationModel.create(...)` for the institute owner after changing payment status.
