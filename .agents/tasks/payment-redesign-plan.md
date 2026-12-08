# Payment Page Redesign — Implementation Plan

Target: `app/(auth)/subscribe/page.tsx` ONLY (one optional helper component in the same folder).
Build: `npm run build` (Next 16, React 19, TS strict). Verify with zero TS errors.
Leave all changes UNCOMMITTED in the working tree.

## Hard constraints (verbatim, non-negotiable)

- Do NOT modify Cashfree create-order/verify/webhook routes, the status polling endpoint, or the UTR submission API.
- Keep all existing handler functions — only change JSX/rendering plus the new effects.
- Only `app/(auth)/subscribe/page.tsx` may change (optionally a small helper component in the same area).
- `npm run build` must pass with zero TypeScript errors.
- Leave changes UNCOMMITTED in the working tree.

## Facts from code (grounding)

- `/api/subscription/status` (GET) returns `{ status: "pending" | "approved" | "rejected" | "none", subscriptionStatus, subscriptionExpiresAt, paymentId, planId, billingCycle, rejectionReason }` wrapped in the `withApiHandler` envelope: `{ success: true, data: {...} }`.
- The 8s polling loop already exists: it runs whenever `utrSuccessMsg` is truthy AND `user` exists. It redirects to `/dashboard` when `data.status === "approved" && data.subscriptionStatus === "active"`, and shows the rejection banner on `rejected`. Therefore the on-mount check and the "return from UPI app" check only need to SET `utrSuccessMsg` to trigger polling — no new polling logic.
- The existing `loadUpi()` mount effect already resumes polling for a pending payment via `recentPayments[0].status === "pending"`, but only from `/api/subscription`, not `/api/subscription/status`. The new dedicated status check replaces/augments that.
- UPI URI already built: `upiUri = upi://pay?pa=${upiConfig.upiId}&pn=${payeeName}&am=${finalAmount}&cu=INR&tn=${txnNote}` with `encodeURIComponent` per-param. QR: `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=8&data=${encodeURIComponent(upiUri)}`.
- `copiedUpi` copy-button pattern exists (`handleCopyUpi`). Reuse it.
- Step-1/Step-2 split already works via `?plan=X&cycle=Y`; nothing in Step 1 changes except nothing — this plan touches ONLY the Step-2 branch.
- The existing mount effect also handles `?cf_order_id=` return-URL verification. Keep untouched.

## New state variables (add to `SubscribePageInner`)

```
type PayMethod = "upi_app" | "qr" | "upi_id";
const [payMethod, setPayMethod] = useState<PayMethod>("upi_app");
const [upiAppLaunched, setUpiAppLaunched] = useState<string | null>(null); // app label, e.g. "Google Pay"
const [upiAppReturnMsg, setUpiAppReturnMsg] = useState<string | null>(null); // "Back already?..." message
const [manualUtrOpen, setManualUtrOpen] = useState(false);
const [statusChecked, setStatusChecked] = useState(false); // guards one-time on-mount status call
```

Existing states reused as-is: `utrSuccessMsg` (polling trigger), `pollStatus`, `utrNumber`, `submittingUtr`, `utrErrorMsg`, `rejectionReason`, `copiedUpi`, `appliedDiscount`, `finalAmount`, `upiConfig`.

## Deep-link URL formats (exact)

App-specific scheme prefixes; all other params identical to the existing generic `upiUri`:

- Google Pay: `tez://pay?pa=${upiConfig.upiId}&pn=${payeeName}&am=${finalAmount}&cu=INR&tn=${txnNote}` (each value `encodeURIComponent`-ed)
- PhonePe: `phonepe://pay?...` (same params)
- Paytm: `paytmmp://pay?...` (same params)
- BHIM / any UPI: `upi://pay?...` (same params — this is the existing `upiUri` string verbatim)

Build a helper (inside the component, plain function — no new API):

```ts
function buildAppUri(scheme: string) {
  const q = `pa=${encodeURIComponent(upiConfig.upiId)}&pn=${encodeURIComponent(upiConfig.payeeName)}` +
    `&am=${finalAmount}&cu=INR&tn=${encodeURIComponent(txnNote)}`;
  return `${scheme}?${q}`;
}
```

## Ordered implementation items

- [ ] 1. Add new state variables + `buildAppUri` helper + the payment-method app definitions.
      Add the five states above. Add a `const UPI_APPS = [...]` constant (outside the component) with 4 entries: `{ label: "Google Pay", scheme: "tez://pay", color: "#1A73E8", logo: "https://ssl.gstatic.com/ui/v1/wallet-chrome/pay_logo.png" }`, `{ label: "PhonePe", scheme: "phonepe://pay", color: "#5F259F", logo: use a CDN URL or leave img src empty to force fallback }`, `{ label: "Paytm", scheme: "paytmmp://pay", color: "#00BAF2", logo: "" }`, `{ label: "BHIM UPI", scheme: "upi://pay", color: "#095797", logo: "" }`. For logo images, prefer the `<img>` with `onError` inline handler that hides the img (set `style.display='none'`) and lets a styled fallback div (colored background + app initial) show underneath.
      Files: `app/(auth)/subscribe/page.tsx`
      Verify: `npm run build` — passes, no TS errors.

- [ ] 2. Add the on-mount status-check effect (item 1 of the request).
      New `useEffect` with deps `[hydrated, user]`, guarded by `statusChecked` (set it true on first run) and `!hydrated` early-return:
      ```
      useEffect(() => {
        if (!hydrated || !user || statusChecked) return;
        setStatusChecked(true);
        (async () => {
          try {
            const res = await fetch("/api/subscription/status");
            const json = await res.json();
            const data = json?.data;
            if (res.ok && json?.success && data) {
              if (data.status === "approved" && data.subscriptionStatus === "active") {
                await refresh();
                router.replace("/dashboard");
              } else if (data.status === "pending") {
                setUtrSuccessMsg("Payment submitted — verifying…");
              } else if (data.status === "rejected") {
                setRejectionReason(data.rejectionReason || null);
              }
              // none → show form normally; nothing to set
            }
          } catch { /* ignore, form shows normally */ }
        })();
      }, [hydrated, user, statusChecked]);
      ```
      Note: the existing `/api/subscription` loadUpi effect also sets `utrSuccessMsg` for pending payments — that's fine, both are idempotent. The "rejected" case here only stores the reason; the rejection banner renders when `pollStatus === "rejected"` after polling — since polling only runs with `utrSuccessMsg` set, also render the stored `rejectionReason` in a small red banner when `!utrSuccessMsg && rejectionReason` (add one conditional block near the top of the payment section).
      Files: `app/(auth)/subscribe/page.tsx`
      Verify: `npm run build` — passes. Manual: open `/subscribe?plan=growth&cycle=monthly` with an institute whose last payment is pending → "Payment submitted — verifying…" banner + pulsing polling indicator appear immediately on load.

- [ ] 3. Add sessionStorage persistence + visibility-based auto-detection (items 1 & 3 of the request).
      a) On any UPI app click (item 4's handler), write:
      `sessionStorage.setItem("upi_launched", JSON.stringify({ plan: selectedPlan, cycle: billingCycle, timestamp: Date.now() }))`.
      b) On mount (extend the effect from item 2, after the status fetch resolves): if `status === "pending"` OR `status === "none"`, read `upi_launched`; if present and `Date.now() - timestamp < 30 * 60 * 1000`, set `upiAppLaunched` to the stored app label (store the label in the payload too) so the "we'll detect it" banner + visibility listener are armed.
      c) Visibility effect:
      ```
      useEffect(() => {
        if (!upiAppLaunched || !user) return;
        async function checkNow() {
          if (document.visibilityState !== "visible") return;
          try {
            const res = await fetch("/api/subscription/status");
            const json = await res.json();
            const data = json?.data;
            if (res.ok && data && data.status === "approved" && data.subscriptionStatus === "active") {
              await refresh();
              router.replace("/dashboard");   // success → dashboard
              return;
            }
            // not approved yet → start/ensure 8s polling + nudge message
            setUtrSuccessMsg((prev) => prev ?? "Payment submitted — verifying…");
            setUpiAppReturnMsg("Back already? Your payment may still be processing. We're checking automatically…");
            setManualUtrOpen(true);
          } catch { /* retry on next visibility */ }
        }
        document.addEventListener("visibilitychange", checkNow);
        window.addEventListener("focus", checkNow);
        checkNow(); // in case user already returned before listener attached
        return () => {
          document.removeEventListener("visibilitychange", checkNow);
          window.removeEventListener("focus", checkNow);
        };
      }, [upiAppLaunched, user, refresh, router]);
      ```
      d) Clear on redirect: in the polling effect's approved branch (already calls `router.replace`) add `sessionStorage.removeItem("upi_launched")`; also clear in `goToPayment()` and `changePlan()` and on `logout` click. (Edit only the bodies of existing navigation handlers by adding the one removeItem line — allowed: rendering/handler-adjacent wiring, no logic change.)
      Files: `app/(auth)/subscribe/page.tsx`
      Verify: `npm run build` — passes. The page does NOT refresh/reload when returning from a UPI app (navigation is client-side; no `window.location` used anywhere in the new code).

- [ ] 4. Replace Section B's grid with the payment-method pill tabs + three tab panels (item 2 of the request).
      JSX structure for Section B (replaces the current "Two-column: Mobile 1-Click + Desktop QR" grid only; the section header changes to "Or pay via UPI (Manual)" under a separator line below the Cashfree card):

      ```
      <div>  // Section B card (keep outer div)
        <h2>Or Pay via UPI — Choose how</h2>   // only when cashfreeEnabled; else "Pay via UPI"
        {/* 3 pill tabs */}
        <div role="tablist" className="flex gap-2 ...">
          {(["upi_app","qr","upi_id"] as const).map(m => (
            <button role="tab" aria-selected={payMethod===m}
              onClick={() => setPayMethod(m)}
              className={cn("px-4 py-2 rounded-full text-xs font-heading font-700",
                payMethod===m ? "bg-[#1E40AF] text-white" : "bg-white text-[#475569] border border-[#CBD5E1]")}>
              {m === "upi_app" ? "UPI App" : m === "qr" ? "Scan QR" : "UPI ID"}
            </button>
          ))}
        </div>

        {/* UPI App tab */}
        {payMethod === "upi_app" && (
          <div>
            <p>Tap your UPI app — amount ₹{finalAmount} is pre-filled.</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {UPI_APPS.map(app => (
                <a href={buildAppUri(app.scheme)} onClick={() => handleLaunchUpiApp(app.label)} ...>
                  <LogoWithFallback ... />
                  {app.label}
                </a>
              ))}
            </div>
            {upiAppLaunched && (
              <div className="...blue banner...">
                Opened {upiAppLaunched}. Complete the payment there, then come back here — we'll detect it automatically.
              </div>
            )}
            {upiAppReturnMsg && (
              <div className="pulsing indicator banner">{upiAppReturnMsg}</div>
            )}
          </div>
        )}

        {/* QR tab */}
        {payMethod === "qr" && (
          <div className="flex flex-col items-center text-center">
            <div className="w-52 h-52 bg-white p-3 border rounded-2xl shadow">
              <img src={qrImageUrl} alt="UPI QR" className="w-full h-full object-contain" />
            </div>
            <p>Scan with Google Pay, PhonePe, Paytm, or CRED</p>
            <div>UPI ID: <span className="font-mono">{upiConfig.upiId}</span> [Copy button — reuse handleCopyUpi]</div>
            {/* NO auto-detection promises — caption only */}
          </div>
        )}

        {/* UPI ID tab */}
        {payMethod === "upi_id" && (
          <div className="text-center sm:text-left">
            <p className="font-mono text-xl font-800">{upiConfig.upiId}</p>
            <button onClick={handleCopyUpi}>Copy UPI ID</button>  // big, full-width on mobile
            <p>Open any UPI app → Send Money / Pay → paste this UPI ID → enter ₹{finalAmount}</p>
          </div>
        )}
      </div>
      ```

      `handleLaunchUpiApp(label: string)` (new, small): sets `upiAppLaunched = label`, `upiAppReturnMsg = null`, writes the sessionStorage payload from item 3a (include `app: label`). The `<a href>` itself triggers the OS app open; do NOT call `window.location` (keeps the page alive, satisfying the "no refresh when returning" requirement).

      `LogoWithFallback` — inline `<a>` child markup, not a separate file: `<img src={app.logo} alt="" onError={(e)=>{(e.target as HTMLImageElement).style.display="none"}} />` layered over a styled fallback div (background `app.color`, white bold initial `app.label[0]`, rounded). Use relative/absolute positioning inside a fixed-size box (e.g. `w-12 h-12`).

      Files: `app/(auth)/subscribe/page.tsx`
      Verify: `npm run build` — passes. Manual: switching tabs shows only that tab's content; QR never appears on the UPI App tab and vice versa.

- [ ] 5. Make the Manual UTR section collapsible, below all tabs (item 2, last part).
      Wrap the existing "UTR Sub-card — numbered steps" `<div>` in a toggle:
      - Summary row (always rendered): `<button onClick={() => setManualUtrOpen(o => !o)}>I've paid — Enter UTR to confirm</button>` with chevron icon, `aria-expanded={manualUtrOpen}`, default `manualUtrOpen = false`.
      - Body (steps list + existing `<form onSubmit={handleSubmitUtr}>` and all its banners) rendered only when `manualUtrOpen`. Move it OUT of the two-column grid so it sits below the tabs container. Do not alter `handleSubmitUtr`, the input's validation (`pattern="\d{12}"`), or any banner conditionals.
      - Also auto-open it when `upiAppReturnMsg` is set (item 3c already does `setManualUtrOpen(true)`).
      Files: `app/(auth)/subscribe/page.tsx`
      Verify: `npm run build` — passes. Manual: collapsed by default; clicking the summary expands the UTR form; submitting a 12-digit UTR still shows the pending-verification banner and starts the 8s poll.

- [ ] 6. Reorder sections: Cashfree first (labelled "Recommended — Instant Activation"), separator, then tabs, then discount code.
      - Keep the entire Cashfree card JSX and `handlePayWithCashfree` untouched; only change its heading text to include "Recommended — Instant Activation" (keep the existing emerald badge wording too) and ensure it is the first payment section (it already is).
      - Below the Cashfree card add a visual separator: a centered "Or pay via UPI (Manual)" divider line.
      - Move the discount code block so it renders AFTER the payment tabs container and BEFORE the manual-UTR collapsible, always visible. The discount form JSX and `handleVerifyDiscount` stay byte-identical — only its position in the JSX tree moves.
      - Keep the plan summary card at the very top and the free-trial block at the very bottom unchanged.
      Files: `app/(auth)/subscribe/page.tsx`
      Verify: `npm run build` — passes. Manual: with `cashfreeEnabled=true`, order is Plan summary → Cashfree (Recommended) → divider → tabs → discount code → collapsible UTR → trial link.

- [ ] 7. Final verification pass.
      Run `npm run build` from the repo root; confirm exit 0 with no TypeScript errors. Run `npx eslint "app/(auth)/subscribe/page.tsx"` if eslint is configured (devDependency present) and fix any new warnings. Confirm `git status` shows the modified file UNCOMMITTED. Double-check no other file changed: `git diff --name-only` lists only `app/(auth)/subscribe/page.tsx` (plus optional nothing else).

## useEffect wiring order (final assembly, for reference)

1. (existing) mount effect: `loadUpi()` + `refresh()` + `?cf_order_id=` check — untouched.
2. (existing) auth gate: `!user → /login` — untouched.
3. (new) on-mount status check — runs once when `hydrated && user`; may redirect, arm polling, or load `upi_launched` from sessionStorage.
4. (existing) 8s polling effect keyed on `utrSuccessMsg && user` — untouched; the new effects only set `utrSuccessMsg` to activate it.
5. (new) visibility/focus effect keyed on `upiAppLaunched` — immediate status call + polling nudge.
6. (existing) discount-clear on plan/cycle change — untouched.

## Edge cases to preserve

- Low-end device page reload while in a UPI app: sessionStorage `upi_launched` (< 30 min) + on-mount status check re-arm detection; user stays on `/subscribe?plan=…` (status query params survive reload), NOT on a fresh landing page.
- Approved via Cashfree webhook while user is away: on-mount status check sees `approved` + `active` → straight to dashboard.
- Rejected while away: `rejectionReason` banner + form shown normally; "Choose a different way to pay" reset button pattern reused.
- `status === "none"` and no `upi_launched`: plain form, no banners.
