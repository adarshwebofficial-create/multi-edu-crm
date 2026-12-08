# Subscription Plan Expiry & Discount Code Validity — Investigation Report

**Date:** Investigation conducted on current codebase  
**Scope:** Read-only analysis of subscription lifecycle and discount code mechanics

---

## Summary Answers

| Question | Answer |
|---|---|
| How is subscription end date calculated? | `approvalTimestamp + 30 days` (monthly) or `approvalTimestamp + 1 year` (annual) |
| What plan durations exist? | Free trial: 7 days. Paid monthly: 30 days. Paid annual: 1 calendar year |
| What happens after expiry? | Feature gates block plan-gated features; no hard lockout from dashboard. No background job transitions status to `expired`. |
| Fields controlling discount code validity | `isActive` (boolean), `expiresAt` (Date, optional), `maxUses` (number), `usedCount` (counter) |
| Can super-admin set expiry date? | Yes — a date picker is in the create-code UI form |
| Max-uses limit on discount codes? | Yes — `maxUses` field, default 100. Enforced at both apply and verify stages. |
| Expired/exhausted code behavior | Correctly rejected with specific error messages — not silently applied |

---

## Question 1: Subscription Plan Expiry

### End-Date Formula

**Source: `app/api/super-admin/payments/[id]/route.ts` (manual UTR approval)**

```typescript
const now = new Date();
const expiry = new Date(now);
if (payment.billingCycle === "annual") {
  expiry.setFullYear(expiry.getFullYear() + 1);   // +1 calendar year
} else {
  expiry.setDate(expiry.getDate() + 30);           // +30 days
}
```

**Source: `lib/server/cashfree.ts` → `activateSubscriptionFromCashfreeOrder()`**

Same formula is duplicated for the Cashfree payment gateway path:

```typescript
const expiry = new Date(now);
if (existing.billingCycle === "annual") {
  expiry.setFullYear(expiry.getFullYear() + 1);
} else {
  expiry.setDate(expiry.getDate() + 30);
}
```

**Conclusion:** The end date is calculated from **approval timestamp**, not purchase/submission timestamp. If a manual UTR takes 2 hours to approve, the subscription starts 2 hours after the user paid.

**Free trial path (`app/api/subscription/route.ts`):**

```typescript
const trialDays = 7;
const trialEnd = new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000);
```

Trial starts immediately at activation — 7 days from when the owner clicks "Start Free Trial."

### Plan Durations in the System

Defined in `lib/plans.ts` and `lib/server/models.ts`:

| Plan | Billing Cycle | Duration | Price |
|---|---|---|---|
| `free_trial` | N/A | 7 days | ₹0 |
| `starter` | monthly | 30 days | ₹100/mo |
| `starter` | annual | 365 days (calendar year) | ₹999/yr |
| `growth` | monthly | 30 days | ₹199/mo |
| `growth` | annual | 365 days | ₹1,999/yr |
| `enterprise` | monthly | 30 days | ₹499/mo |
| `enterprise` | annual | 365 days | ₹4,999/yr |

There is no `durationDays` field on any plan config — duration is hardcoded in the approval handlers as 30 days or 1 year.

### Where Expiry Is Stored

`Institute` document (`lib/server/models.ts`, `IInstitute` interface):

```typescript
subscriptionPlan?: "free_trial" | "starter" | "growth" | "enterprise";
subscriptionStatus?: "trial" | "active" | "expired" | "grace_period";
subscriptionExpiresAt?: Date;
subscriptionBillingCycle?: "monthly" | "annual";
```

`SubscriptionPayment` document also stores `subscriptionStart` and `subscriptionEnd` as an audit trail.

### What Happens After Expiry

**Dashboard gate (`app/(dashboard)/layout.tsx`):**

The gate only checks `requiresPlanSelection()` (is `subscriptionSelectedAt` null?). It does **not** check whether `subscriptionExpiresAt` has passed. An expired institute is not locked out of the dashboard.

```typescript
// lib/server/auth.ts — requiresPlanSelection
export function requiresPlanSelection(institute: {
  onboardingCompleted?: boolean;
  subscriptionSelectedAt?: Date | string | null;
}): boolean {
  if (!institute.onboardingCompleted) return false;
  return !institute.subscriptionSelectedAt;  // No expiry check here
}
```

**Feature gates (`lib/plans.ts` → `hasPlanFeature()`):**

Feature-gated operations (exams, materials, announcements, WhatsApp, reports, ID cards, Excel export, custom logo) are blocked when `isPlanActive()` returns false:

```typescript
export function isPlanActive(status?: string | null, expiresAt?: Date | string | null): boolean {
  if (!status) return false;
  if (status === "active" || status === "trial") {
    if (!expiresAt) return true;
    return new Date(expiresAt).getTime() > Date.now();  // Real-time check
  }
  return false;  // "expired" or "grace_period" status → false
}
```

This means:
- If `subscriptionStatus` is still `"active"` but `subscriptionExpiresAt` has passed → feature gates block gated features, but the check is real-time (no DB status update needed).
- **No background job** transitions `subscriptionStatus` from `"active"` to `"expired"`. This was flagged in `feature-testing-report-2026-12-05.md`: *"No background job to transition `active → expired` when `subscriptionExpiresAt` passes (relies on feature-gate checks in real-time)"*.
- The `grace_period` status exists in the enum but no code currently sets it.

**Summary:** Expiry is enforced at the feature level in real time (via `isPlanActive`). The dashboard itself stays accessible. The status field in MongoDB may remain `"active"` even after the expiry date passes — there is no cron job to flip it.

---

## Question 2: Discount Code Validity

### Model (`lib/server/models.ts`, `IDiscountCode` interface)

```typescript
export interface IDiscountCode extends Document {
  code: string;
  discountType: "percentage" | "flat";
  discountValue: number;
  minOrderValue: number;
  maxDiscountAmount?: number;
  maxUses: number;          // Hard cap on total redemptions (default: 100)
  usedCount: number;        // Counter incremented on approval
  expiresAt?: Date;         // Optional calendar expiry
  isActive: boolean;        // Manual on/off toggle (default: true)
  notes?: string;
}
```

### Four Independent Validity Controls

1. **`isActive`** — boolean toggle. If `false`, code is immediately rejected regardless of other fields.
2. **`expiresAt`** — optional `Date`. If set and `now > expiresAt`, the code is rejected.
3. **`usedCount >= maxUses`** — if the code has been used `maxUses` times, it is rejected.
4. **`minOrderValue`** — if the plan amount is below this, the code is rejected.

### Where Codes Are Validated

**At verification step (`app/api/subscription/verify-discount/route.ts`):**

```typescript
if (!promo.isActive) {
  throw ApiError.BadRequest(`Code "${rawCode}" is no longer active.`);
}
if (promo.expiresAt && new Date() > new Date(promo.expiresAt)) {
  throw ApiError.BadRequest(`Code "${rawCode}" has expired.`);
}
if (promo.usedCount >= promo.maxUses) {
  throw ApiError.BadRequest(`Code "${rawCode}" has reached its maximum redemption limit.`);
}
if (promo.minOrderValue && planAmount < promo.minOrderValue) {
  throw ApiError.BadRequest(`Code "${rawCode}" requires a minimum order amount of ₹${promo.minOrderValue}.`);
}
```

All four checks throw explicit errors — no silent pass-through.

**At UTR submission step (`app/api/subscription/route.ts`):**

A second (quieter) check runs when the user submits the payment form. It re-validates `isActive`, `expiresAt`, `usedCount`, and `minOrderValue`. If the code fails at this point, the payment is still accepted but the discount is silently dropped (`verifiedCode` stays empty string, `discountAmount` stays 0). This is correct because the verify-discount call happens first; if the code was valid at verify time but expired in the seconds before submission, the user gets charged full price without a clear error.

> **⚠️ Minor UX gap:** If a code expires between the verify-discount call and the UTR submission (a narrow race), the discount silently disappears without a UI error.

**`usedCount` is incremented at approval time** (not at submission), in both the manual PATCH handler (`app/api/super-admin/payments/[id]/route.ts`) and the Cashfree auto-approve path (`lib/server/cashfree.ts`):

```typescript
await DiscountCodeModel.updateOne(
  { code: payment.discountCode },
  { $inc: { usedCount: 1 } }
).exec();
```

### UI for Setting Expiry

The super-admin payments page (`app/(super-admin)/super-admin/payments/page.tsx`) contains a "Create Discount Code" form in the **Discounts tab** with these fields:

- Code Name (required)
- Discount Type: Percentage / Flat (required)  
- Discount Value (required)
- Min Order Value (optional)
- **Max Uses Limit** — input field, default 100
- **Expiry Date** — `<input type="date">` mapped to `newExpiresAt` state → sent as `expiresAt` in the POST body

**Conclusion:** Yes, the super-admin can set an expiry date and a max-uses limit when creating a discount code. Both fields are optional.

The PATCH handler (`app/api/super-admin/discounts/[id]/route.ts`) also allows updating `isActive`, `maxUses`, and `expiresAt` after creation:

```typescript
if (typeof body.isActive === "boolean") promo.isActive = body.isActive;
if (body.maxUses && Number(body.maxUses) > 0) promo.maxUses = Number(body.maxUses);
if (body.expiresAt) promo.expiresAt = new Date(body.expiresAt);
```

---

## Conclusions

### What Works Well

1. All four validity checks for discount codes are enforced at both verify and submit endpoints.
2. `usedCount` is incremented atomically at approval, not at submission — preventing pre-use by unverified payments.
3. `isPlanActive()` checks expiry in real time, so expired subscriptions lose feature access immediately without needing a background job.
4. Free trial is one-shot — `subscriptionSelectedAt` prevents re-trialing.

### Issues / Gaps to Fix

**Issue 1 (Medium): `subscriptionStatus` is never set to `"expired"` automatically**  
The `Institute.subscriptionStatus` field can remain `"active"` indefinitely after `subscriptionExpiresAt` passes. This is harmless for feature gates (which use `isPlanActive()`) but causes wrong data in admin dashboards and reporting. A cron job or on-demand check at login time should update `subscriptionStatus → "expired"` when `subscriptionExpiresAt < now`.

Recommended fix: In `requireAuth()` or `tryGetCurrentContext()` in `lib/server/auth.ts`, after loading the institute, add:
```typescript
if (institute.subscriptionStatus === "active" &&
    institute.subscriptionExpiresAt &&
    new Date(institute.subscriptionExpiresAt) < new Date()) {
  await InstituteModel.findByIdAndUpdate(institute._id, { subscriptionStatus: "expired" });
  institute.subscriptionStatus = "expired";
}
```

**Issue 2 (Low): Subscription end date starts from approval, not from submission**  
If a super-admin takes 24 hours to approve a UTR, the institute loses 24 hours of subscription. Consider calculating expiry from the payment's `createdAt` instead of the approval `now`:
```typescript
const start = payment.createdAt;
const expiry = new Date(start);
```

**Issue 3 (Low): Discount silently dropped on race condition**  
If a discount code expires between `verify-discount` and UTR `submit`, the submission stores `discountAmount: 0` with no error. The user pays full price without knowing. The UTR submit handler should return a 400 when the discount code is provided but no longer valid, rather than silently stripping it.

**Issue 4 (Low): `grace_period` status is modeled but unused**  
The `subscriptionStatus` enum includes `"grace_period"` but no code path ever sets it. If a grace period policy is intended, it needs to be implemented; otherwise the enum value is dead weight that could confuse future developers.

**Issue 5 (Low): Annual billing uses `setFullYear(year + 1)` not exactly 365 days**  
`new Date().setFullYear(year + 1)` is correct for calendar-year billing (handles leap years, Feb 29 edge case), but means an annual subscription bought on Feb 29 of a leap year expires on Feb 28 the following non-leap year. This is the standard industry behavior and probably fine — worth documenting.

---

## File / Symbol Reference

| Finding | File | Key symbol |
|---|---|---|
| Expiry formula (manual approval) | `app/api/super-admin/payments/[id]/route.ts` | `PATCH` handler, lines ~56–62 |
| Expiry formula (Cashfree) | `lib/server/cashfree.ts` | `activateSubscriptionFromCashfreeOrder()` |
| Free trial duration (7 days) | `app/api/subscription/route.ts` | `start_trial` branch, `trialDays = 7` |
| `subscriptionExpiresAt` field | `lib/server/models.ts` | `IInstitute`, `InstituteSchema` |
| `SubscriptionPayment` model | `lib/server/models.ts` | `ISubscriptionPayment`, `SubscriptionPaymentSchema` |
| Dashboard gate (no expiry check) | `app/(dashboard)/layout.tsx` | `requiresPlanSelection()` call |
| `requiresPlanSelection` function | `lib/server/auth.ts` | lines ~87–93 |
| `isPlanActive` + `hasPlanFeature` | `lib/plans.ts` | `isPlanActive()`, `hasPlanFeature()` |
| Discount code model | `lib/server/models.ts` | `IDiscountCode`, `DiscountCodeSchema` |
| Discount code validation | `app/api/subscription/verify-discount/route.ts` | `POST` handler |
| Discount code create API | `app/api/super-admin/discounts/route.ts` | `POST` handler |
| Discount code update/delete API | `app/api/super-admin/discounts/[id]/route.ts` | `PATCH`, `DELETE` handlers |
| Discount UI form (with expiry) | `app/(super-admin)/super-admin/payments/page.tsx` | Discounts tab, `newExpiresAt` state |
| `usedCount` increment | `app/api/super-admin/payments/[id]/route.ts` and `lib/server/cashfree.ts` | `$inc: { usedCount: 1 }` |
