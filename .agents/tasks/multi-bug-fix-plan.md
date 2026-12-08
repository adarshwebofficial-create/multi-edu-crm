# Implementation Plan — Multi-Bug Fix (7 bugs across 3 FEATs)

> **Build / verify command:** `npm run build` from the workspace root.  
> No automated test suite exists. Build success (exit 0, no TS errors) is the verification gate.

---

## FEAT-001 — Attendance defaults + photo, Faculty filter

- [ ] 1. **Fix attendance default status (service layer)**  
  In `lib/server/attendance-service.ts`, inside `getAttendanceByDate()`, change the `enrolledStudents` map so unsaved records get `null` instead of `"present"`:

  ```ts
  // Before (line ~56):
  status: saved ? saved.status : "present",

  // After:
  status: saved ? saved.status : null,
  ```

  In the same map, add the missing `studentPhotoUrl` field (the batch populate already fetches `photoUrl`):

  ```ts
  studentPhotoUrl: s.photoUrl || null,
  ```

  Also fix the stats aggregation below — `presentCount` / `absentCount` / `lateCount` currently increments for every record. After the status default becomes null, the stats must skip nulls:

  ```ts
  enrolledStudents.forEach(s => {
    if (s.status === "present") presentCount++;
    else if (s.status === "absent") absentCount++;
    else if (s.status === "late") lateCount++;
    // null: intentionally not counted
  });
  ```

  Files: `lib/server/attendance-service.ts`  
  Verify: `npm run build` — no TS errors.

- [ ] 2. **Fix attendance UI for null default + save filtering**  
  In `app/(dashboard)/attendance/page.tsx`:

  a. Change `type AttStatus = "present" | "absent" | "late"` to `type AttStatus = "present" | "absent" | "late" | null`.

  b. In `StudentAttendanceRow`, the `status: AttStatus` field already accepts the new union after step (a).

  c. Fix stats display — exclude null from the percentage denominator:
  ```ts
  const present = records.filter((r) => r.status === "present").length;
  const absent  = records.filter((r) => r.status === "absent").length;
  const late    = records.filter((r) => r.status === "late").length;
  const marked  = records.filter((r) => r.status !== null).length;
  const attPct  = marked > 0 ? Math.round(((present + late) / marked) * 100) : 0;
  ```

  d. In `handleSave()`, filter out null-status records before POSTing:
  ```ts
  records: records
    .filter((r) => r.status !== null)
    .map((r) => ({ studentId: r.studentId, status: r.status!, remarks: r.remarks })),
  ```

  e. The status buttons' `isActive` check (`r.status === st`) already correctly shows no active state when status is null — no change needed there.

  Files: `app/(dashboard)/attendance/page.tsx`  
  Verify: `npm run build` — no TS errors (especially on `r.status!` and the filter).

- [ ] 3. **Fix Faculty & Staff page showing students**  
  In `lib/server/faculty-service.ts`, inside `listFaculty()`, add a role exclusion to the `MembershipModel.find()` query:

  ```ts
  // Before:
  const memberships = await MembershipModel.find({
    instituteId,
    status: "active",
  })

  // After:
  const memberships = await MembershipModel.find({
    instituteId,
    status: "active",
    role: { $nin: ["student"] },
  })
  ```

  Files: `lib/server/faculty-service.ts`  
  Verify: `npm run build` — exits 0.

---

## FEAT-002 — Navbar branding + fees receipt improvements + portal receipt

- [ ] 4. **Remove plan gate on institute logo in Topbar**  
  In `components/shared/Topbar.tsx`, find the branch/institute badge block. The logo is currently gated behind `hasPlanFeature(..., "customLogoOnReceipts")`. Remove that gate:

  ```tsx
  // Before:
  {user?.instituteLogo &&
  hasPlanFeature(
    user?.subscriptionPlan, user?.subscriptionStatus,
    user?.subscriptionExpiresAt, "customLogoOnReceipts"
  ) ? (
    <img ... />
  ) : (
    <span>...<PiBuildings /></span>
  )}

  // After:
  {user?.instituteLogo ? (
    <img
      src={user.instituteLogo}
      alt={user.instituteName || "Institute Logo"}
      className="w-5 h-5 rounded-md object-contain flex-shrink-0 border border-black/[0.06]"
    />
  ) : (
    <span className="w-5 h-5 rounded-md bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center flex-shrink-0">
      <PiBuildings size={13} />
    </span>
  )}
  ```

  Files: `components/shared/Topbar.tsx`  
  Verify: `npm run build` — exits 0.

- [ ] 5. **Replace hardcoded 'Main' badge with plan-aware badge in Topbar**  
  In `components/shared/Topbar.tsx`, before the `return` statement in the `Topbar` component, compute badge label and colors:

  ```ts
  const planBadge = (() => {
    const plan = user?.subscriptionPlan;
    const status = user?.subscriptionStatus;
    if (status === "trial" || !plan || plan === "free_trial")
      return { label: "Trial", bg: "bg-amber-100", text: "text-amber-700" };
    if (plan === "starter")
      return { label: "Starter", bg: "bg-blue-100", text: "text-blue-700" };
    if (plan === "growth")
      return { label: "Growth", bg: "bg-emerald-100", text: "text-emerald-700" };
    if (plan === "enterprise")
      return { label: "Pro", bg: "bg-purple-100", text: "text-purple-700" };
    return { label: "Trial", bg: "bg-amber-100", text: "text-amber-700" };
  })();
  ```

  Replace the hardcoded `<span>Main</span>` badge:

  ```tsx
  // Before:
  <span className="text-[9.5px] font-mono font-600 uppercase px-1.5 py-0.5 bg-[#007AFF]/10 text-[#007AFF] rounded-md">
    Main
  </span>

  // After:
  <span className={`text-[9.5px] font-mono font-600 uppercase px-1.5 py-0.5 rounded-md ${planBadge.bg} ${planBadge.text}`}>
    {planBadge.label}
  </span>
  ```

  Files: `components/shared/Topbar.tsx`  
  Verify: `npm run build` — exits 0.

- [ ] 6. **Receipt modal — institute branding, modern styling, remove Print button**  
  In `app/(dashboard)/fees/page.tsx`, find the `{viewReceipt && (...)}` receipt modal block.

  a. In the modal header section (the `div` with class `p-6 border-b ... text-center`), replace the hardcoded institute name with dynamic branding:

  ```tsx
  // Before the h2, add:
  {user?.instituteLogo && (
    <img
      src={user.instituteLogo}
      alt={user?.instituteName || "Institute"}
      className="w-12 h-12 mx-auto mb-3 rounded-xl object-contain border border-[var(--color-hairline)]"
    />
  )}
  // Change the h2:
  <h2 className="font-heading font-700 text-lg text-[var(--color-ink)]">
    {user?.instituteName || "Institute"}
  </h2>
  ```

  b. Add a colored top accent to the modal header:  
  Add `border-t-4 border-[var(--color-gold)]` to the header div's className.

  c. In the modal footer `div` (the button row with Print + Download + Close), **remove the Print button entirely**. Keep only the Download button and Close button.

  Files: `app/(dashboard)/fees/page.tsx`  
  Verify: `npm run build` — exits 0.

- [ ] 7. **Downloaded receipt HTML — add institute branding, no buttons**  
  In `app/(dashboard)/fees/page.tsx`, inside the Download button's `onClick` handler, the `receiptHtml` template string is built inline. Update it:

  a. In the `.header` div of the HTML template, add institute logo before the `<h1>`:
  ```js
  ${receipt.institute.logoUrl
    ? `<img src="${receipt.institute.logoUrl}" style="width:48px;height:48px;object-fit:contain;margin:0 auto 8px;display:block;border-radius:8px;border:1px solid #e5e7eb;" />`
    : ""}
  ```

  b. Add a top border accent to `body` CSS: change `body{...}` to `body{font-family:'Segoe UI',sans-serif;padding:40px;color:#1a1a1a;border-top:4px solid #1e40af;}`.

  c. Confirm no `<button>` or `<input>` elements exist in the HTML template — the current template already has none. No change needed here beyond (a) and (b).

  Files: `app/(dashboard)/fees/page.tsx`  
  Verify: `npm run build` — exits 0.

- [ ] 8. **Portal service — include institute info in getPortalFees response**  
  In `lib/server/portal-service.ts`, in `getPortalFees()`:

  a. Add import for `InstituteModel` if not already imported (check the existing import at top — `InstituteModel` is not currently imported in this file):
  ```ts
  import { StudentModel, BatchModel, AttendanceModel, StudentFeeModel, ExamModel, InstituteModel } from "./models";
  ```

  b. After fetching `ledger`, fetch the institute:
  ```ts
  const institute = await InstituteModel.findById(ctx.institute._id).lean().exec();
  ```

  c. Add `institute` to the returned object:
  ```ts
  institute: {
    name: (institute as any)?.name || "",
    logoUrl: (institute as any)?.logoUrl || "",
  },
  ```

  Files: `lib/server/portal-service.ts`  
  Verify: `npm run build` — exits 0.

- [ ] 9. **Student portal fees page — add payment history with receipt download**  
  In `app/(portal)/portal/fees/page.tsx`, add a Payment History section below the installment table.

  a. The API already returns a `payments` array and now also returns `institute` (from step 8). Access: `fees.payments` and `fees.institute`.

  b. Add after the installments table block:
  ```tsx
  {fees.payments && fees.payments.length > 0 && (
    <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--color-hairline)]">
        <h3 className="font-heading font-600 text-sm text-[var(--color-ink)]">Payment History</h3>
      </div>
      <div className="divide-y divide-[var(--color-hairline)]">
        {fees.payments.map((p: any) => (
          <div key={p.receiptNumber} className="px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <p className="font-mono text-xs font-600 text-[var(--color-ink)]">{p.receiptNumber}</p>
              <p className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">
                {new Date(p.paidDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                {" · "}{p.paymentMode?.toUpperCase()}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono font-600 text-sm text-[var(--color-success)]">
                ₹{p.amount.toLocaleString("en-IN")}
              </span>
              <button
                onClick={() => {
                  const html = `<html><head><style>
                    body{font-family:'Segoe UI',sans-serif;padding:40px;color:#1a1a1a;border-top:4px solid #1e40af}
                    .header{text-align:center;border-bottom:2px solid #1e40af;padding-bottom:16px;margin-bottom:20px}
                    .header h1{font-size:20px;color:#1e40af;margin:0}
                    .row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #e5e7eb;font-size:12px}
                    .row .label{color:#666}.row .value{font-weight:600}
                    .total{text-align:center;background:#f0fdf4;padding:12px;border-radius:6px;margin:16px 0;border:1px solid #bbf7d0}
                    .total .amount{font-size:24px;font-weight:700;color:#16a34a}
                    .footer{text-align:center;font-size:10px;color:#999;margin-top:20px;border-top:1px solid #e5e7eb;padding-top:12px}
                    @media print{body{padding:20px}}
                  </style></head><body>
                    <div class="header">
                      ${fees.institute?.logoUrl ? `<img src="${fees.institute.logoUrl}" style="width:48px;height:48px;object-fit:contain;margin:0 auto 8px;display:block;border-radius:8px;" />` : ""}
                      <h1>${fees.institute?.name || "Institute"}</h1>
                      <p style="font-size:11px;color:#666;margin:4px 0 0">Official Fee Payment Receipt</p>
                    </div>
                    <div style="text-align:center;margin:12px 0">
                      <span style="background:#f1f5f9;padding:4px 12px;border-radius:4px;font-family:monospace;font-size:12px;color:#1e40af;border:1px solid #e2e8f0">${p.receiptNumber}</span>
                    </div>
                    <div class="row"><span class="label">Date</span><span class="value">${new Date(p.paidDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span></div>
                    <div class="row"><span class="label">Payment Mode</span><span class="value">${(p.paymentMode || "").toUpperCase()}</span></div>
                    <div class="total">
                      <p style="margin:0;font-size:12px;color:#166534">Amount Paid</p>
                      <div class="amount">₹${p.amount.toLocaleString("en-IN")}</div>
                    </div>
                    <div class="footer">This is a computer-generated receipt. Generated: ${new Date().toLocaleString("en-IN")}</div>
                  </body></html>`;
                  const blob = new Blob([html], { type: "text/html" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `receipt-${p.receiptNumber}.html`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="text-xs font-heading font-600 px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--color-hairline)] text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] hover:border-[var(--color-hairline-strong)] transition-all"
              >
                Download Receipt
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )}
  ```

  Files: `app/(portal)/portal/fees/page.tsx`  
  Verify: `npm run build` — exits 0.

---

## FEAT-003 — Transfer button crash + follow-up creation failure

- [ ] 10. **Fix Transfer modal batch data fetching**  
  In `app/(dashboard)/students/[id]/page.tsx`, find `openTransferModal()`. It currently does:
  ```ts
  if (data.success) setAvailableBatches(data.data || []);
  ```
  The `/api/batches` endpoint returns paginated data as `{ data: { data: [...], pagination: {...} } }`. Fix:
  ```ts
  if (data.success) setAvailableBatches(data.data?.data || data.data || []);
  ```

  Files: `app/(dashboard)/students/[id]/page.tsx`  
  Verify: `npm run build` — exits 0.

- [ ] 11. **Verify/add Transfer modal JSX**  
  In `app/(dashboard)/students/[id]/page.tsx`, search for `showTransferModal &&` in the JSX. If the modal block already exists and is complete (has CustomSelect, transferReason input, handleTransfer call), no change needed. If missing or incomplete, add the full modal after the Dropout/Rejoin modals near the bottom of the JSX:

  ```tsx
  {showTransferModal && (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={() => { setShowTransferModal(false); setTransferError(null); }} />
      <div className="relative z-10 bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] w-full max-w-[440px] shadow-2xl p-6 space-y-4">
        <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">Transfer to Another Batch</h3>
        {transferError && (
          <div className="text-xs text-[var(--color-danger)] bg-[rgba(179,67,45,0.08)] border border-[var(--color-danger)] rounded p-2">
            {transferError}
          </div>
        )}
        <div>
          <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Select Batch *</label>
          <CustomSelect
            value={transferBatchId}
            onChange={setTransferBatchId}
            options={availableBatches.map((b: any) => ({ value: b.id, label: `${b.name} (${b.course || ""})` }))}
          />
        </div>
        <div>
          <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Reason (optional)</label>
          <input
            value={transferReason}
            onChange={(e) => setTransferReason(e.target.value)}
            placeholder="e.g. Batch timing conflict"
            className="w-full h-9 px-3 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none"
          />
        </div>
        <div className="flex gap-2 pt-2 border-t border-[var(--color-hairline)]">
          <Button variant="primary" size="md" className="flex-1" onClick={handleTransfer} disabled={!transferBatchId || transferSaving}>
            {transferSaving ? "Transferring..." : "Confirm Transfer"}
          </Button>
          <Button variant="ghost" size="md" onClick={() => { setShowTransferModal(false); setTransferError(null); }}>Cancel</Button>
        </div>
      </div>
    </div>
  )}
  ```

  Ensure `CustomSelect` is imported at the top. It is used elsewhere in the file — confirm the import exists: `import { CustomSelect } from "@/components/ui/custom-select";`. Add if missing.

  Files: `app/(dashboard)/students/[id]/page.tsx`  
  Verify: `npm run build` — exits 0.

- [ ] 12. **Fix follow-up validation — make leadId/studentId optional**  
  In `lib/server/validation.ts`, find `followupCreateSchema`. Remove the `.refine()` call at the end:

  ```ts
  // Before:
  export const followupCreateSchema = z.object({
    leadId: ...,
    studentId: ...,
    type: ...,
    subject: ...,
    description: ...,
    scheduledAt: ...,
    assignedTo: ...,
  }).refine((data) => data.leadId || data.studentId, {
    message: "Either leadId or studentId is required.",
  });

  // After: simply remove the .refine(...) chained call. The object schema stays the same.
  export const followupCreateSchema = z.object({
    leadId: ...,
    studentId: ...,
    type: ...,
    subject: ...,
    description: ...,
    scheduledAt: ...,
    assignedTo: ...,
  });
  ```

  Files: `lib/server/validation.ts`  
  Verify: `npm run build` — exits 0.

- [ ] 13. **Fix follow-up UI — show creation errors**  
  In `app/(dashboard)/followups/page.tsx`:

  a. Add error state: `const [createError, setCreateError] = useState<string | null>(null);`

  b. In `handleCreate()`, after `const data = await res.json()`, add:
  ```ts
  if (!data.success) {
    setCreateError(data.error?.message || "Failed to create follow-up. Please try again.");
    return;
  }
  ```

  c. In the success path, clear the error: before `setShowForm(false)`, add `setCreateError(null);`.

  d. In the modal form, before the button row, add:
  ```tsx
  {createError && (
    <p className="text-xs text-[var(--color-danger)] bg-[rgba(179,67,45,0.08)] border border-[var(--color-danger)] rounded p-2">
      {createError}
    </p>
  )}
  ```

  e. When closing the modal (`setShowForm(false)` in the Cancel button and backdrop), also clear: `setCreateError(null);` and reset form.

  Files: `app/(dashboard)/followups/page.tsx`  
  Verify: `npm run build` — exits 0.

---

## Final verification

- [ ] 14. **Full build check**  
  After all items above are complete, run a clean build from the workspace root:  
  ```
  cd c:\Users\Adarsh\Desktop\agency\multi-edu-crm\expecto-edu-crm && npm run build
  ```
  Build must exit with code 0 and no TypeScript errors. Fix any type errors before committing.

---

## Decision notes

- **Transfer crash root cause:** The existing openTransferModal code fetches `/api/batches` and uses `data.data` directly, but the batches API returns paginated results as `data.data.data`. No new route needed — just fix the data accessor.
- **Follow-up refine removal:** Making both leadId/studentId optional is the right product call. Staff need to create general follow-up reminders not tied to any specific lead or student. The refine was overly restrictive.
- **Logo gate removal:** The logo is institute identity, not a "feature" — gating it behind enterprise customLogoOnReceipts was confusing. The plan feature `customLogoOnReceipts` retains its meaning for auto-stamping receipts (a separate check can be added later), but the navbar badge is unrelated to that feature.
- **Portal receipt:** A new API endpoint is not needed. The portal fees API already returns all payment data. We generate the receipt HTML client-side, which is simpler and avoids a new authenticated route.
