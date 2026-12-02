"use client";
import React, { useEffect, useState } from "react";
import { formatDate } from "@/lib/utils";
import { FeeStatusBadge } from "@/components/ui/badge";

export default function PortalFeesPage() {
  const [fees, setFees] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/portal/fees", { credentials: "include" });
        const json = await res.json();
        if (json.success) setFees(json.data);
        else setError(json.error?.message || "Failed to load fees");
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <div className="py-10 text-center text-sm text-[var(--color-ink-muted)]">Loading fees...</div>;
  if (error) return <div className="py-10 text-center text-sm text-[var(--color-danger)]">{error}</div>;
  if (!fees) return <div className="py-10 text-center text-sm text-[var(--color-ink-muted)]">No fee plan assigned yet. Contact institute.</div>;

  const pct = fees.totalAmount > 0 ? Math.round((fees.paidAmount / fees.totalAmount) * 100) : 0;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-heading font-700 text-[22px] text-[var(--color-ink)]">My Fees</h2>
        <p className="text-sm text-[var(--color-ink-secondary)] mt-1">Fee ledger and payment history</p>
      </div>

      {/* Summary */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-heading font-600 text-sm text-[var(--color-ink)]">Payment Progress</h3>
          <span className="font-mono text-sm font-500 text-[var(--color-success)]">{pct}% paid</span>
        </div>
        <div className="h-2.5 bg-[var(--color-canvas)] rounded-full border border-[var(--color-hairline)] overflow-hidden mb-4">
          <div className="h-full rounded-full bg-[var(--color-success)] transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex items-center gap-6 flex-wrap">
          <div>
            <p className="text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)]">Total Fee</p>
            <p className="font-mono font-500 text-lg text-[var(--color-ink)] mt-0.5">₹{fees.totalAmount.toLocaleString("en-IN")}</p>
          </div>
          <div>
            <p className="text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)]">Paid</p>
            <p className="font-mono font-500 text-lg text-[var(--color-success)] mt-0.5">₹{fees.paidAmount.toLocaleString("en-IN")}</p>
          </div>
          <div>
            <p className="text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)]">Remaining</p>
            <p className="font-mono font-500 text-lg mt-0.5" style={{ color: fees.dueAmount > 0 ? "var(--color-danger)" : "var(--color-ink-muted)" }}>
              ₹{fees.dueAmount.toLocaleString("en-IN")}
            </p>
          </div>
        </div>
      </div>

      {/* Installment table */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--color-hairline)]">
          <h3 className="font-heading font-600 text-sm text-[var(--color-ink)]">Installment Schedule</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th>#</th>
                <th>Amount</th>
                <th>Due Date</th>
                <th>Paid</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(fees.installments || []).map((inst: any) => (
                <tr key={inst.installmentNumber}>
                  <td className="font-mono text-xs text-[var(--color-ink-muted)]">{inst.installmentNumber}</td>
                  <td className="font-mono text-sm font-500 text-[var(--color-ink)]">₹{inst.amount.toLocaleString("en-IN")}</td>
                  <td className="font-mono text-xs text-[var(--color-ink-muted)]">{formatDate(inst.dueDate)}</td>
                  <td className="font-mono text-xs text-[var(--color-ink-muted)]">{inst.paidDate ? formatDate(inst.paidDate) : "—"}</td>
                  <td><FeeStatusBadge status={inst.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
