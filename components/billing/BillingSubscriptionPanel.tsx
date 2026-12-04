"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  PiCheck,
  PiCopy,
  PiDeviceMobile,
  PiQrCode,
  PiShieldCheck,
  PiSpinner,
  PiClock,
  PiXCircle,
  PiCheckCircle,
  PiArrowSquareOut,
} from "react-icons/pi";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { openCashfreePopupCheckout } from "@/lib/cashfree-sdk";

interface PlanConfig {
  id: "starter" | "growth" | "enterprise";
  name: string;
  desc: string;
  monthly: number;
  annual: number;
  studentLimit: string;
  features: string[];
}

const PLANS: PlanConfig[] = [
  {
    id: "starter",
    name: "Starter",
    desc: "Single-teacher batches & home tutors",
    monthly: 50,
    annual: 500,
    studentLimit: "Up to 75 students",
    features: [
      "Up to 75 Active Students",
      "1 Owner Admin Login",
      "Up to 3 Batches",
      "Manual Attendance & Fee Collection",
      "Standard PDF Receipts",
      "150 MB Notes Storage",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    desc: "Established coaching institutes & academies",
    monthly: 70,
    annual: 700,
    studentLimit: "Up to 250 students",
    features: [
      "Up to 250 Active Students",
      "Up to 5 Staff/Teacher Logins",
      "Up to 10 Batches",
      "1-Click WhatsApp Parent Alerts (wa.me)",
      "Auto Fee Dues & Defaulters List",
      "2 GB Study Material Storage",
    ],
  },
  {
    id: "enterprise",
    name: "Pro Enterprise",
    desc: "Competitive exam institutes & high-volume coaching",
    monthly: 100,
    annual: 1000,
    studentLimit: "Unlimited students",
    features: [
      "Unlimited Students & Batches",
      "Unlimited Staff & Faculty Logins",
      "Printable Student ID Card Generator (QR Code)",
      "Institute Logo on Header & Receipts",
      "Bulk WhatsApp Queue & Custom Templates",
      "1-Click Excel / CSV Data Backup & Export",
      "Advanced Revenue & Dropout Analytics",
      "10 GB Cloud Storage",
    ],
  },
];

export function BillingSubscriptionPanel() {
  const [loading, setLoading] = useState(true);
  const [subData, setSubData] = useState<any>(null);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");
  const [selectedPlan, setSelectedPlan] = useState<"starter" | "growth" | "enterprise">("growth");

  // Discount code state
  const [discountCodeInput, setDiscountCodeInput] = useState("");
  const [verifyingDiscount, setVerifyingDiscount] = useState(false);
  const [discountResult, setDiscountResult] = useState<any>(null);
  const [discountError, setDiscountError] = useState<string | null>(null);

  // UTR submission state
  const [utrNumber, setUtrNumber] = useState("");
  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [utrSuccessMsg, setUtrSuccessMsg] = useState<string | null>(null);
  const [utrErrorMsg, setUtrErrorMsg] = useState<string | null>(null);

  // Copy feedback
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Cashfree Checkout state
  const { refresh } = useAuth();
  const [payingCashfree, setPayingCashfree] = useState(false);
  const [cashfreeStatusMsg, setCashfreeStatusMsg] = useState<string | null>(null);
  const [cashfreeErrorMsg, setCashfreeErrorMsg] = useState<string | null>(null);

  const fetchSubscription = useCallback(async () => {
    try {
      const res = await fetch("/api/subscription", { credentials: "include" });
      const json = await res.json();
      if (res.ok && json.success) {
        setSubData(json.data);
      }
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, []);

  const verifyCashfreeOrder = useCallback(async (orderId: string) => {
    try {
      setPayingCashfree(true);
      setCashfreeErrorMsg(null);
      const res = await fetch("/api/subscription/cashfree/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ orderId }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data?.paid) {
        setCashfreeStatusMsg("Payment verified! Your plan is now active.");
        await Promise.all([fetchSubscription(), refresh()]);
      } else {
        setCashfreeErrorMsg(json?.data?.message || json?.error?.message || "Payment was not completed.");
      }
    } catch {
      setCashfreeErrorMsg("Could not verify payment status. Please try again.");
    } finally {
      setPayingCashfree(false);
    }
  }, [fetchSubscription, refresh]);

  useEffect(() => {
    fetchSubscription();
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const cfOrderId = params.get("cf_order_id");
      if (cfOrderId) {
        void verifyCashfreeOrder(cfOrderId);
      }
    }
  }, [fetchSubscription, verifyCashfreeOrder]);

  // Current active pricing calculation
  const planInfo = PLANS.find((p) => p.id === selectedPlan) || PLANS[1];
  const basePrice = billingCycle === "annual" ? planInfo.annual : planInfo.monthly;

  // Recalculate or clear discount when plan or billing cycle changes
  useEffect(() => {
    if (discountResult) {
      setDiscountResult(null);
      setDiscountError(null);
    }
  }, [selectedPlan, billingCycle]);

  // Verify Discount Code
  async function handleVerifyDiscount() {
    const code = discountCodeInput.trim();
    if (!code) {
      setDiscountError("Please enter a code to verify.");
      return;
    }

    setVerifyingDiscount(true);
    setDiscountError(null);
    setDiscountResult(null);

    try {
      const res = await fetch("/api/subscription/verify-discount", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code, planAmount: basePrice }),
      });
      const json = await res.json();
      if (
        res.ok &&
        json.success &&
        json.data?.valid &&
        typeof json.data?.discountAmount === "number" &&
        typeof json.data?.finalAmount === "number"
      ) {
        setDiscountResult(json.data);
      } else {
        setDiscountError(json.error?.message || "Invalid or expired discount code.");
      }
    } catch {
      setDiscountError("Network error while verifying discount code.");
    } finally {
      setVerifyingDiscount(false);
    }
  }

  function handleRemoveDiscount() {
    setDiscountCodeInput("");
    setDiscountResult(null);
    setDiscountError(null);
  }

  // Final Payable Calculation
  const discountAmount =
    discountResult && Number.isFinite(discountResult.discountAmount)
      ? discountResult.discountAmount
      : 0;
  const finalPayable = Math.max(1, basePrice - discountAmount);

  // UPI Config
  const upiId = subData?.upiConfig?.upiId || "expecto@upi";
  const payeeName = subData?.upiConfig?.payeeName || "Expecto EduCRM";
  const transactionNote = `${subData?.institute?.slug || "Institute"}_${planInfo.name}_${billingCycle}`;

  // Direct Mobile UPI Intent URL
  const upiIntentUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${finalPayable}&cu=INR&tn=${encodeURIComponent(transactionNote)}`;
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(upiIntentUrl)}`;

  function handleCopyUpi() {
    navigator.clipboard.writeText(upiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  }

  async function handlePayWithCashfree() {
    setPayingCashfree(true);
    setCashfreeErrorMsg(null);
    setCashfreeStatusMsg(null);
    try {
      const res = await fetch("/api/subscription/cashfree/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          planId: selectedPlan,
          billingCycle,
          discountCode: discountResult ? discountResult.code : undefined,
          source: "settings",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data?.paymentSessionId) {
        setCashfreeErrorMsg(json?.error?.message || "Could not initiate Cashfree payment.");
        setPayingCashfree(false);
        return;
      }

      const { orderId, paymentSessionId, environment } = json.data;
      const result = await openCashfreePopupCheckout({
        paymentSessionId,
        mode: environment === "production" ? "production" : "sandbox",
      });

      if (result?.error) {
        setCashfreeErrorMsg(result.error.message || "Payment cancelled or failed.");
        setPayingCashfree(false);
        return;
      }

      await verifyCashfreeOrder(orderId);
    } catch (err: any) {
      setCashfreeErrorMsg(err?.message || "Failed to launch Cashfree checkout.");
      setPayingCashfree(false);
    }
  }

  // Submit UTR Payment Proof
  async function handleSubmitUtr(e: React.FormEvent) {
    e.preventDefault();
    if (!utrNumber.trim() || utrNumber.trim().length < 6) {
      setUtrErrorMsg("Please enter a valid 12-digit UTR or Reference ID from your UPI app.");
      return;
    }

    setSubmittingUtr(true);
    setUtrErrorMsg(null);
    setUtrSuccessMsg(null);

    try {
      const res = await fetch("/api/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          planId: selectedPlan,
          billingCycle,
          utrNumber: utrNumber.trim(),
          discountCode: discountResult ? discountResult.code : undefined,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setUtrSuccessMsg("Payment submitted successfully. Our team will verify and activate your plan within 1-2 hours.");
        setUtrNumber("");
        fetchSubscription();
      } else {
        setUtrErrorMsg(json.error?.message || "Could not submit payment. Please try again.");
      }
    } catch {
      setUtrErrorMsg("A network error occurred. Please check your connection.");
    } finally {
      setSubmittingUtr(false);
    }
  }

  if (loading) {
    return (
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8 text-center">
        <PiSpinner size={20} className="animate-spin text-[var(--color-ink-muted)] mx-auto mb-2" />
        <p className="text-xs text-[var(--color-ink-muted)] font-mono">Loading subscription and billing information…</p>
      </div>
    );
  }

  const currentStatus = subData?.institute?.subscriptionStatus || "trial";
  const currentPlan = subData?.institute?.subscriptionPlan || "free_trial";
  const expiresAt = subData?.institute?.subscriptionExpiresAt
    ? new Date(subData.institute.subscriptionExpiresAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  return (
    <div className="space-y-6">
      {/* ── Section 1: Current Account Status ── */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-mono uppercase tracking-wider text-[var(--color-ink-muted)]">Current Plan</span>
              <span
                className={cn(
                  "px-2 py-0.5 rounded-[var(--radius-sm)] text-[11px] font-mono uppercase font-semibold border",
                  currentStatus === "active"
                    ? "bg-[var(--color-success-light)] text-[var(--color-success)] border-[var(--color-success)]"
                    : currentStatus === "expired"
                    ? "bg-[var(--color-danger-light)] text-[var(--color-danger)] border-[var(--color-danger)]"
                    : "bg-[var(--color-canvas)] text-[var(--color-ink-secondary)] border-[var(--color-hairline-strong)]"
                )}
              >
                {currentStatus === "active" ? "Active" : currentStatus === "expired" ? "Expired" : "Trial"}
              </span>
            </div>
            <h3 className="font-heading font-700 text-xl text-[var(--color-ink)] capitalize">
              {currentPlan.replace("_", " ")}
            </h3>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              {expiresAt ? `Valid till ${expiresAt}` : "14-day initial workspace evaluation period"}
            </p>
          </div>

          <div className="text-left sm:text-right border-t sm:border-t-0 pt-3 sm:pt-0 border-[var(--color-hairline)]">
            <p className="text-xs text-[var(--color-ink-muted)] font-mono">Platform Tier</p>
            <p className="font-heading font-600 text-sm text-[var(--color-ink)]">Direct UPI Subscription</p>
            <p className="text-[11px] text-[var(--color-ink-muted)]">Zero Gateway Commission</p>
          </div>
        </div>
      </div>

      {/* ── Section 2: Plan Selection ── */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--color-hairline)] pb-4">
          <div>
            <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">Select Subscription Plan</h3>
            <p className="text-xs text-[var(--color-ink-muted)]">Choose capacity and duration for your coaching institute</p>
          </div>

          {/* Billing Cycle Toggle */}
          <div className="inline-flex items-center bg-[var(--color-canvas)] p-1 rounded-[var(--radius-sm)] border border-[var(--color-hairline)] text-xs font-medium">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={cn(
                "px-3 py-1 rounded-[var(--radius-sm)] transition-all",
                billingCycle === "monthly" ? "bg-[var(--color-surface)] text-[var(--color-ink)] shadow-sm font-semibold" : "text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]"
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("annual")}
              className={cn(
                "px-3 py-1 rounded-[var(--radius-sm)] transition-all flex items-center gap-1.5",
                billingCycle === "annual" ? "bg-[var(--color-surface)] text-[var(--color-ink)] shadow-sm font-semibold" : "text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]"
              )}
            >
              <span>Annual</span>
              <span className="text-[10px] font-mono text-[var(--color-success)] font-semibold">Save 20%</span>
            </button>
          </div>
        </div>

        {/* Plan Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {PLANS.map((plan) => {
            const isSelected = selectedPlan === plan.id;
            const price = billingCycle === "annual" ? plan.annual : plan.monthly;

            return (
              <div
                key={plan.id}
                onClick={() => setSelectedPlan(plan.id)}
                className={cn(
                  "border rounded-[var(--radius-md)] p-4 cursor-pointer transition-all flex flex-col justify-between",
                  isSelected
                    ? "border-[var(--color-primary)] bg-[var(--color-primary-light)] ring-1 ring-[var(--color-primary)]"
                    : "border-[var(--color-hairline)] bg-[var(--color-surface)] hover:border-[var(--color-hairline-strong)] hover:shadow-sm"
                )}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-heading font-700 text-base text-[var(--color-ink)]">{plan.name}</span>
                    <input
                      type="radio"
                      name="plan"
                      checked={isSelected}
                      onChange={() => setSelectedPlan(plan.id)}
                      className="text-[var(--color-primary)] focus:ring-0"
                    />
                  </div>
                  <p className="text-xs text-[var(--color-ink-muted)] min-h-[32px]">{plan.desc}</p>

                  <div className="mt-3 mb-3 pb-3 border-b border-[var(--color-hairline)]">
                    <div className="flex items-baseline gap-1">
                      <span className="font-mono text-2xl font-bold text-[var(--color-ink)]">₹{price.toLocaleString("en-IN")}</span>
                      <span className="text-xs text-[var(--color-ink-muted)] font-mono">/{billingCycle === "annual" ? "year" : "month"}</span>
                    </div>
                    <span className="text-[11px] font-mono text-[var(--color-primary)] font-medium block mt-0.5">
                      {plan.studentLimit}
                    </span>
                  </div>

                  <ul className="space-y-1.5 text-xs text-[var(--color-ink-secondary)]">
                    {plan.features.map((f, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <PiCheck size={14} className="text-[var(--color-success)] flex-shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Section 3: Discount Code & Direct UPI Payment ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Discount Code & Payment Summary */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded p-5 space-y-4">
          <div>
            <h4 className="font-heading font-700 text-sm text-slate-900 mb-1">Order Summary & Discount</h4>
            <p className="text-xs text-slate-500">Apply an official coupon or voucher code before paying</p>
          </div>

          {/* Discount Input & Verify Button */}
          <div>
            <label className="block text-xs font-mono text-slate-600 mb-1">Discount / Voucher Code</label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. WELCOME20, DIWALI50"
                value={discountCodeInput}
                onChange={(e) => {
                  setDiscountCodeInput(e.target.value.toUpperCase());
                  if (discountError) setDiscountError(null);
                }}
                disabled={!!discountResult}
                className="flex-1 h-9 px-3 text-xs font-mono uppercase bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-blue-600 disabled:bg-slate-50"
              />
              {discountResult ? (
                <button
                  type="button"
                  onClick={handleRemoveDiscount}
                  className="px-3 h-9 text-xs font-heading font-600 text-red-600 hover:text-red-700 border border-red-200 rounded hover:bg-red-50 transition-colors"
                >
                  Remove
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleVerifyDiscount}
                  disabled={verifyingDiscount || !discountCodeInput.trim()}
                  className="px-4 h-9 text-xs font-heading font-600 bg-slate-900 text-white rounded hover:bg-slate-800 disabled:opacity-50 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {verifyingDiscount ? (
                    <>
                      <PiSpinner size={13} className="animate-spin" />
                      Verifying…
                    </>
                  ) : (
                    "Verify Code"
                  )}
                </button>
              )}
            </div>

            {/* Verification Feedback */}
            {discountResult && (
              <div className="mt-2 p-2 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-medium">
                  <PiCheckCircle size={15} className="text-emerald-600" />
                  Code <strong className="font-mono">{discountResult.code}</strong> applied ({discountResult.message})
                </span>
                <span className="font-mono font-bold">-₹{discountResult.discountAmount}</span>
              </div>
            )}

            {discountError && (
              <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700 flex items-center gap-1.5">
                <PiXCircle size={15} className="text-red-600 flex-shrink-0" />
                <span>{discountError}</span>
              </div>
            )}
          </div>

          {/* Pricing Calculation Breakdown */}
          <div className="border-t border-slate-100 pt-3 space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>{planInfo.name} Plan ({billingCycle})</span>
              <span className="font-mono">₹{basePrice.toLocaleString("en-IN")}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Discount Applied</span>
                <span className="font-mono">-₹{discountAmount.toLocaleString("en-IN")}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-900 font-heading font-700 text-sm pt-2 border-t border-slate-100">
              <span>Total Payable Amount</span>
              <span className="font-mono text-base text-blue-700">₹{finalPayable.toLocaleString("en-IN")}</span>
            </div>
          </div>

          {/* Cashfree Instant Checkout + Mobile Direct UPI Intent Button */}
          <div className="pt-2 space-y-2.5">
            {subData?.cashfreeEnabled && (
              <>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={handlePayWithCashfree}
                  disabled={payingCashfree}
                  icon={payingCashfree ? <PiSpinner size={15} className="animate-spin" /> : <PiShieldCheck size={16} />}
                  className="w-full"
                >
                  {payingCashfree
                    ? "Processing Cashfree Payment…"
                    : `Pay ₹${finalPayable.toLocaleString("en-IN")} Instantly (Cashfree)`}
                </Button>
                {cashfreeStatusMsg && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-1.5">
                    <PiCheckCircle size={15} className="text-emerald-600 flex-shrink-0" />
                    <span>{cashfreeStatusMsg}</span>
                  </div>
                )}
                {cashfreeErrorMsg && (
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-1.5">
                    <PiXCircle size={15} className="text-red-600 flex-shrink-0" />
                    <span>{cashfreeErrorMsg}</span>
                  </div>
                )}
              </>
            )}

            <a
              href={upiIntentUrl}
              className="w-full h-10 px-4 rounded-xl bg-black/[0.045] hover:bg-black/[0.08] text-[var(--color-ink)] font-heading font-600 text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <PiDeviceMobile size={16} />
              <span>Pay ₹{finalPayable.toLocaleString("en-IN")} via UPI App (Manual UTR)</span>
            </a>
            <p className="text-[11px] text-slate-400 text-center">
              {subData?.cashfreeEnabled
                ? "Use Cashfree above for instant 2-second activation without entering UTR."
                : "Tap above if on mobile to launch your UPI app with pre-filled amount."}
            </p>
          </div>
        </div>

        {/* Right: Desktop QR & Manual UPI Transfer Details */}
        <div className="lg:col-span-6 apple-card p-5 flex flex-col justify-between">
          <div>
            <h4 className="font-heading font-700 text-[15px] text-[var(--color-ink)] mb-1">UPI Transfer / Scan QR</h4>
            <p className="text-xs text-[var(--color-ink-muted)]">Scan from any UPI app or transfer directly to our UPI ID</p>

            <div className="mt-5 flex flex-col items-center gap-4">
              {/* Full QR Code Container */}
              <div className="w-44 h-44 border border-black/[0.07] rounded-2xl p-3 bg-white flex items-center justify-center shadow-[0_4px_16px_rgba(0,0,0,0.05)]">
                <img
                  src={qrCodeUrl}
                  alt="UPI QR Code"
                  className="w-full h-full object-contain"
                />
              </div>

              {/* Direct UPI Account Details below QR */}
              <div className="w-full bg-black/[0.025] border border-black/[0.05] rounded-2xl p-3.5 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[var(--color-ink-muted)] block text-[11px] font-500">Payee Name</span>
                    <span className="font-heading font-600 text-[13px] text-[var(--color-ink)]">{payeeName}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[var(--color-ink-muted)] block text-[11px] font-500">Exact Transfer Amount</span>
                    <span className="font-mono font-700 text-[15px] text-[#007AFF] tabular-nums">
                      ₹{finalPayable.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-black/[0.05]">
                  <span className="text-[var(--color-ink-muted)] block text-[11px] font-500 mb-1.5">Official UPI ID</span>
                  <div className="flex items-center justify-between gap-2 w-full bg-white border border-black/[0.07] rounded-[11px] pl-3 pr-1.5 py-1.5 shadow-2xs">
                    <code className="font-mono text-xs text-[var(--color-ink)] truncate min-w-0 select-all">
                      {upiId}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className={cn(
                        "flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[11px] font-heading font-600 flex-shrink-0 transition-all active:scale-95 cursor-pointer",
                        copiedUpi
                          ? "bg-[#34C759]/15 text-[#248A3D]"
                          : "bg-black/[0.04] text-[var(--color-ink-secondary)] hover:bg-[#007AFF] hover:text-white"
                      )}
                      title="Copy UPI ID"
                    >
                      {copiedUpi ? <PiCheck size={12} /> : <PiCopy size={12} />}
                      <span>{copiedUpi ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--color-hairline)] flex items-center gap-2 text-[11px] text-[var(--color-ink-muted)]">
            <PiShieldCheck size={16} className="text-[var(--color-ink-secondary)] flex-shrink-0" />
            <span>Direct bank-to-bank transfer. No third-party wallet deduction.</span>
          </div>
        </div>
      </div>

      {/* ── Section 4: UTR / Reference ID Submission ── */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5 space-y-4">
        <div>
          <h4 className="font-heading font-700 text-sm text-[var(--color-ink)] mb-1">Step 2: Submit UTR / Reference ID for Activation</h4>
          <p className="text-xs text-[var(--color-ink-muted)]">
            After completing the UPI transfer, enter the 12-digit UTR / Transaction Reference ID from your GPay, PhonePe, or Paytm receipt.
          </p>
        </div>

        <form onSubmit={handleSubmitUtr} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <input
                type="text"
                placeholder="Enter 12-digit UPI UTR / Reference Number (e.g. 426189012345)"
                value={utrNumber}
                onChange={(e) => {
                  setUtrNumber(e.target.value.replace(/[^a-zA-Z0-9]/g, ""));
                  if (utrErrorMsg) setUtrErrorMsg(null);
                }}
                maxLength={30}
                required
                className="w-full h-10 px-3 text-xs font-mono bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)] focus:shadow-[0_0_0_3px_var(--color-primary-light)] transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={submittingUtr || !utrNumber.trim()}
              className="h-10 px-5 text-xs font-heading font-600 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white rounded-[var(--radius-sm)] disabled:opacity-50 transition-all flex items-center justify-center gap-1.5 cursor-pointer flex-shrink-0 shadow-sm hover:scale-[1.02] active:scale-[0.98]"
            >
              {submittingUtr ? (
                <>
                  <PiSpinner size={14} className="animate-spin" />
                  Submitting…
                </>
              ) : (
                "Submit Payment Proof"
              )}
            </button>
          </div>

          {utrSuccessMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-start gap-2">
              <PiCheckCircle size={16} className="text-emerald-600 flex-shrink-0 mt-0.5" />
              <span>{utrSuccessMsg}</span>
            </div>
          )}

          {utrErrorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700 flex items-start gap-2">
              <PiXCircle size={16} className="text-red-600 flex-shrink-0 mt-0.5" />
              <span>{utrErrorMsg}</span>
            </div>
          )}
        </form>
      </div>

      {/* ── Section 5: Recent Payment Submissions History ── */}
      {subData?.recentPayments && subData.recentPayments.length > 0 && (
        <div className="bg-white border border-slate-200 rounded p-5 space-y-3">
          <h4 className="font-heading font-700 text-sm text-slate-900">Recent Payment Submissions</h4>

          <div className="border border-slate-200 rounded overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-mono uppercase text-[11px]">
                <tr>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5">Plan</th>
                  <th className="p-2.5">UTR / Ref ID</th>
                  <th className="p-2.5">Amount</th>
                  <th className="p-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subData.recentPayments.map((p: any) => (
                  <tr key={p.id} className="hover:bg-slate-50/50">
                    <td className="p-2.5 font-mono text-slate-500">
                      {new Date(p.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="p-2.5 capitalize font-medium text-slate-800">
                      {p.planId} ({p.billingCycle})
                    </td>
                    <td className="p-2.5 font-mono text-slate-600 select-all">{p.utrNumber}</td>
                    <td className="p-2.5 font-mono font-semibold text-slate-900">
                      ₹{p.finalAmount.toLocaleString("en-IN")}
                      {p.discountAmount > 0 && (
                        <span className="text-[10px] text-emerald-600 block font-normal font-sans">
                          (Saved ₹{p.discountAmount})
                        </span>
                      )}
                    </td>
                    <td className="p-2.5">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded text-[10px] font-mono uppercase font-semibold border",
                          p.status === "approved"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : p.status === "rejected"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        )}
                      >
                        {p.status === "approved"
                          ? "Approved ✓"
                          : p.status === "rejected"
                          ? "Rejected"
                          : "Under Review"}
                      </span>
                      {p.rejectionReason && (
                        <span className="text-[10px] text-red-600 block mt-0.5 max-w-xs truncate">
                          {p.rejectionReason}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
