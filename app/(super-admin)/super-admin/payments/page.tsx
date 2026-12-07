"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  PiMagnifyingGlass,
  PiSpinner,
  PiCheck,
  PiX,
  PiPlus,
  PiTrash,
  PiCurrencyInr,
  PiTicket,
  PiGear,
  PiArrowsClockwise,
} from "react-icons/pi";
import { cn } from "@/lib/utils";

export default function SuperAdminPaymentsPage() {
  const [activeTab, setActiveTab] = useState<"payments" | "discounts" | "settings">("payments");

  // ── Payments State ──
  const [payments, setPayments] = useState<any[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(true);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("all");
  const [paymentSearch, setPaymentSearch] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // ── Discounts State ──
  const [discounts, setDiscounts] = useState<any[]>([]);
  const [discountsLoading, setDiscountsLoading] = useState(false);
  const [showCreateDiscount, setShowCreateDiscount] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newType, setNewType] = useState<"percentage" | "flat">("percentage");
  const [newValue, setNewValue] = useState("");
  const [newMinOrder, setNewMinOrder] = useState("");
  const [newMaxUses, setNewMaxUses] = useState("100");
  const [newExpiresAt, setNewExpiresAt] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [creatingDiscount, setCreatingDiscount] = useState(false);
  const [discountFormError, setDiscountFormError] = useState<string | null>(null);

  // ── UPI Settings State ──
  const [upiId, setUpiId] = useState("");
  const [payeeName, setPayeeName] = useState("");
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSuccess, setSettingsSuccess] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // ── Fetch Payments ──
  const fetchPayments = useCallback(async () => {
    setPaymentsLoading(true);
    try {
      const params = new URLSearchParams();
      if (paymentStatusFilter !== "all") params.set("status", paymentStatusFilter);
      if (paymentSearch.trim()) params.set("search", paymentSearch.trim());

      const res = await fetch(`/api/super-admin/payments?${params.toString()}`, { credentials: "include" });
      const json = await res.json();
      if (res.ok && json.success) {
        setPayments(json.data.payments || []);
      }
    } catch {
      // non-blocking
    } finally {
      setPaymentsLoading(false);
    }
  }, [paymentStatusFilter, paymentSearch]);

  // ── Fetch Discounts ──
  const fetchDiscounts = useCallback(async () => {
    setDiscountsLoading(true);
    try {
      const res = await fetch("/api/super-admin/discounts", { credentials: "include" });
      const json = await res.json();
      if (res.ok && json.success) {
        setDiscounts(json.data.discounts || []);
      }
    } catch {
      // non-blocking
    } finally {
      setDiscountsLoading(false);
    }
  }, []);

  // ── Fetch Settings ──
  const fetchSettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const res = await fetch("/api/super-admin/settings", { credentials: "include" });
      const json = await res.json();
      if (res.ok && json.success) {
        setUpiId(json.data.upi?.upiId || "");
        setPayeeName(json.data.upi?.payeeName || "");
      }
    } catch {
      // non-blocking
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "payments") fetchPayments();
    else if (activeTab === "discounts") fetchDiscounts();
    else if (activeTab === "settings") fetchSettings();
  }, [activeTab, fetchPayments, fetchDiscounts, fetchSettings]);

  // Handle Approve / Reject Payment
  async function handlePaymentAction(paymentId: string, action: "approve" | "reject") {
    let rejectionReason: string | undefined = undefined;
    if (action === "reject") {
      const reason = window.prompt("Enter rejection reason (e.g. UTR not found in bank statement):");
      if (reason === null) return;
      rejectionReason = reason.trim() || undefined;
    } else {
      if (!window.confirm("Approve this payment and activate institute subscription?")) return;
    }

    setActionLoadingId(paymentId);
    try {
      const res = await fetch(`/api/super-admin/payments/${paymentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action, rejectionReason }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        fetchPayments();
      } else {
        alert(json.error?.message || "Failed to update payment status.");
      }
    } catch {
      alert("A network error occurred.");
    } finally {
      setActionLoadingId(null);
    }
  }

  // Handle Create Discount
  async function handleCreateDiscount(e: React.FormEvent) {
    e.preventDefault();
    setDiscountFormError(null);
    setCreatingDiscount(true);

    try {
      const res = await fetch("/api/super-admin/discounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          code: newCode.trim().toUpperCase(),
          discountType: newType,
          discountValue: Number(newValue),
          minOrderValue: Number(newMinOrder) || 0,
          maxUses: Number(newMaxUses) || 100,
          expiresAt: newExpiresAt ? new Date(newExpiresAt).toISOString() : undefined,
          notes: newNotes.trim(),
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setShowCreateDiscount(false);
        setNewCode("");
        setNewValue("");
        setNewMinOrder("");
        setNewExpiresAt("");
        setNewNotes("");
        fetchDiscounts();
      } else {
        setDiscountFormError(json.error?.message || "Failed to create discount code.");
      }
    } catch {
      setDiscountFormError("A network error occurred.");
    } finally {
      setCreatingDiscount(false);
    }
  }

  // Handle Toggle Discount Status
  async function handleToggleDiscount(id: string, currentActive: boolean) {
    try {
      const res = await fetch(`/api/super-admin/discounts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ isActive: !currentActive }),
      });
      if (res.ok) fetchDiscounts();
    } catch {
      // non-blocking
    }
  }

  // Handle Delete Discount
  async function handleDeleteDiscount(id: string, code: string) {
    if (!window.confirm(`Delete discount code "${code}" permanently?`)) return;
    try {
      const res = await fetch(`/api/super-admin/discounts/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) fetchDiscounts();
    } catch {
      // non-blocking
    }
  }

  // Handle Save UPI Settings
  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSuccess(false);
    setSettingsError(null);

    try {
      const res = await fetch("/api/super-admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ upiId, payeeName }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setSettingsSuccess(true);
        setTimeout(() => setSettingsSuccess(false), 3000);
      } else {
        setSettingsError(json.error?.message || "Failed to save UPI settings.");
      }
    } catch {
      setSettingsError("A network error occurred.");
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="font-heading font-700 text-xl text-slate-900">Payments & Subscriptions</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage manual UPI transactions, verify UTR submissions, and control promotional discount codes.
          </p>
        </div>

        {/* Tab Controls */}
        <div className="inline-flex items-center bg-slate-100 p-0.5 rounded border border-slate-200 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab("payments")}
            className={cn(
              "px-3 py-1.5 rounded transition-colors flex items-center gap-1.5",
              activeTab === "payments" ? "bg-white text-slate-900 font-semibold shadow-xs" : "text-slate-600 hover:text-slate-900"
            )}
          >
            <PiCurrencyInr size={14} />
            <span>Payment Requests</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("discounts")}
            className={cn(
              "px-3 py-1.5 rounded transition-colors flex items-center gap-1.5",
              activeTab === "discounts" ? "bg-white text-slate-900 font-semibold shadow-xs" : "text-slate-600 hover:text-slate-900"
            )}
          >
            <PiTicket size={14} />
            <span>Discount Codes</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className={cn(
              "px-3 py-1.5 rounded transition-colors flex items-center gap-1.5",
              activeTab === "settings" ? "bg-white text-slate-900 font-semibold shadow-xs" : "text-slate-600 hover:text-slate-900"
            )}
          >
            <PiGear size={14} />
            <span>UPI Config</span>
          </button>
        </div>
      </div>

      {/* ── TAB 1: Payment Verification Queue ── */}
      {activeTab === "payments" && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <PiMagnifyingGlass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search institute, UTR, email, discount code…"
                  value={paymentSearch}
                  onChange={(e) => setPaymentSearch(e.target.value)}
                  className="w-full h-8 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-500"
                />
              </div>
              <button
                type="button"
                onClick={fetchPayments}
                className="h-8 px-2.5 bg-white border border-slate-300 hover:bg-slate-50 rounded text-slate-600 text-xs transition-colors"
                title="Refresh"
              >
                <PiArrowsClockwise size={14} />
              </button>
            </div>

            {/* Status Tabs */}
            <div className="flex items-center gap-1 text-xs">
              {(["all", "pending", "approved", "rejected"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setPaymentStatusFilter(st)}
                  className={cn(
                    "px-2.5 py-1 rounded text-xs font-mono uppercase transition-colors border",
                    paymentStatusFilter === st
                      ? "bg-slate-900 text-white border-slate-900 font-semibold"
                      : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                  )}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Payments Table */}
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            {paymentsLoading ? (
              <div className="p-12 text-center text-xs text-slate-500">
                <PiSpinner size={20} className="animate-spin text-slate-400 mx-auto mb-2" />
                <span>Loading payment requests…</span>
              </div>
            ) : payments.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-500 font-mono">
                No payment requests found matching current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 font-mono uppercase text-[11px] text-slate-600">
                    <tr>
                      <th className="p-3">Submitted</th>
                      <th className="p-3">Institute</th>
                      <th className="p-3">Plan & Cycle</th>
                      <th className="p-3">Amount</th>
                      <th className="p-3">UTR / Ref ID</th>
                      <th className="p-3">Discount</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => {
                      const isPending = p.status === "pending";
                      const isActing = actionLoadingId === p.id;

                      return (
                        <tr key={p.id} className="hover:bg-slate-50/60">
                          <td className="p-3 font-mono text-slate-500 whitespace-nowrap">
                            {new Date(p.createdAt).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="p-3">
                            <p className="font-medium text-slate-900 leading-tight">{p.instituteName}</p>
                            <p className="font-mono text-[10px] text-slate-400">{p.instituteSlug}</p>
                          </td>
                          <td className="p-3 capitalize font-mono text-slate-700">
                            {p.planId} · <span className="text-[10px] text-slate-500">{p.billingCycle}</span>
                          </td>
                          <td className="p-3 font-mono">
                            <span className="font-bold text-slate-900">₹{p.finalAmount.toLocaleString("en-IN")}</span>
                            {p.discountAmount > 0 && (
                              <span className="text-[10px] text-slate-400 block line-through">
                                ₹{p.originalAmount.toLocaleString("en-IN")}
                              </span>
                            )}
                          </td>
                          <td className="p-3 font-mono font-medium text-blue-700 select-all">
                            {p.utrNumber}
                          </td>
                          <td className="p-3">
                            {p.discountCode ? (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                                {p.discountCode} (-₹{p.discountAmount})
                              </span>
                            ) : (
                              <span className="text-slate-400 font-mono text-[11px]">—</span>
                            )}
                          </td>
                          <td className="p-3">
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
                              {p.status}
                            </span>
                            {p.rejectionReason && (
                              <span className="text-[10px] text-red-600 block mt-0.5 max-w-[160px] truncate" title={p.rejectionReason}>
                                {p.rejectionReason}
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right">
                            {isPending ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isActing}
                                  onClick={() => handlePaymentAction(p.id, "approve")}
                                  className="px-2.5 py-1 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded transition-colors disabled:opacity-50"
                                >
                                  {isActing ? "…" : "Approve"}
                                </button>
                                <button
                                  type="button"
                                  disabled={isActing}
                                  onClick={() => handlePaymentAction(p.id, "reject")}
                                  className="px-2.5 py-1 text-xs font-medium bg-white border border-red-200 text-red-700 hover:bg-red-50 rounded transition-colors disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400 font-mono">Processed</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: Discount Codes Manager ── */}
      {activeTab === "discounts" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-heading font-700 text-sm text-slate-900">Active Discount Vouchers</h3>
              <p className="text-xs text-slate-500">Create promotional codes for coaching directors to redeem during checkout</p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateDiscount(!showCreateDiscount)}
              className="h-8 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <PiPlus size={14} />
              <span>Create Discount Code</span>
            </button>
          </div>

          {/* Create Code Inline Card */}
          {showCreateDiscount && (
            <form onSubmit={handleCreateDiscount} className="bg-white border border-slate-300 rounded p-4 space-y-3">
              <h4 className="font-heading font-700 text-xs text-slate-900 uppercase tracking-wider">New Promo Voucher</h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-slate-600 mb-1 font-mono">Code Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. DIWALI20"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    className="w-full h-8 px-2.5 font-mono uppercase bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 mb-1 font-mono">Discount Type *</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as "percentage" | "flat")}
                    className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-500"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="flat">Flat Amount (₹)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 mb-1 font-mono">Discount Value *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder={newType === "percentage" ? "e.g. 20 for 20%" : "e.g. 500 for ₹500"}
                    value={newValue}
                    onChange={(e) => setNewValue(e.target.value)}
                    className="w-full h-8 px-2.5 font-mono bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 mb-1 font-mono">Min Order Value (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Optional (e.g. 1000)"
                    value={newMinOrder}
                    onChange={(e) => setNewMinOrder(e.target.value)}
                    className="w-full h-8 px-2.5 font-mono bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 mb-1 font-mono">Max Uses Limit</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="e.g. 100"
                    value={newMaxUses}
                    onChange={(e) => setNewMaxUses(e.target.value)}
                    className="w-full h-8 px-2.5 font-mono bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 mb-1 font-mono">Expiry Date</label>
                  <input
                    type="date"
                    value={newExpiresAt}
                    onChange={(e) => setNewExpiresAt(e.target.value)}
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 mb-1 text-xs">Internal Notes (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Offered for Rajasthan Coaching Expo attendees"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-500"
                />
              </div>

              {discountFormError && (
                <p className="text-xs text-red-600 font-medium">{discountFormError}</p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={creatingDiscount}
                  className="h-8 px-4 bg-slate-900 text-white rounded text-xs font-medium hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  {creatingDiscount ? "Saving Code…" : "Save & Activate Code"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateDiscount(false)}
                  className="h-8 px-3 border border-slate-300 text-slate-700 rounded text-xs hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Discounts Table */}
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            {discountsLoading ? (
              <div className="p-12 text-center text-xs text-slate-500">
                <PiSpinner size={20} className="animate-spin text-slate-400 mx-auto mb-2" />
                <span>Loading discount codes…</span>
              </div>
            ) : discounts.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-500 font-mono">
                No discount codes created yet. Click "Create Discount Code" above to make your first offer.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 font-mono uppercase text-[11px] text-slate-600">
                    <tr>
                      <th className="p-3">Promo Code</th>
                      <th className="p-3">Discount</th>
                      <th className="p-3">Min Order</th>
                      <th className="p-3">Redemptions</th>
                      <th className="p-3">Expiry</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {discounts.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/60">
                        <td className="p-3">
                          <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            {d.code}
                          </span>
                          {d.notes && <p className="text-[11px] text-slate-400 mt-0.5 max-w-xs truncate">{d.notes}</p>}
                        </td>
                        <td className="p-3 font-mono font-medium text-slate-800">
                          {d.discountType === "percentage" ? `${d.discountValue}% OFF` : `₹${d.discountValue} FLAT`}
                        </td>
                        <td className="p-3 font-mono text-slate-600">
                          {d.minOrderValue > 0 ? `₹${d.minOrderValue}` : "None"}
                        </td>
                        <td className="p-3 font-mono text-slate-700">
                          {d.usedCount} / {d.maxUses}
                        </td>
                        <td className="p-3 font-mono text-slate-500">
                          {d.expiresAt
                            ? new Date(d.expiresAt).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })
                            : "Never"}
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => !d.isExpired && handleToggleDiscount(d.id, d.isActive)}
                            disabled={d.isExpired}
                            className={cn(
                              "px-2 py-0.5 rounded text-[10px] font-mono uppercase font-semibold border",
                              d.isExpired
                                ? "bg-red-50 text-red-600 border-red-200 cursor-not-allowed opacity-80"
                                : d.isActive
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 cursor-pointer"
                                : "bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200 cursor-pointer"
                            )}
                            title={d.isExpired ? `Expired on ${new Date(d.expiresAt).toLocaleDateString("en-IN")}` : d.isActive ? "Click to pause" : "Click to activate"}
                          >
                            {d.isExpired ? "Expired" : d.isActive ? "Active ✓" : "Paused"}
                          </button>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteDiscount(d.id, d.code)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors"
                            title="Delete promo code"
                          >
                            <PiTrash size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 3: UPI Settings ── */}
      {activeTab === "settings" && (
        <div className="max-w-xl bg-white border border-slate-200 rounded p-5 space-y-4">
          <div>
            <h3 className="font-heading font-700 text-sm text-slate-900">Platform UPI Configuration</h3>
            <p className="text-xs text-slate-500">
              This UPI ID and Payee Name are used to generate dynamic payment intent links and QR codes across all institute billing panels.
            </p>
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-3">
            <div>
              <label className="block text-xs font-mono text-slate-600 mb-1">Official Receiving UPI ID *</label>
              <input
                type="text"
                required
                placeholder="e.g. yourname@okhdfcbank or 9876543210@paytm"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value.trim())}
                className="w-full h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">Directly routes payments to this VPA account.</p>
            </div>

            <div>
              <label className="block text-xs font-mono text-slate-600 mb-1">Payee Name (as registered in UPI app) *</label>
              <input
                type="text"
                required
                placeholder="e.g. Expecto EduCRM or Adarsh Kumar"
                value={payeeName}
                onChange={(e) => setPayeeName(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">Displayed to coaching owners in their UPI app upon clicking the intent link.</p>
            </div>

            {settingsSuccess && (
              <p className="text-xs text-emerald-600 font-medium">Platform UPI settings saved successfully.</p>
            )}

            {settingsError && (
              <p className="text-xs text-red-600 font-medium">{settingsError}</p>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="h-9 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded text-xs font-medium transition-colors disabled:opacity-50 flex items-center gap-1.5"
              >
                {savingSettings ? "Saving…" : "Save UPI Settings"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
