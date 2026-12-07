# Implementation Plan — Pricing Update & Super Admin Plan Management

## Context

- **Stack**: Next.js 14 App Router, TypeScript, Mongoose/MongoDB (no Prisma), Tailwind CSS
- **Build**: `npm run build` (Next.js build)
- **Dev**: `npm run dev`
- **No test runner configured** — verification is TypeScript compile + build success + manual smoke-test of routes
- **API pattern**: every route wraps its logic in `withApiHandler(async () => { ... })`, guards with `await requireRole(["super_admin"])` or `await requireAuth()`, then `await ensureMongoConnected()`. Returns plain objects; `withApiHandler` wraps them in `{ success: true, data: ... }`.
- **Model pattern**: define `interface IFoo extends Document`, define `const FooSchema = new Schema<IFoo>(...)`, register via `getOrCreateModel<IFoo, Model<IFoo>>("Foo", FooSchema)`, export as `FooModel`. All in `lib/server/models.ts`.
- **UI pattern**: super-admin pages are `"use client"` components under `app/(super-admin)/super-admin/`. They use `fetch(...)` with `credentials: "include"` or `useApi()` (SWR wrapper in `hooks/use-api.ts`). Style: slate-800/slate-50/white, `font-heading`, `font-mono`, `bg-white border border-slate-200 rounded`.

---

## Items

- [ ] 1. **Update static prices in `lib/plans.ts`**
      Change the three `monthlyPrice`/`annualPrice` values in `SUBSCRIPTION_PLANS`:
      - starter: `monthlyPrice: 100`, `annualPrice: 999`
      - growth: `monthlyPrice: 199`, `annualPrice: 1999`
      - enterprise: `monthlyPrice: 499`, `annualPrice: 4999`
      Do not touch types, feature flags, or any other field.
      **Files**: `lib/plans.ts`
      **Verify**: `npm run build` — zero TypeScript errors.

- [ ] 2. **Update hardcoded `PLAN_PRICES` in `app/api/subscription/route.ts`**
      The file has a local `const PLAN_PRICES` object (lines 18-22) with the same old prices. Update it to match the new values: starter 100/999, growth 199/1999, enterprise 499/4999. This is the price used for UTR submission amount validation — it must stay in sync with the DB fallback prices from step 1.
      **Decision**: keep this local constant as-is for now (it will be replaced by a DB lookup in step 6); for this step just update the numbers so old and new prices don't diverge before the DB model lands.
      **Files**: `app/api/subscription/route.ts`
      **Verify**: `npm run build` — zero TypeScript errors.

- [ ] 3. **Add `PlanConfig` Mongoose model to `lib/server/models.ts`**
      Append at the bottom of the file (after `EmailOtpModel`), following the exact `getOrCreateModel` pattern used throughout.

      Interface:
      ```ts
      export interface IPlanConfig extends Document {
        planId: "starter" | "growth" | "enterprise";
        monthlyPrice: number;
        annualPrice: number;
        features: {
          examsAndResults: boolean;
          studyMaterials: boolean;
          announcements: boolean;
          reports: boolean;
          whatsAppAlerts: boolean;
          whatsAppQueue: boolean;
          idCardGenerator: boolean;
          customLogoOnReceipts: boolean;
          excelExport: boolean;
          advancedAnalytics: boolean;
          multipleStaffLogins: boolean;
        };
        updatedAt: Date;
        updatedBy?: string;
      }
      ```

      Schema: `planId` is `String`, `unique: true`, `index: true`, enum `["starter","growth","enterprise"]`; `monthlyPrice` and `annualPrice` are `Number`, `required: true`, `min: 0`; `features` is a sub-document with 11 Boolean fields each `default: false`; `updatedBy` is optional String.

      Register as `getOrCreateModel<IPlanConfig, Model<IPlanConfig>>("PlanConfig", PlanConfigSchema)` and export as `PlanConfigModel`.

      **Files**: `lib/server/models.ts`
      **Verify**: `npm run build` — zero TypeScript errors.

- [ ] 4. **Create `app/api/super-admin/plans/route.ts`** (GET + PUT, super_admin only)

      **GET** — returns all 3 plan configs. For each `planId` in `["starter","growth","enterprise"]`, call `PlanConfigModel.findOne({ planId })`. If a DB doc exists use it; otherwise fall back to `SUBSCRIPTION_PLANS[planId]` from `lib/plans.ts`. Return array `plans: [{ planId, name, monthlyPrice, annualPrice, features }]`.

      **PUT** — updates one plan. Parse body: `{ planId, monthlyPrice, annualPrice, features }`. Validate:
      - `planId` must be `"starter"|"growth"|"enterprise"`
      - `monthlyPrice` and `annualPrice` must be finite numbers ≥ 0
      - `features` must be an object; strip any keys not in the 11-key list (whitelist)

      Use `PlanConfigModel.findOneAndUpdate({ planId }, { ...fields, updatedBy: ctx.user.email, updatedAt: new Date() }, { upsert: true, new: true })`. Return `{ plan: updatedDoc }`.

      Header: `export const dynamic = "force-dynamic";`
      Imports: `withApiHandler`, `requireRole`, `ensureMongoConnected` from their standard paths; `PlanConfigModel` from `@/lib/server/models`; `SUBSCRIPTION_PLANS` from `@/lib/plans`.

      **Files**: `app/api/super-admin/plans/route.ts` (create new)
      **Verify**: `npm run build` — zero TypeScript errors.

- [ ] 5. **Create `app/api/plans/route.ts`** (public GET — no auth required)

      This is the endpoint the subscribe page and any public pricing page can call to get live prices without being authenticated.

      GET only. Call `ensureMongoConnected()`. For each plan in `["starter","growth","enterprise"]`, read from `PlanConfigModel` with fallback to `SUBSCRIPTION_PLANS[planId]` (same logic as step 4 GET). Return `{ plans: [...] }`.

      Do NOT call `requireRole` or `requireAuth` — this route is intentionally public (prices are not sensitive).

      Header: `export const dynamic = "force-dynamic";`

      **Files**: `app/api/plans/route.ts` (create new)
      **Verify**: `npm run build` — zero TypeScript errors.

- [ ] 6. **Update `app/api/subscription/route.ts` to read live prices from DB**

      Replace the local `PLAN_PRICES` constant and its usage with a DB lookup. After `ensureMongoConnected()` in the POST handler, call the same fallback-to-static logic (fetch `PlanConfigModel.findOne({ planId })` for the requested plan, fall back to `SUBSCRIPTION_PLANS[planId]`). Use `dbPlan.monthlyPrice` / `dbPlan.annualPrice` as `baseAmount` instead of `PLAN_PRICES[planId][billingCycle]`.

      Keep the `PLAN_PRICES` object as a last-resort fallback constant (renamed `PLAN_PRICES_FALLBACK`) so the GET handler's `recentPayments` enrichment still works without a DB call. The only code path that must use live DB prices is the POST handler that sets `baseAmount` before discount calculation.

      **Files**: `app/api/subscription/route.ts`
      **Verify**: `npm run build` — zero TypeScript errors.

- [ ] 7. **Update subscribe page to fetch live prices on mount**

      In `app/(auth)/subscribe/page.tsx`, add a state variable `livePlans: Record<string, {monthlyPrice: number; annualPrice: number}> | null` initialized to `null`. In the existing `loadUpi` `useEffect`, after fetching `/api/subscription`, also fetch `/api/plans`. On success, set `livePlans` from `json.data.plans` keyed by `planId`. On failure, leave `livePlans` as `null` (silent fallback to static).

      In the plan card render where `const price = billingCycle === "monthly" ? p.monthlyPrice : p.annualPrice` is computed, replace with:
      ```ts
      const liveP = livePlans?.[pid];
      const price = billingCycle === "monthly"
        ? (liveP?.monthlyPrice ?? p.monthlyPrice)
        : (liveP?.annualPrice ?? p.annualPrice);
      ```
      Do the same for `baseAmount` in the payment amount display (the line `const baseAmount = billingCycle === "monthly" ? plan.monthlyPrice : plan.annualPrice`).

      Do not change any other logic, layout, or styling.

      **Files**: `app/(auth)/subscribe/page.tsx`
      **Verify**: `npm run build` — zero TypeScript errors.

- [ ] 8. **Create Super Admin Plans page at `app/(super-admin)/super-admin/plans/page.tsx`**

      `"use client"` component. On mount, fetch `/api/super-admin/plans` and populate a local state `plans: PlanRow[]` where `PlanRow = { planId, name, monthlyPrice, annualPrice, features }`.

      Layout and style: match the existing payments page pattern — `useState`-driven fetch, loading skeleton (same `animate-pulse` pattern), error state. Page header with `font-heading font-700 text-xl text-slate-900` title "Plan Pricing & Features" and subtitle in `font-mono text-xs text-slate-500`.

      For each plan, render a card (`bg-white border border-slate-200 rounded p-5`):
      - Plan name as `font-heading font-700 text-sm` header with the badge if present
      - Two `<input type="number">` fields for `monthlyPrice` and `annualPrice`, styled `h-9 px-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-slate-400 w-full`; labels above in `text-[11px] font-mono uppercase text-slate-500`
      - A grid of toggle rows for the 11 feature flags. Each row: feature label (human-readable, derived from camelCase key) on the left, a `<button>` toggle on the right that shows green-on/grey-off state using `bg-emerald-500` / `bg-slate-200` with an inner white circle (CSS transition). No third-party toggle library.
      - A "Save Changes" button per card: `px-4 py-2 text-xs font-heading font-700 bg-slate-800 hover:bg-slate-700 text-white rounded`. On click, `PUT /api/super-admin/plans` with `{ planId, monthlyPrice, annualPrice, features }`. Show per-card saving/success/error state inline below the button.

      Human-readable feature label map (derive once as a constant at module top):
      ```ts
      const FEATURE_LABELS: Record<string, string> = {
        examsAndResults: "Exams & Results",
        studyMaterials: "Study Materials",
        announcements: "Announcements",
        reports: "Reports",
        whatsAppAlerts: "WhatsApp Alerts (1-click)",
        whatsAppQueue: "WhatsApp Bulk Queue",
        idCardGenerator: "ID Card Generator",
        customLogoOnReceipts: "Custom Logo on Receipts",
        excelExport: "Excel / CSV Export",
        advancedAnalytics: "Advanced Analytics",
        multipleStaffLogins: "Multiple Staff Logins",
      };
      ```

      **Files**: `app/(super-admin)/super-admin/plans/page.tsx` (create new)
      **Verify**: `npm run build` — zero TypeScript errors.

- [ ] 9. **Add "Plan Pricing" nav item to `SuperAdminLayoutClient.tsx`**

      Import `PiListChecks` from `react-icons/pi` (already `PiCurrencyInr` is imported, add `PiListChecks`). Add to `navItems` array:
      ```ts
      { label: "Plan Pricing", href: "/super-admin/plans", icon: PiListChecks },
      ```
      Insert it after the "Payments & Discounts" entry (position 2 in the array) so the navigation order is logical.

      **Files**: `app/(super-admin)/SuperAdminLayoutClient.tsx`
      **Verify**: `npm run build` — zero TypeScript errors. Navigate to `/super-admin` in the browser and confirm "Plan Pricing" appears in the top nav bar.

---

## Dependency order

Items 1 and 2 are independent of each other but both must land before item 6 (which replaces the old price constant). Item 3 must land before items 4, 5, and 6 (they all import `PlanConfigModel`). Items 4, 5, 7, 8, 9 are independent of each other once item 3 is done. Item 6 depends on items 3 and 2.

Safe execution order: **1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9**
