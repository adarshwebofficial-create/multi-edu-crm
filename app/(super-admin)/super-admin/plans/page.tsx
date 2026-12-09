"use client";

import React, { useState, useEffect } from "react";
import { PiSpinner } from "react-icons/pi";
import { cn } from "@/lib/utils";

// ── Feature label map ──────────────────────────────────────────────────────
const FEATURE_LABELS: Record<string, string> = {
  examsAndResults: "Exams & Results",
  studyMaterials: "Study Materials",
  announcements: "Announcements",
  reports: "Reports & Analytics",
  whatsAppAlerts: "WhatsApp Alerts (1-click)",
  whatsAppQueue: "WhatsApp Bulk Queue",
  idCardGenerator: "ID Card Generator",
  customLogoOnReceipts: "Custom Logo on Receipts",
  excelExport: "Excel / CSV Export",
  advancedAnalytics: "Advanced Revenue Analytics",
  multipleStaffLogins: "Multiple Staff Logins",
};

const FEATURE_KEYS = Object.keys(FEATURE_LABELS) as Array<keyof typeof FEATURE_LABELS>;

// ── Types ──────────────────────────────────────────────────────────────────
interface PlanData {
  planId: string;
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  features: Record<string, boolean>;
}

interface PlanState extends PlanData {
  monthlyPriceInput: string;
  annualPriceInput: string;
}

// ── Toggle pill component ──────────────────────────────────────────────────
function TogglePill({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      className={cn(
        "relative inline-flex flex-shrink-0 w-11 h-6 rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400",
        value ? "bg-emerald-500" : "bg-[var(--color-hairline-strong)]"
      )}
      aria-pressed={value}
    >
      <span
        className={cn(
          "pointer-events-none absolute left-0.5 top-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200",
          value ? "translate-x-5" : "translate-x-0"
        )}
      />
    </button>
  );
}

// ── Badge ──────────────────────────────────────────────────────────────────
const PLAN_BADGE: Record<string, string> = {
  starter: "bg-slate-100 text-slate-700 border-slate-200",
  growth: "bg-blue-50 text-blue-700 border-blue-200",
  enterprise: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

// ── Main page ──────────────────────────────────────────────────────────────
export default function PlanPricingPage() {
  const [plans, setPlans] = useState<PlanState[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Per-plan save state keyed by planId
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [saveError, setSaveError] = useState<Record<string, string | null>>({});
  const [saveSuccess, setSaveSuccess] = useState<Record<string, boolean>>({});

  // ── Fetch on mount ───────────────────────────────────────────────────────
  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/super-admin/plans", { credentials: "include" });
        const json = await res.json();
        if (!res.ok || !json.success) {
          setError(json?.error?.message || "Failed to load plan configurations.");
          return;
        }
        const rawPlans: PlanData[] = json.data?.plans ?? [];
        setPlans(
          rawPlans.map((p) => ({
            ...p,
            monthlyPriceInput: String(p.monthlyPrice),
            annualPriceInput: String(p.annualPrice),
          }))
        );
      } catch {
        setError("Network error — could not load plan configurations.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // ── Handlers ─────────────────────────────────────────────────────────────
  function updatePriceInput(planId: string, field: "monthlyPriceInput" | "annualPriceInput", value: string) {
    setPlans((prev) =>
      prev.map((p) => (p.planId === planId ? { ...p, [field]: value } : p))
    );
  }

  function toggleFeature(planId: string, featureKey: string) {
    setPlans((prev) =>
      prev.map((p) => {
        if (p.planId !== planId) return p;
        return {
          ...p,
          features: { ...p.features, [featureKey]: !p.features[featureKey] },
        };
      })
    );
  }

  async function handleSave(planId: string) {
    const plan = plans.find((p) => p.planId === planId);
    if (!plan) return;

    const monthlyPrice = Number(plan.monthlyPriceInput);
    const annualPrice = Number(plan.annualPriceInput);

    if (!isFinite(monthlyPrice) || monthlyPrice < 0) {
      setSaveError((prev) => ({ ...prev, [planId]: "Monthly price must be a valid number ≥ 0." }));
      return;
    }
    if (!isFinite(annualPrice) || annualPrice < 0) {
      setSaveError((prev) => ({ ...prev, [planId]: "Annual price must be a valid number ≥ 0." }));
      return;
    }

    setSaving((prev) => ({ ...prev, [planId]: true }));
    setSaveError((prev) => ({ ...prev, [planId]: null }));
    setSaveSuccess((prev) => ({ ...prev, [planId]: false }));

    try {
      const res = await fetch("/api/super-admin/plans", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId,
          monthlyPrice,
          annualPrice,
          features: plan.features,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setSaveError((prev) => ({
          ...prev,
          [planId]: json?.error?.message || "Failed to save plan.",
        }));
        return;
      }
      setSaveSuccess((prev) => ({ ...prev, [planId]: true }));
      // Also sync the numeric state to match what we saved
      setPlans((prev) =>
        prev.map((p) =>
          p.planId === planId
            ? { ...p, monthlyPrice, annualPrice }
            : p
        )
      );
      setTimeout(() => setSaveSuccess((prev) => ({ ...prev, [planId]: false })), 3000);
    } catch {
      setSaveError((prev) => ({
        ...prev,
        [planId]: "Network error — could not save plan.",
      }));
    } finally {
      setSaving((prev) => ({ ...prev, [planId]: false }));
    }
  }

  // ── Loading skeleton ──────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="border-b border-slate-200 pb-4">
          <div className="h-6 w-56 bg-slate-200 rounded animate-pulse" />
          <div className="h-3 w-72 bg-slate-100 rounded animate-pulse mt-1.5" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded p-5 animate-pulse space-y-3">
              <div className="h-5 w-32 bg-slate-200 rounded" />
              <div className="h-9 bg-slate-100 rounded" />
              <div className="h-9 bg-slate-100 rounded" />
              <div className="h-48 bg-slate-100 rounded mt-2" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Error state ───────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="bg-white border border-red-300 rounded p-5">
        <p className="font-mono text-xs text-red-600">{error}</p>
      </div>
    );
  }

  // ── Main render ───────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-slate-200 pb-4">
        <h1 className="font-heading font-700 text-xl text-slate-900">Plan Pricing &amp; Features</h1>
        <p className="font-mono text-xs text-slate-500 mt-0.5">
          Adjust prices and toggle features per subscription plan. Changes take effect immediately on save.
        </p>
      </div>

      {/* Plan cards grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {plans.map((plan) => {
          const isSaving = saving[plan.planId] ?? false;
          const planSaveError = saveError[plan.planId] ?? null;
          const planSaveSuccess = saveSuccess[plan.planId] ?? false;
          const badgeClass = PLAN_BADGE[plan.planId] ?? "bg-slate-100 text-slate-700 border-slate-200";

          return (
            <div
              key={plan.planId}
              className="bg-white border border-slate-200 rounded p-5 flex flex-col"
            >
              {/* Card header */}
              <div className="flex items-center justify-between mb-4">
                <span className="font-heading font-700 text-sm text-slate-900">{plan.name}</span>
                <span
                  className={cn(
                    "px-2 py-0.5 rounded text-[10px] font-mono uppercase border",
                    badgeClass
                  )}
                >
                  {plan.planId}
                </span>
              </div>

              {/* Price inputs */}
              <div className="space-y-3 mb-4">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">
                    Monthly Price (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={plan.monthlyPriceInput}
                    onChange={(e) => updatePriceInput(plan.planId, "monthlyPriceInput", e.target.value)}
                    className="h-9 px-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-slate-400 w-full"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">
                    Annual Price (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={plan.annualPriceInput}
                    onChange={(e) => updatePriceInput(plan.planId, "annualPriceInput", e.target.value)}
                    className="h-9 px-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded focus:outline-none focus:border-slate-400 w-full"
                  />
                </div>
              </div>

              {/* Feature toggles */}
              <div className="flex-1">
                <p className="text-[11px] font-mono uppercase text-slate-500 mt-4 mb-2">
                  Feature Toggles
                </p>
                <div>
                  {FEATURE_KEYS.map((key) => (
                    <div
                      key={key}
                      className="flex justify-between items-center py-1.5 border-b border-slate-100 last:border-0"
                    >
                      <span className="text-xs text-slate-700">{FEATURE_LABELS[key]}</span>
                      <TogglePill
                        value={plan.features[key] ?? false}
                        onChange={() => toggleFeature(plan.planId, key)}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Save button + feedback */}
              <div className="mt-4">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSave(plan.planId)}
                  className="px-4 py-2 text-xs font-heading font-700 bg-slate-800 hover:bg-slate-700 text-white rounded disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
                >
                  {isSaving && <PiSpinner size={13} className="animate-spin" />}
                  {isSaving ? "Saving…" : "Save Changes"}
                </button>

                {planSaveSuccess && (
                  <p className="mt-2 text-xs font-mono text-emerald-600">Saved successfully</p>
                )}
                {planSaveError && (
                  <p className="mt-2 text-xs font-mono text-red-600">{planSaveError}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
