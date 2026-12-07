"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { SUBSCRIPTION_PLANS, PlanId, BillingCycle } from "@/lib/plans";
import { openCashfreePopupCheckout } from "@/lib/cashfree-sdk";
import {
  PiCheck,
  PiQrCode,
  PiDeviceMobile,
  PiCopy,
  PiCheckCircle,
  PiXCircle,
  PiSpinner,
  PiShieldCheck,
  PiArrowRight,
  PiSignOut,
  PiArrowSquareOut,
  PiSparkle,
  PiBuildings,
  PiX,
  PiWarningCircle,
} from "react-icons/pi";

export default function SubscribePage() {
  const router = useRouter();
  const { user, hydrated, loading: authLoading, refresh, logout } = useAuth();

  const [selectedPlan, setSelectedPlan] = useState<PlanId>("growth");
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [livePlans, setLivePlans] = useState<Record<string, { monthlyPrice: number; annualPrice: number }> | null>(null);

  // Payment states
  const [upiConfig, setUpiConfig] = useState<{ upiId: string; payeeName: string; notePrefix: string }>({
    upiId: "expecto@upi",
    payeeName: "Expecto EduCRM",
    notePrefix: "ExpectoCRM",
  });
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [discountCodeInput, setDiscountCodeInput] = useState("");
  const [appliedDiscount, setAppliedDiscount] = useState<{
    code: string;
    type: "percent" | "flat";
    value: number;
    discountAmount: number;
    finalAmount: number;
  } | null>(null);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [discountError, setDiscountError] = useState<string | null>(null);

  // UTR submission states
  const [utrNumber, setUtrNumber] = useState("");
  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [utrSuccessMsg, setUtrSuccessMsg] = useState<string | null>(null);
  const [utrErrorMsg, setUtrErrorMsg] = useState<string | null>(null);
  const [activatingTrial, setActivatingTrial] = useState(false);
  const [cashfreeEnabled, setCashfreeEnabled] = useState(false);
  const [payingCashfree, setPayingCashfree] = useState(false);
  const [cashfreeStatusMsg, setCashfreeStatusMsg] = useState<string | null>(null);
  const [cashfreeErrorMsg, setCashfreeErrorMsg] = useState<string | null>(null);

  // Verify a Cashfree order (after popup closes or return_url redirect)
  async function verifyCashfreeOrder(orderId: string) {
    try {
      setPayingCashfree(true);
      setCashfreeErrorMsg(null);
      const res = await fetch("/api/subscription/cashfree/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data?.paid) {
        setCashfreeStatusMsg("Payment verified! Your plan is now active. Redirecting to dashboard…");
        await refresh();
        setTimeout(() => {
          router.replace("/dashboard");
        }, 1200);
      } else {
        setCashfreeErrorMsg(json?.data?.message || json?.error?.message || "Payment was not completed.");
      }
    } catch {
      setCashfreeErrorMsg("Could not verify payment status. Please try again.");
    } finally {
      setPayingCashfree(false);
    }
  }

  // Fetch UPI/Cashfree config + resync session + check return_url ?cf_order_id=
  useEffect(() => {
    async function loadUpi() {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        const res = await fetch("/api/subscription", { signal: controller.signal });
        clearTimeout(timeout);
        const json = await res.json();
        if (json.success && json.data?.upiConfig) {
          setUpiConfig(json.data.upiConfig);
        }
        if (json.success && json.data?.cashfreeEnabled) {
          setCashfreeEnabled(true);
        }
      } catch {
        // use default
      }
      try {
        const controller2 = new AbortController();
        const timeout2 = setTimeout(() => controller2.abort(), 8000);
        const plansRes = await fetch("/api/plans", { signal: controller2.signal });
        clearTimeout(timeout2);
        const plansJson = await plansRes.json();
        if (plansRes.ok && plansJson.success && plansJson.data?.plans) {
          const map: Record<string, { monthlyPrice: number; annualPrice: number }> = {};
          for (const p of plansJson.data.plans) {
            map[p.planId] = { monthlyPrice: p.monthlyPrice, annualPrice: p.annualPrice };
          }
          setLivePlans(map);
        }
      } catch {
        // silent fallback — livePlans stays null
      }
    }
    loadUpi();
    void refresh();

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const cfOrderId = params.get("cf_order_id");
      if (cfOrderId) {
        void verifyCashfreeOrder(cfOrderId);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Unauthenticated → login. Staff/portal roles never belong here.
  useEffect(() => {
    if (!hydrated || authLoading) return;
    if (!user) {
      router.replace("/login");
    }
  }, [hydrated, authLoading, user, router]);

  const plan = SUBSCRIPTION_PLANS[selectedPlan];
  const baseAmount = billingCycle === "monthly"
    ? (livePlans?.[selectedPlan]?.monthlyPrice ?? plan.monthlyPrice)
    : (livePlans?.[selectedPlan]?.annualPrice ?? plan.annualPrice);
  const finalAmount =
    appliedDiscount && Number.isFinite(appliedDiscount.finalAmount)
      ? appliedDiscount.finalAmount
      : baseAmount;

  // Clear applied discount when plan or billing cycle changes
  useEffect(() => {
    setAppliedDiscount(null);
    setDiscountError(null);
  }, [selectedPlan, billingCycle]);

  // Generate UPI payment URI
  const txnNote = `${upiConfig.notePrefix}-${user?.instituteSlug || "COACHING"}-${selectedPlan}`;
  const upiUri = `upi://pay?pa=${encodeURIComponent(upiConfig.upiId)}&pn=${encodeURIComponent(
    upiConfig.payeeName
  )}&am=${finalAmount}&cu=INR&tn=${encodeURIComponent(txnNote)}`;

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=8&data=${encodeURIComponent(
    upiUri
  )}`;

  function handleCopyUpi() {
    navigator.clipboard.writeText(upiConfig.upiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  }

  async function handleVerifyDiscount(e: React.FormEvent) {
    e.preventDefault();
    if (!discountCodeInput.trim()) return;

    setVerifyingCode(true);
    setDiscountError(null);
    try {
      const res = await fetch("/api/subscription/verify-discount", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: discountCodeInput.trim(),
          planAmount: baseAmount,          // ✅ API expects planAmount, not planId/billingCycle
        }),
      });
      const json = await res.json();
      if (
        res.ok &&
        json.success &&
        json.data?.valid &&
        typeof json.data?.discountAmount === "number" &&
        typeof json.data?.finalAmount === "number"
      ) {
        // API wraps response under json.data (withApiHandler envelope)
        const d = json.data;
        setAppliedDiscount({
          code: d.code,
          type: d.discountType === "percentage" ? "percent" : "flat",
          value: d.discountValue,
          discountAmount: d.discountAmount,
          finalAmount: d.finalAmount,
        });
        setDiscountError(null);
      } else {
        setAppliedDiscount(null);
        setDiscountError(json?.error?.message || "Invalid or expired discount code.");
      }
    } catch {
      setDiscountError("Could not verify discount code. Please try again.");
    } finally {
      setVerifyingCode(false);
    }
  }

  async function handlePayWithCashfree() {
    setPayingCashfree(true);
    setCashfreeErrorMsg(null);
    setCashfreeStatusMsg(null);
    try {
      const res = await fetch("/api/subscription/cashfree/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: selectedPlan,
          billingCycle,
          discountCode: appliedDiscount?.code,
          source: "subscribe",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data?.paymentSessionId) {
        setCashfreeErrorMsg(json?.error?.message || "Could not start Cashfree checkout.");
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

  async function handleSubmitUtr(e: React.FormEvent) {
    e.preventDefault();
    if (!utrNumber.trim()) return;

    setSubmittingUtr(true);
    setUtrSuccessMsg(null);
    setUtrErrorMsg(null);

    try {
      const res = await fetch("/api/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: selectedPlan,
          billingCycle,
          utrNumber: utrNumber.trim(),
          discountCode: appliedDiscount?.code,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setUtrSuccessMsg(
          "Payment proof submitted successfully! Your account will be activated by our team within 15–30 minutes."
        );
        setUtrNumber("");
        await refresh();
      } else {
        setUtrErrorMsg(json?.error?.message || "Could not submit UTR. Please check details.");
      }
    } catch {
      setUtrErrorMsg("A network error occurred while submitting payment proof.");
    } finally {
      setSubmittingUtr(false);
    }
  }

  async function handleStartFreeTrial() {
    setActivatingTrial(true);
    try {
      const res = await fetch("/api/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start_trial",
          planId: selectedPlan,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await refresh();
        router.push("/dashboard");
      } else {
        setUtrErrorMsg(json?.error?.message || "Could not activate free trial.");
      }
    } catch {
      setUtrErrorMsg("Network error. Please try again.");
    } finally {
      setActivatingTrial(false);
    }
  }

  if (!hydrated || authLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4">
        <div className="w-8 h-8 rounded-full border-2 border-[#1E40AF] border-t-transparent animate-spin mb-3" />
        <p className="font-heading font-600 text-xs text-[#475569]">Loading subscription setup…</p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col text-[#0F172A]">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E2E8F0] px-6 lg:px-12 h-16 flex items-center justify-between shadow-xs">
        <BrandLogo size="md" theme="light" />

        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1 bg-[#F8FAFC] rounded-md border border-[#E2E8F0] text-xs font-heading font-600 text-[#475569]">
            <PiBuildings size={14} className="text-[#1E40AF]" />
            <span className="text-[#0F172A] font-semibold">{user?.instituteName || "Workspace"}</span>
          </div>

          <div className="flex items-center gap-3 pl-3 border-l border-[#E2E8F0]">
            <button
              onClick={() => {
                logout();
                router.push("/login");
              }}
              title="Sign out"
              className="flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#0F172A] transition-colors"
            >
              <PiSignOut size={16} />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Title & Cycle Toggle */}
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-xs font-heading font-700 tracking-wider text-[#1E40AF] uppercase mb-1.5">
            Step 3 of 3 — Activate Your Workspace
          </p>
          <h1 className="font-heading font-800 text-2xl sm:text-3xl text-[#0F172A] tracking-tight">
            Choose Your Coaching Subscription Plan
          </h1>
          <p className="text-sm text-[#64748B] mt-2">
            Select the plan according to your student count. Direct UPI payments with zero payment gateway fees.
          </p>

          {/* Billing Cycle Switch */}
          <div className="inline-flex items-center p-1 bg-white border border-[#CBD5E1] rounded-xl mt-6 shadow-2xs">
            <button
              type="button"
              onClick={() => {
                setBillingCycle("monthly");
                setAppliedDiscount(null);
                setDiscountCodeInput("");
                setDiscountError(null);
              }}
              className={cn(
                "px-4 py-1.5 text-xs font-heading font-700 rounded-lg transition-all",
                billingCycle === "monthly"
                  ? "bg-[#1E40AF] text-white shadow-2xs"
                  : "text-[#475569] hover:text-[#0F172A]"
              )}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => {
                setBillingCycle("annual");
                setAppliedDiscount(null);
                setDiscountCodeInput("");
                setDiscountError(null);
              }}
              className={cn(
                "px-4 py-1.5 text-xs font-heading font-700 rounded-lg transition-all flex items-center gap-1.5",
                billingCycle === "annual"
                  ? "bg-[#1E40AF] text-white shadow-2xs"
                  : "text-[#475569] hover:text-[#0F172A]"
              )}
            >
              Annual Billing
              <span className="text-[10px] font-mono uppercase bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-bold">
                2 Months Free
              </span>
            </button>
          </div>
        </div>

        {/* 3 Plan Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
          {(["starter", "growth", "enterprise"] as PlanId[]).map((pid) => {
            const p = SUBSCRIPTION_PLANS[pid];
            const isSelected = selectedPlan === pid;
            const liveP = livePlans?.[pid];
            const price = billingCycle === "monthly"
              ? (liveP?.monthlyPrice ?? p.monthlyPrice)
              : (liveP?.annualPrice ?? p.annualPrice);

            return (
              <div
                key={pid}
                onClick={() => {
                  setSelectedPlan(pid);
                  setAppliedDiscount(null);
                  setDiscountCodeInput("");
                  setDiscountError(null);
                }}
                className={cn(
                  "relative bg-white rounded-2xl p-6 border transition-all cursor-pointer flex flex-col justify-between",
                  isSelected
                    ? "border-[#1E40AF] ring-2 ring-[#1E40AF] shadow-md"
                    : "border-[#CBD5E1] hover:border-[#94A3B8] shadow-xs"
                )}
              >
                {p.badge && (
                  <span
                    className={cn(
                      "absolute -top-3 left-6 px-3 py-0.5 rounded-full text-[10px] font-heading font-700 uppercase tracking-wide border shadow-2xs",
                      pid === "growth"
                        ? "bg-[#EFF6FF] text-[#1E40AF] border-[#1E40AF]"
                        : "bg-emerald-50 text-emerald-800 border-emerald-300"
                    )}
                  >
                    {p.badge}
                  </span>
                )}

                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading font-800 text-lg text-[#0F172A]">{p.name}</h3>
                    <div
                      className={cn(
                        "w-5 h-5 rounded-full border flex items-center justify-center transition-colors",
                        isSelected ? "border-[#1E40AF] bg-[#1E40AF] text-white" : "border-[#CBD5E1]"
                      )}
                    >
                      {isSelected && <PiCheck size={12} className="stroke-[3]" />}
                    </div>
                  </div>

                  <p className="text-xs text-[#64748B] mt-1">{p.tagline}</p>

                  <div className="mt-5 pb-5 border-b border-[#F1F5F9] flex items-baseline gap-1">
                    <span className="font-mono text-3xl font-800 text-[#0F172A]">₹{price}</span>
                    <span className="text-xs text-[#64748B]">/{billingCycle === "monthly" ? "month" : "year"}</span>
                  </div>

                  <div className="py-4 space-y-2.5">
                    <p className="text-xs font-heading font-700 text-[#475569] uppercase tracking-wide">Included Features:</p>
                    {p.highlights.map((h, i) => (
                      <div key={i} className="flex items-start gap-2.5 text-xs text-[#334155]">
                        <PiCheckCircle size={15} className="text-[#1E40AF] flex-shrink-0 mt-0.5" />
                        <span className="leading-snug">{h}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#F1F5F9]">
                  <button
                    type="button"
                    className={cn(
                      "w-full py-2.5 rounded-xl text-xs font-heading font-700 transition-colors flex items-center justify-center gap-1.5",
                      isSelected
                        ? "bg-[#1E40AF] text-white hover:bg-[#1E3A8A]"
                        : "bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]"
                    )}
                  >
                    {isSelected ? "Selected Plan" : "Choose " + p.name}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Payment & Activation Section */}
        <div className="bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-8 shadow-xs max-w-4xl mx-auto space-y-8">
          {cashfreeEnabled && (
            <div className="p-5 rounded-2xl bg-gradient-to-br from-[#007AFF]/[0.06] via-white to-[#34C759]/[0.05] border border-[#007AFF]/20 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#007AFF]/10 text-[#007AFF] text-[11px] font-heading font-600 mb-1.5">
                    <PiSparkle size={12} />
                    <span>Instant Activation (No UTR Needed)</span>
                  </span>
                  <h2 className="font-heading font-700 text-lg text-[#0F172A] tracking-tight">
                    Pay ₹{finalAmount} Instantly via Cashfree
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Scan Dynamic UPI QR, GPay, PhonePe, Paytm or Cards — plan activates automatically in 2 seconds.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  onClick={handlePayWithCashfree}
                  disabled={payingCashfree}
                  icon={payingCashfree ? <PiSpinner size={16} className="animate-spin" /> : <PiShieldCheck size={17} />}
                  className="flex-shrink-0"
                >
                  {payingCashfree ? "Processing…" : `Pay ₹${finalAmount} Now`}
                </Button>
              </div>
              {cashfreeStatusMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
                  <PiCheckCircle size={16} className="text-emerald-600 flex-shrink-0" />
                  <span>{cashfreeStatusMsg}</span>
                </div>
              )}
              {cashfreeErrorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                  <PiXCircle size={16} className="text-red-600 flex-shrink-0" />
                  <span>{cashfreeErrorMsg}</span>
                </div>
              )}
            </div>
          )}

          <div>
            <h2 className="font-heading font-800 text-xl text-[#0F172A] tracking-tight">
              {cashfreeEnabled ? "Or Pay via Direct UPI (Manual UTR)" : "Pay via Direct UPI (No Gateway Charges)"}
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              Pay ₹{finalAmount} directly via Google Pay, PhonePe, Paytm, or BHIM. Zero extra transaction fee.
            </p>
          </div>

          {/* Discount Code Section */}
          <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
            <label className="block text-xs font-heading font-700 uppercase tracking-wide text-[#475569] mb-1.5">
              Have a Referral / Discount Code?
            </label>
            <form onSubmit={handleVerifyDiscount} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Enter discount code (e.g. WELCOME50)"
                value={discountCodeInput}
                onChange={(e) => {
                  setDiscountCodeInput(e.target.value.toUpperCase());
                  // Clear applied discount when user edits the code
                  if (appliedDiscount) setAppliedDiscount(null);
                  if (discountError) setDiscountError(null);
                }}
                className="flex-1 h-10 px-3.5 text-xs font-mono uppercase bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1E40AF]"
              />
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={verifyingCode || !discountCodeInput.trim() || !!appliedDiscount}
                className="h-10 px-5 text-xs font-heading font-700 bg-white border-[#CBD5E1] hover:border-[#1E40AF]"
              >
                {verifyingCode ? <PiSpinner size={14} className="animate-spin" /> : "Verify Code"}
              </Button>
            </form>

            {/* Applied discount success banner */}
            {appliedDiscount && (
              <div className="mt-2.5 relative overflow-hidden rounded-xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50 via-white to-emerald-50/60 p-3.5 shadow-[0_1px_3px_rgba(16,185,129,0.08)] transition-all duration-300 hover:shadow-[0_4px_12px_rgba(16,185,129,0.12)]">
                {/* subtle decorative accent */}
                <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-emerald-400/10 blur-2xl" />
                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm">
                      <PiCheckCircle size={16} className="animate-[ping_1.5s_ease-in-out_infinite] opacity-0" />
                      <PiCheckCircle size={16} className="absolute" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-heading text-sm font-semibold text-emerald-900">
                        Code <span className="font-mono tracking-tight">{appliedDiscount.code}</span> applied
                      </p>
                      <p className="mt-0.5 text-xs text-emerald-700">
                        {appliedDiscount.type === "percent"
                          ? `${appliedDiscount.value}% off`
                          : `₹${appliedDiscount.value} flat off`}
                        {" · "}You save <strong className="font-semibold text-emerald-900">₹{appliedDiscount.discountAmount}</strong>
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1.5 rounded-md bg-emerald-100/70 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        Final amount: <span className="font-mono">₹{appliedDiscount.finalAmount}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedDiscount(null);
                      setDiscountCodeInput("");
                      setDiscountError(null);
                    }}
                    className="flex-shrink-0 rounded-md p-1 text-emerald-500 transition-colors hover:bg-emerald-100 hover:text-emerald-700"
                    title="Remove discount"
                    aria-label="Remove discount code"
                  >
                    <PiX size={15} />
                  </button>
                </div>
              </div>
            )}

            {/* Error message */}
            {discountError && (
              <div className="mt-2 flex items-center gap-1.5 text-xs text-[#DC2626] font-medium">
                <PiWarningCircle size={13} className="flex-shrink-0" />
                <span>{discountError}</span>
              </div>
            )}
          </div>

          {/* Dual Payment Options: Mobile 1-Click + Desktop QR */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            {/* Left: Mobile 1-Click Pay */}
            <div className="p-5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-4">
              <div className="flex items-center gap-2 font-heading font-700 text-sm text-[#0F172A]">
                <PiDeviceMobile size={18} className="text-[#1E40AF]" />
                <span>Mobile Users: 1-Click Pay</span>
              </div>
              <p className="text-xs text-[#64748B] leading-relaxed">
                If you are browsing on your mobile phone, click the button below to directly open Google Pay, PhonePe, or Paytm.
              </p>

              <a
                href={upiUri}
                className="group inline-flex items-center justify-center gap-2 w-full h-11 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-heading font-700 rounded-xl shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-float)] transition-all duration-200"
              >
                <span className="text-white">Pay ₹{finalAmount} via UPI App</span>
                <PiArrowSquareOut size={16} className="text-white transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>

              <div className="pt-3 border-t border-[#E2E8F0] text-xs">
                <span className="text-[#64748B]">Official UPI ID: </span>
                <span className="font-mono font-bold text-[#0F172A]">{upiConfig.upiId}</span>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="ml-2 text-[#1E40AF] hover:underline inline-flex items-center gap-1 font-heading font-600"
                >
                  <PiCopy size={13} />
                  {copiedUpi ? "Copied!" : "Copy ID"}
                </button>
              </div>
            </div>

            {/* Right: Desktop QR Code */}
            <div className="p-5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-col items-center text-center space-y-3">
              <div className="flex items-center gap-2 font-heading font-700 text-sm text-[#0F172A]">
                <PiQrCode size={18} className="text-[#1E40AF]" />
                <span>Desktop Users: Scan & Pay</span>
              </div>
              <div className="w-40 h-40 bg-white p-2 border border-[#CBD5E1] rounded-xl shadow-2xs flex items-center justify-center">
                <img src={qrImageUrl} alt="UPI QR Code" className="w-full h-full object-contain" />
              </div>
              <p className="text-[11px] text-[#64748B]">
                Scan with any UPI App (GPay, PhonePe, Paytm, CRED)
              </p>
            </div>
          </div>

          {/* Step 2: Submit UTR Number Form */}
          <div className="p-5 border border-[#CBD5E1] rounded-xl space-y-3 bg-white">
            <h3 className="font-heading font-700 text-sm text-[#0F172A]">
              Step 2: Enter 12-Digit UTR / Transaction Reference Number
            </h3>
            <p className="text-xs text-[#64748B]">
              After completing the UPI payment, copy the 12-digit UTR/Reference ID from your payment receipt and submit it below for immediate verification.
            </p>

            <form onSubmit={handleSubmitUtr} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  placeholder="e.g. 425619873412 (12-digit UTR number)"
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value.trim())}
                  className="flex-1 h-11 px-3.5 text-xs font-mono bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#1E40AF]"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={submittingUtr || !utrNumber.trim()}
                  className="h-11 px-6 text-xs font-heading font-700 bg-[#0F172A] hover:bg-[#1E293B] text-white"
                >
                  {submittingUtr ? <PiSpinner size={16} className="animate-spin" /> : "Submit Payment Proof"}
                </Button>
              </div>

              {utrSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2">
                  <PiCheckCircle size={16} className="text-emerald-600 flex-shrink-0 mt-0.5" />
                  <span>{utrSuccessMsg}</span>
                </div>
              )}
              {utrErrorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2">
                  <PiXCircle size={16} className="text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{utrErrorMsg}</span>
                </div>
              )}
            </form>
          </div>

          {/* Quick Trial Option */}
          <div className="pt-4 border-t border-[#F1F5F9] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
            <div>
              <p className="font-heading font-700 text-[#0F172A]">Want to explore first?</p>
              <p className="text-[#64748B]">Start with a 7-day full feature trial without paying today.</p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleStartFreeTrial}
              disabled={activatingTrial}
              className="text-xs font-heading font-700 border-[#CBD5E1] hover:border-[#1E40AF]"
              icon={activatingTrial ? <PiSpinner size={14} className="animate-spin" /> : <PiArrowRight size={14} />}
              iconPosition="right"
            >
              {activatingTrial ? "Activating Trial…" : "Start 7-Day Free Trial"}
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
