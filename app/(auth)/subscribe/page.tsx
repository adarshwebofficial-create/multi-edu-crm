"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SUBSCRIPTION_PLANS, PlanId, BillingCycle } from "@/lib/plans";
import { openCashfreePopupCheckout } from "@/lib/cashfree-sdk";
import {
  PiCheck,
  PiCopy,
  PiCheckCircle,
  PiXCircle,
  PiSpinner,
  PiShieldCheck,
  PiArrowRight,
  PiSignOut,
  PiBuildings,
  PiX,
  PiWarningCircle,
  PiArrowLeft,
  PiCaretDown,
  PiQrCode,
  PiDeviceMobile,
  PiArrowSquareOut,
} from "react-icons/pi";

const PAID_PLAN_IDS: PlanId[] = ["starter", "growth", "enterprise"];

// Local highlights for the trial card — plan.md item 1.1 (R7) requires
// "Tests + Announcements" and "150 MB storage" even though FREE_TRIAL_PLAN
// in lib/plans.ts does not include those strings. Do NOT edit lib/plans.ts.
const FREE_TRIAL_CARD_HIGHLIGHTS = [
  "Up to 15 Active Students",
  "1 Owner Admin Login",
  "1 Batch",
  "Tests + Announcements",
  "150 MB Study Material Storage",
];

type PayMethod = "upi_app" | "qr" | "upi_id";

const UPI_APPS = [
  { label: "Google Pay", scheme: "tez://pay", color: "#1A73E8" },
  { label: "PhonePe", scheme: "phonepe://pay", color: "#5F259F" },
  { label: "Paytm", scheme: "paytmmp://pay", color: "#00BAF2" },
  { label: "BHIM UPI", scheme: "upi://pay", color: "#095797" },
] as const;

function isPaidPlanId(value: string | null): value is PlanId {
  return !!value && (PAID_PLAN_IDS as string[]).includes(value);
}

function SubscribePageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, hydrated, loading: authLoading, refresh, logout } = useAuth();

  // Two-step flow: no ?plan param → Step 1 (plan selection), valid ?plan → Step 2 (payment).
  // State is initialized from URL params BEFORE first render so the QR / amounts
  // never flash a default plan/cycle (risk R2).
  const planParam = searchParams.get("plan");
  const cycleParam = searchParams.get("cycle");
  const isStep2 = isPaidPlanId(planParam);

  const [selectedPlan, setSelectedPlan] = useState<PlanId>(
    isPaidPlanId(planParam) ? planParam : "growth"
  );
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    cycleParam === "annual" ? "annual" : "monthly"
  );
  const [livePlans, setLivePlans] = useState<Record<string, { monthlyPrice: number; annualPrice: number }> | null>(null);
  const [trialUsed, setTrialUsed] = useState(false);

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
  // UTR approval polling (PART 2): tracks the async super-admin verification
  const [pollStatus, setPollStatus] = useState<"idle" | "pending" | "approved" | "rejected">("idle");
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [activatingTrial, setActivatingTrial] = useState(false);
  const [trialErrorMsg, setTrialErrorMsg] = useState<string | null>(null);
  const [cashfreeEnabled, setCashfreeEnabled] = useState(false);
  const [payingCashfree, setPayingCashfree] = useState(false);
  const [cashfreeStatusMsg, setCashfreeStatusMsg] = useState<string | null>(null);
  const [cashfreeErrorMsg, setCashfreeErrorMsg] = useState<string | null>(null);

  // New payment method state
  const [payMethod, setPayMethod] = useState<PayMethod>("upi_app");
  const [upiAppLaunched, setUpiAppLaunched] = useState<string | null>(null); // app label e.g. "Google Pay"
  const [upiAppReturnMsg, setUpiAppReturnMsg] = useState<string | null>(null);
  const [manualUtrOpen, setManualUtrOpen] = useState(false);
  const [statusChecked, setStatusChecked] = useState(false); // guards one-time on-mount status call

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
          sessionStorage.removeItem("upi_launched");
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
        // Trial-used detection: the institute already selected a plan (any payment
        // attempt) or moved past "trial" status → trial can no longer be claimed.
        if (json.success && json.data) {
          const status = json.data.institute?.subscriptionStatus;
          const payments = json.data.recentPayments;
          if ((Array.isArray(payments) && payments.length > 0) || (status && status !== "trial")) {
            setTrialUsed(true);
          }
          // A pending UTR payment exists (e.g. user reloaded the page) →
          // resume the verification polling loop.
          if (
            Array.isArray(payments) &&
            payments.length > 0 &&
            payments[0]?.status === "pending" &&
            status !== "active"
          ) {
            setUtrSuccessMsg(
              "Payment proof received! Our team is verifying your payment — you'll be notified here as soon as it's approved."
            );
          }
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

  // On-mount status check: once hydrated + user available, fetch current status
  // to redirect if already approved, arm polling if pending, or restore UPI app launch state.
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
            sessionStorage.removeItem("upi_launched");
            router.replace("/dashboard");
          } else if (data.status === "pending") {
            setUtrSuccessMsg((prev) => prev ?? "Payment submitted — verifying…");
            // Also restore upi_launched from sessionStorage if present and fresh
            if (typeof window !== "undefined") {
              try {
                const stored = sessionStorage.getItem("upi_launched");
                if (stored) {
                  const parsed = JSON.parse(stored);
                  if (
                    parsed?.timestamp &&
                    Date.now() - parsed.timestamp < 30 * 60 * 1000
                  ) {
                    setUpiAppLaunched(parsed.app ?? "UPI App");
                  }
                }
              } catch {
                // ignore corrupt sessionStorage entry
              }
            }
          } else if (data.status === "rejected") {
            setRejectionReason(data.rejectionReason || null);
          } else if (data.status === "none") {
            // Restore upi_launched if present and fresh (user might have been redirected back)
            if (typeof window !== "undefined") {
              try {
                const stored = sessionStorage.getItem("upi_launched");
                if (stored) {
                  const parsed = JSON.parse(stored);
                  if (
                    parsed?.timestamp &&
                    Date.now() - parsed.timestamp < 30 * 60 * 1000
                  ) {
                    setUpiAppLaunched(parsed.app ?? "UPI App");
                  }
                }
              } catch {
                // ignore corrupt sessionStorage entry
              }
            }
          }
        }
      } catch {
        // ignore, form shows normally
      }
    })();
  }, [hydrated, user, statusChecked, refresh, router]);

  // Visibility/focus listener: when user returns from UPI app, check status once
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
          sessionStorage.removeItem("upi_launched");
          router.replace("/dashboard");
          return;
        }
        // Not approved yet — start polling + show nudge
        setUtrSuccessMsg((prev) => prev ?? "Payment submitted — verifying…");
        setUpiAppReturnMsg(
          "Back already? Your payment may still be processing. We're checking automatically…"
        );
        setManualUtrOpen(true);
      } catch {
        // retry on next visibility change
      }
    }
    document.addEventListener("visibilitychange", checkNow);
    window.addEventListener("focus", checkNow);
    // Run immediately in case user already returned before listener attached
    checkNow();
    return () => {
      document.removeEventListener("visibilitychange", checkNow);
      window.removeEventListener("focus", checkNow);
    };
  }, [upiAppLaunched, user, refresh, router]);

  // ── UTR verification polling (PART 2, risk R3) ──
  // While a UTR submission is pending, poll /api/subscription/status every
  // 8s. Approved → success banner + session refresh + redirect to dashboard.
  // Rejected → red banner with the reason, polling stops, no redirect.
  useEffect(() => {
    if (!utrSuccessMsg || !user) return;
    setPollStatus("pending");

    let navigated = false;
    const interval = setInterval(async () => {
      if (navigated) return;
      try {
        const res = await fetch("/api/subscription/status");
        const json = await res.json();
        const data = json?.data;
        if (!res.ok || !json?.success || !data) return;

        if (data.status === "approved" && data.subscriptionStatus === "active") {
          clearInterval(interval);
          setPollStatus("approved");
          try {
            await refresh();
          } catch {
            // session refresh is best-effort; redirect still proceeds
          }
          setTimeout(() => {
            if (!navigated) {
              navigated = true;
              sessionStorage.removeItem("upi_launched");
              router.replace("/dashboard");
            }
          }, 2000);
        } else if (data.status === "rejected") {
          clearInterval(interval);
          setPollStatus("rejected");
          setRejectionReason(
            data.rejectionReason ||
              "Your UTR / transaction reference could not be verified in our bank statement."
          );
        }
      } catch {
        // network hiccup — keep polling, next tick will retry
      }
    }, 8000);

    return () => {
      navigated = true;
      clearInterval(interval);
    };
  }, [utrSuccessMsg, user]);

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

  function buildAppUri(scheme: string) {
    const q =
      `pa=${encodeURIComponent(upiConfig.upiId)}&pn=${encodeURIComponent(upiConfig.payeeName)}` +
      `&am=${finalAmount}&cu=INR&tn=${encodeURIComponent(txnNote)}`;
    return `${scheme}?${q}`;
  }

  function handleCopyUpi() {
    navigator.clipboard.writeText(upiConfig.upiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  }

  function handleLaunchUpiApp(appLabel: string) {
    setUpiAppLaunched(appLabel);
    setUpiAppReturnMsg(null);
    if (typeof window !== "undefined") {
      sessionStorage.setItem(
        "upi_launched",
        JSON.stringify({
          plan: selectedPlan,
          cycle: billingCycle,
          app: appLabel,
          timestamp: Date.now(),
        })
      );
    }
  }

  function goToPayment() {
    sessionStorage.removeItem("upi_launched");
    router.push(`/subscribe?plan=${selectedPlan}&cycle=${billingCycle}`);
  }

  function changePlan() {
    sessionStorage.removeItem("upi_launched");
    router.push("/subscribe");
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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to launch Cashfree checkout.";
      setCashfreeErrorMsg(msg);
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
    setTrialErrorMsg(null);
    try {
      const res = await fetch("/api/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start_trial" }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await refresh();
        router.push("/dashboard");
      } else {
        const msg: string = json?.error?.message || "Could not activate free trial.";
        if (msg.toLowerCase().includes("free trial")) {
          setTrialUsed(true);
        }
        setTrialErrorMsg(msg);
      }
    } catch {
      setTrialErrorMsg("Network error. Please try again.");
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
                sessionStorage.removeItem("upi_launched");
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
        {isStep2 ? (
          /* ================= STEP 2 — Payment ================= */
          <div className="max-w-4xl mx-auto space-y-6">
            {/* 1. Plan Summary Card */}
            <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-[10px] font-heading font-700 tracking-wider text-[#1E40AF] uppercase mb-1">
                    Step 2 of 2 — Payment
                  </p>
                  <h1 className="font-heading font-800 text-2xl text-[#0F172A] tracking-tight">
                    {plan.name} — ₹{baseAmount}
                    <span className="text-sm font-600 text-[#64748B]"> /{billingCycle === "monthly" ? "month" : "year"}</span>
                  </h1>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
                    {plan.highlights.slice(0, 3).map((h, i) => (
                      <span key={i} className="inline-flex items-center gap-1.5 text-xs text-[#334155]">
                        <PiCheckCircle size={13} className="text-[#1E40AF] flex-shrink-0" />
                        {h}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={changePlan}
                  className="self-start inline-flex items-center gap-1.5 text-xs font-heading font-700 text-[#1E40AF] hover:text-[#1E3A8A] transition-colors"
                >
                  <PiArrowLeft size={14} />
                  Change Plan
                </button>
              </div>
              {appliedDiscount && (
                <div className="mt-4 pt-3 border-t border-[var(--color-hairline)] text-xs text-emerald-700 font-600">
                  Code <span className="font-mono">{appliedDiscount.code}</span> applied — You save ₹{appliedDiscount.discountAmount} · Pay ₹{finalAmount}
                </div>
              )}
            </div>

            {/* 2. Cashfree Card — Recommended, Instant Activation */}
            {cashfreeEnabled && (
              <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-heading font-700 border border-emerald-200 mb-2">
                      <PiShieldCheck size={12} />
                      Recommended — Instant Activation — No UTR Needed
                    </span>
                    <h2 className="font-heading font-700 text-lg text-[#0F172A] tracking-tight">
                      Pay ₹{finalAmount} via Cashfree
                    </h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      UPI, Cards, Netbanking & Wallets — your plan activates automatically in seconds.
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
                  <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
                    <PiCheckCircle size={16} className="text-emerald-600 flex-shrink-0" />
                    <span>{cashfreeStatusMsg}</span>
                  </div>
                )}
                {cashfreeErrorMsg && (
                  <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                    <PiXCircle size={16} className="text-red-600 flex-shrink-0" />
                    <span>{cashfreeErrorMsg}</span>
                  </div>
                )}
              </div>
            )}

            {/* Divider */}
            <div className="relative flex items-center gap-3">
              <div className="flex-1 h-px bg-[#E2E8F0]" />
              <span className="text-[11px] font-heading font-600 text-[#94A3B8] uppercase tracking-wider whitespace-nowrap">
                or pay via UPI (Manual)
              </span>
              <div className="flex-1 h-px bg-[#E2E8F0]" />
            </div>

            {/* 3 & 4. UPI section card */}
            <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-6 space-y-5">
              <div>
                <h2 className="font-heading font-800 text-lg text-[#0F172A] tracking-tight">
                  {cashfreeEnabled ? "Pay via Direct UPI" : "Pay via Direct UPI (No Gateway Charges)"}
                </h2>
                <p className="text-xs text-[#64748B] mt-1">
                  Pay ₹{finalAmount} directly — zero extra transaction fee.
                </p>
              </div>

              {/* Rejection banner from on-mount status check (before polling starts) */}
              {!utrSuccessMsg && rejectionReason && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 space-y-2">
                  <div className="flex items-start gap-2">
                    <PiXCircle size={16} className="text-red-600 flex-shrink-0 mt-0.5" />
                    <span>
                      <strong className="font-heading font-700">Previous payment not verified.</strong>{" "}
                      {rejectionReason}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRejectionReason(null)}
                    className="inline-flex items-center gap-1.5 font-heading font-700 text-[#1E40AF] hover:text-[#1E3A8A] transition-colors"
                  >
                    <PiArrowLeft size={13} />
                    Try a different payment method
                  </button>
                </div>
              )}

              {/* Payment method pill tabs */}
              <div role="tablist" className="flex gap-2 flex-wrap">
                {(["upi_app", "qr", "upi_id"] as const).map((m) => (
                  <button
                    key={m}
                    role="tab"
                    aria-selected={payMethod === m}
                    type="button"
                    onClick={() => setPayMethod(m)}
                    className={cn(
                      "px-4 py-2 rounded-full text-xs font-heading font-700 transition-all border",
                      payMethod === m
                        ? "bg-[#1E40AF] text-white border-[#1E40AF] shadow-sm"
                        : "bg-white text-[#475569] border-[#CBD5E1] hover:border-[#94A3B8]"
                    )}
                  >
                    {m === "upi_app" ? (
                      <span className="flex items-center gap-1.5">
                        <PiDeviceMobile size={14} />
                        UPI App
                      </span>
                    ) : m === "qr" ? (
                      <span className="flex items-center gap-1.5">
                        <PiQrCode size={14} />
                        Scan QR
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5">
                        <PiCopy size={14} />
                        UPI ID
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {/* UPI App tab */}
              {payMethod === "upi_app" && (
                <div className="space-y-4">
                  <p className="text-xs text-[#64748B]">
                    Tap your UPI app — ₹{finalAmount} is pre-filled automatically.
                  </p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {UPI_APPS.map((app) => (
                      <a
                        key={app.label}
                        href={buildAppUri(app.scheme)}
                        onClick={() => handleLaunchUpiApp(app.label)}
                        className="flex flex-col items-center gap-2 p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl hover:border-[#94A3B8] hover:shadow-sm transition-all group text-center"
                      >
                        {/* Logo circle with colored background + initial fallback */}
                        <div
                          className="w-12 h-12 rounded-full flex items-center justify-center text-white font-heading font-800 text-lg shadow-sm"
                          style={{ backgroundColor: app.color }}
                        >
                          {app.label[0]}
                        </div>
                        <div>
                          <p className="text-xs font-heading font-700 text-[#0F172A] group-hover:text-[#1E40AF] transition-colors leading-tight">
                            {app.label}
                          </p>
                          <p className="text-[10px] text-[#64748B] mt-0.5">Pay ₹{finalAmount}</p>
                        </div>
                      </a>
                    ))}
                  </div>

                  {upiAppLaunched && !upiAppReturnMsg && (
                    <div className="p-3 bg-[#EFF6FF] border border-[#93C5FD] rounded-xl text-xs text-[#1E3A8A] flex items-start gap-2.5">
                      <PiArrowSquareOut size={15} className="text-[#1E40AF] flex-shrink-0 mt-0.5" />
                      <span>
                        <strong className="font-heading font-700">Opened {upiAppLaunched}.</strong>{" "}
                        Complete the payment there, then return here — we&apos;ll detect it automatically.
                      </span>
                    </div>
                  )}

                  {upiAppReturnMsg && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-start gap-2.5">
                      <span className="relative flex h-3.5 w-3.5 flex-shrink-0 mt-0.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-60" />
                        <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-amber-500" />
                      </span>
                      <span>{upiAppReturnMsg}</span>
                    </div>
                  )}
                </div>
              )}

              {/* QR tab */}
              {payMethod === "qr" && (
                <div className="flex flex-col items-center text-center space-y-4 py-2">
                  <div className="w-56 h-56 bg-white p-3 border border-[#CBD5E1] rounded-2xl shadow-sm flex items-center justify-center">
                    <img src={qrImageUrl} alt="UPI QR Code" className="w-full h-full object-contain" />
                  </div>
                  <p className="text-xs text-[#64748B]">
                    Scan with Google Pay, PhonePe, Paytm, or CRED
                  </p>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[#64748B]">UPI ID:</span>
                    <span className="font-mono font-bold text-[#0F172A]">{upiConfig.upiId}</span>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="inline-flex items-center gap-1 text-[#1E40AF] hover:underline font-heading font-600"
                    >
                      <PiCopy size={13} />
                      {copiedUpi ? "Copied!" : "Copy"}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#94A3B8] max-w-xs">
                    After scanning and completing the payment, use the &quot;I&apos;ve paid — Enter UTR&quot; section below to confirm.
                  </p>
                </div>
              )}

              {/* UPI ID tab */}
              {payMethod === "upi_id" && (
                <div className="space-y-4 py-2">
                  <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span className="font-mono text-xl font-800 text-[#0F172A] tracking-tight">
                      {upiConfig.upiId}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className={cn(
                        "inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg text-xs font-heading font-700 border transition-all",
                        copiedUpi
                          ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                          : "bg-white border-[#CBD5E1] text-[#1E40AF] hover:border-[#1E40AF]"
                      )}
                    >
                      {copiedUpi ? (
                        <>
                          <PiCheckCircle size={14} /> Copied!
                        </>
                      ) : (
                        <>
                          <PiCopy size={14} /> Copy UPI ID
                        </>
                      )}
                    </button>
                  </div>
                  <ol className="space-y-2 text-xs text-[#64748B]">
                    <li className="flex items-start gap-2.5">
                      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#1E40AF] text-white text-[10px] font-heading font-700 flex items-center justify-center">1</span>
                      <span>Open any UPI app — Google Pay, PhonePe, Paytm, BHIM, or CRED.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#1E40AF] text-white text-[10px] font-heading font-700 flex items-center justify-center">2</span>
                      <span>Tap &quot;Send Money&quot; or &quot;Pay&quot; and paste the UPI ID above.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#1E40AF] text-white text-[10px] font-heading font-700 flex items-center justify-center">3</span>
                      <span>Enter ₹{finalAmount} as the amount, then confirm with your UPI PIN.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#1E40AF] text-white text-[10px] font-heading font-700 flex items-center justify-center">4</span>
                      <span>Copy the 12-digit UTR from your payment receipt and submit it below.</span>
                    </li>
                  </ol>
                </div>
              )}

              {/* 5. Discount Code — always visible, below tabs */}
              <div className="pt-2 border-t border-[#F1F5F9]">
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
                    {verifyingCode ? <PiSpinner size={14} className="animate-spin" /> : "Apply"}
                  </Button>
                </form>

                {appliedDiscount && (
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                    <div className="flex items-start gap-2.5">
                      <PiCheckCircle size={16} className="text-emerald-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-heading font-700 text-emerald-900">
                          Code <span className="font-mono">{appliedDiscount.code}</span> applied
                        </p>
                        <p className="text-xs text-emerald-700 mt-0.5">
                          {appliedDiscount.type === "percent"
                            ? `${appliedDiscount.value}% off`
                            : `₹${appliedDiscount.value} flat off`}
                          {" · You save "}
                          <strong className="font-semibold text-emerald-900">₹{appliedDiscount.discountAmount}</strong>
                          {" · Final: "}
                          <span className="font-mono">₹{appliedDiscount.finalAmount}</span>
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
                )}

                {discountError && (
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-[#DC2626] font-medium">
                    <PiWarningCircle size={13} className="flex-shrink-0" />
                    <span>{discountError}</span>
                  </div>
                )}
              </div>

              {/* 6. Collapsible UTR section */}
              <div className="border border-[#CBD5E1] rounded-xl bg-white overflow-hidden">
                <button
                  type="button"
                  aria-expanded={manualUtrOpen}
                  onClick={() => setManualUtrOpen((o) => !o)}
                  className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors"
                >
                  <span className="font-heading font-700 text-sm text-[#0F172A]">
                    Already paid? Enter UTR to confirm
                  </span>
                  <PiCaretDown
                    size={16}
                    className={cn(
                      "text-[#64748B] transition-transform duration-200",
                      manualUtrOpen && "rotate-180"
                    )}
                  />
                </button>

                {manualUtrOpen && (
                  <div className="px-5 pb-5 space-y-4 border-t border-[#F1F5F9]">
                    <ol className="space-y-2 text-xs text-[#64748B] pt-4">
                      <li className="flex items-start gap-2.5">
                        <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#1E40AF] text-white text-[10px] font-heading font-700 flex items-center justify-center">1</span>
                        <span>Pay ₹{finalAmount} to the UPI ID or QR code above from any UPI app.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#1E40AF] text-white text-[10px] font-heading font-700 flex items-center justify-center">2</span>
                        <span>Copy the 12-digit UTR / Reference ID from your payment receipt.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#1E40AF] text-white text-[10px] font-heading font-700 flex items-center justify-center">3</span>
                        <span>Submit it below — our team verifies within 15–30 minutes and your plan activates.</span>
                      </li>
                    </ol>

                    <form onSubmit={handleSubmitUtr} className="space-y-3">
                      <div className="flex flex-col sm:flex-row gap-3">
                        <input
                          type="text"
                          required
                          inputMode="numeric"
                          pattern="\d{12}"
                          maxLength={12}
                          placeholder="Enter 12-digit UTR (e.g. 425619873412)"
                          value={utrNumber}
                          onChange={(e) => setUtrNumber(e.target.value.replace(/\D/g, "").slice(0, 12))}
                          className="flex-1 h-11 px-3.5 text-xs font-mono bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#1E40AF]"
                        />
                        <Button
                          type="submit"
                          variant="primary"
                          size="md"
                          disabled={submittingUtr || utrNumber.trim().length !== 12}
                          className="h-11 px-6 text-xs font-heading font-700 bg-[#0F172A] hover:bg-[#1E293B] text-white"
                        >
                          {submittingUtr ? <PiSpinner size={16} className="animate-spin" /> : "Submit Payment Proof"}
                        </Button>
                      </div>

                      {/* 7. Status banners — unchanged */}
                      {utrSuccessMsg && pollStatus === "pending" && (
                        <div className="p-3 bg-[#EFF6FF] border border-[#93C5FD] rounded-xl text-xs text-[#1E3A8A] flex items-start gap-2.5">
                          <span className="relative flex h-3.5 w-3.5 flex-shrink-0 mt-0.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#1E40AF] opacity-60" />
                            <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-[#1E40AF]" />
                          </span>
                          <span>
                            <strong className="font-heading font-700">Verifying payment…</strong>{" "}
                            We&apos;re confirming your UTR with our bank statement — you&apos;ll be notified here the moment it&apos;s approved.
                          </span>
                        </div>
                      )}
                      {utrSuccessMsg && pollStatus === "idle" && (
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2">
                          <PiCheckCircle size={16} className="text-emerald-600 flex-shrink-0 mt-0.5" />
                          <span>{utrSuccessMsg}</span>
                        </div>
                      )}
                      {pollStatus === "approved" && (
                        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-800 flex items-start gap-2">
                          <PiCheckCircle size={16} className="text-emerald-600 flex-shrink-0 mt-0.5" />
                          <span>
                            <strong className="font-heading font-700">Payment approved!</strong> Your plan is now active.
                            Redirecting to your dashboard…
                          </span>
                        </div>
                      )}
                      {pollStatus === "rejected" && (
                        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 space-y-2">
                          <div className="flex items-start gap-2">
                            <PiXCircle size={16} className="text-red-600 flex-shrink-0 mt-0.5" />
                            <span>
                              <strong className="font-heading font-700">Payment not verified.</strong>{" "}
                              {rejectionReason || "Your UTR / transaction reference could not be verified in our bank statement."}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setUtrSuccessMsg(null);
                              setPollStatus("idle");
                              setRejectionReason(null);
                              setUtrNumber("");
                            }}
                            className="inline-flex items-center gap-1.5 font-heading font-700 text-[#1E40AF] hover:text-[#1E3A8A] transition-colors"
                          >
                            <PiArrowLeft size={13} />
                            Choose a different way to pay
                          </button>
                        </div>
                      )}
                      {utrErrorMsg && pollStatus !== "rejected" && (
                        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2">
                          <PiXCircle size={16} className="text-red-600 flex-shrink-0 mt-0.5" />
                          <span>{utrErrorMsg}</span>
                        </div>
                      )}
                    </form>
                  </div>
                )}
              </div>
            </div>

            {/* 8. Free trial link (only when trial unused) */}
            {!trialUsed && (
              <div className="text-center text-xs text-[#64748B]">
                Want to explore first?{" "}
                <button
                  type="button"
                  onClick={handleStartFreeTrial}
                  disabled={activatingTrial}
                  className="inline-flex items-center gap-1 font-heading font-700 text-[#1E40AF] hover:text-[#1E3A8A] disabled:opacity-60"
                >
                  {activatingTrial ? (
                    <>
                      <PiSpinner size={13} className="animate-spin" /> Activating trial…
                    </>
                  ) : (
                    <>
                      Start free 7-day trial <PiArrowRight size={13} />
                    </>
                  )}
                </button>
                {trialErrorMsg && (
                  <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2 max-w-xl mx-auto text-left">
                    <PiXCircle size={15} className="text-red-600 flex-shrink-0 mt-0.5" />
                    <span>{trialErrorMsg}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* ================= STEP 1 — Plan Selection ================= */
          <>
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

            {/* 4 Plan Cards Grid — Free Trial FIRST */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
              {/* Free Trial Card (dashed border, FREE badge, ₹0) */}
              <div
                className={cn(
                  "relative bg-white rounded-2xl p-6 border-2 border-dashed transition-all flex flex-col justify-between",
                  trialUsed
                    ? "border-[#E2E8F0] opacity-60"
                    : "border-[#1E40AF]/50 hover:border-[#1E40AF] shadow-xs"
                )}
              >
                <span
                  className={cn(
                    "absolute -top-3 left-6 px-3 py-0.5 rounded-full text-[10px] font-heading font-700 uppercase tracking-wide border shadow-2xs",
                    trialUsed
                      ? "bg-slate-100 text-slate-500 border-slate-300"
                      : "bg-[#EFF6FF] text-[#1E40AF] border-[#1E40AF]"
                  )}
                >
                  {trialUsed ? "Trial Used" : "Free"}
                </span>

                <div>
                  <h3 className="font-heading font-800 text-lg text-[#0F172A]">Free Trial</h3>
                  <p className="text-xs text-[#64748B] mt-1">
                    Start without paying — 7 days full access
                  </p>

                  <div className="mt-5 pb-5 border-b border-[#F1F5F9] flex items-baseline gap-1">
                    <span className="font-mono text-3xl font-800 text-[#0F172A]">₹0</span>
                    <span className="text-xs text-[#64748B]">/7 days</span>
                  </div>

                  <div className="py-4 space-y-2.5">
                    <p className="text-xs font-heading font-700 text-[#475569] uppercase tracking-wide">Included:</p>
                    {FREE_TRIAL_CARD_HIGHLIGHTS.map((h, i) => (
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
                    onClick={handleStartFreeTrial}
                    disabled={trialUsed || activatingTrial}
                    className={cn(
                      "w-full py-2.5 rounded-xl text-xs font-heading font-700 transition-colors flex items-center justify-center gap-1.5",
                      trialUsed
                        ? "bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed"
                        : "bg-[#F1F5F9] text-[#1E40AF] hover:bg-[#EFF6FF] hover:border-[#1E40AF] border border-[#93C5FD]"
                    )}
                  >
                    {activatingTrial ? (
                      <>
                        <PiSpinner size={14} className="animate-spin" /> Activating…
                      </>
                    ) : trialUsed ? (
                      "Trial Used"
                    ) : (
                      "Start Free Trial"
                    )}
                  </button>

                  {trialErrorMsg && (
                    <div className="mt-3 p-2.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2">
                      <PiXCircle size={15} className="text-red-600 flex-shrink-0 mt-0.5" />
                      <span>{trialErrorMsg}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Paid Plan Cards */}
              {PAID_PLAN_IDS.map((pid) => {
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

            {/* Continue to Payment CTA */}
            <div className="text-center">
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={goToPayment}
                icon={<PiArrowRight size={16} />}
                iconPosition="right"
                className="bg-[#1E40AF] hover:bg-[#1E3A8A] text-white px-8"
              >
                Continue to Payment — {SUBSCRIPTION_PLANS[selectedPlan].name} ({billingCycle === "monthly" ? "Monthly" : "Annual"})
              </Button>
              <p className="text-[11px] text-[#64748B] mt-2">
                You will be able to pay via Cashfree, UPI QR, or 1-Click UPI on the next screen.
              </p>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default function SubscribePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4">
          <div className="w-8 h-8 rounded-full border-2 border-[#1E40AF] border-t-transparent animate-spin mb-3" />
          <p className="font-heading font-600 text-xs text-[#475569]">Loading subscription setup…</p>
        </div>
      }
    >
      <SubscribePageInner />
    </Suspense>
  );
}
