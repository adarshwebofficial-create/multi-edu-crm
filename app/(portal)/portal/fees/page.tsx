"use client";
import React, { useEffect, useState } from "react";
import { formatDate } from "@/lib/utils";
import { FeeStatusBadge } from "@/components/ui/badge";
import { PiDownloadSimple } from "react-icons/pi";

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

  function downloadReceipt(p: any) {
    const instituteName = fees?.institute?.name || "Institute";
    const instituteLogo = fees?.institute?.logoUrl || "";
    const html = `<html><head><style>
      body{font-family:'Segoe UI',sans-serif;padding:40px;color:#1a1a1a;border-top:3px solid #1e40af}
      .header{text-align:center;border-bottom:2px solid #1e40af;padding-bottom:16px;margin-bottom:20px}
      .header img{width:48px;height:48px;object-fit:contain;margin:0 auto 8px;display:block;border-radius:8px}
      .header h1{font-size:22px;color:#1e40af;margin:0}
      .header p{font-size:11px;color:#666;margin:4px 0 0}
      .receipt-no{text-align:center;margin:12px 0}
      .receipt-no span{background:#f1f5f9;padding:4px 12px;border-radius:4px;font-family:monospace;font-size:12px;color:#1e40af;border:1px solid #e2e8f0}
      .row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #e5e7eb;font-size:12px}
      .row .label{color:#666}.row .value{font-weight:600}
      .total{text-align:center;background:linear-gradient(135deg,#f0fdf4,#dcfce7);padding:16px;border-radius:8px;margin:16px 0;border:1px solid #bbf7d0;box-shadow:0 1px 4px rgba(22,163,74,0.1)}
      .total .amount{font-size:28px;font-weight:700;color:#16a34a}
      .footer{text-align:center;font-size:10px;color:#999;margin-top:20px;border-top:1px solid #e5e7eb;padding-top:12px}
      @media print{body{padding:20px}}
    </style></head><body>
      <div class="header">
        ${instituteLogo ? `<img src="${instituteLogo}" alt="${instituteName}" />` : ""}
        <h1>${instituteName}</h1>
      </div>
      <div class="receipt-no"><span>${p.receiptNumber}</span></div>
      <div class="row"><span class="label">Payment Date</span><span class="value">${new Date(p.paidDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span></div>
      <div class="row"><span class="label">Payment Mode</span><span class="value">${(p.paymentMode || "").toUpperCase()}</span></div>
      <div class="total"><p style="margin:0 0 4px;font-size:12px;color:#166534;font-weight:600">Amount Paid</p><div class="amount">&#8377;${Number(p.amount).toLocaleString("en-IN")}</div></div>
      <div class="row"><span class="label">Total Fee</span><span class="value">&#8377;${Number(fees.totalAmount).toLocaleString("en-IN")}</span></div>
      <div class="row"><span class="label">Total Paid</span><span class="value">&#8377;${Number(fees.paidAmount).toLocaleString("en-IN")}</span></div>
      <div class="row"><span class="label">Balance Due</span><span class="value">&#8377;${Number(fees.dueAmount).toLocaleString("en-IN")}</span></div>
      <div class="footer">This is a computer-generated receipt. | ${instituteName} | Generated: ${new Date().toLocaleString("en-IN")}</div>
    </body></html>`;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `receipt-${p.receiptNumber}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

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

      {/* Payment History */}
      {(fees.payments || []).length > 0 && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--color-hairline)]">
            <h3 className="font-heading font-600 text-sm text-[var(--color-ink)]">Payment History</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--color-hairline)] text-left text-[11px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] bg-[var(--color-canvas)]">
                  <th className="py-2.5 px-4">Receipt #</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Mode</th>
                  <th className="py-2.5 px-4">Amount</th>
                  <th className="py-2.5 px-4 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-hairline)]">
                {(fees.payments as any[]).map((p: any) => (
                  <tr key={p.receiptNumber} className="hover:bg-[var(--color-canvas)] transition-colors">
                    <td className="py-2.5 px-4 font-mono text-[var(--color-ink)]">{p.receiptNumber}</td>
                    <td className="py-2.5 px-4 font-mono text-[var(--color-ink-muted)]">
                      {new Date(p.paidDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                    </td>
                    <td className="py-2.5 px-4 font-mono uppercase text-[var(--color-ink-muted)]">{p.paymentMode}</td>
                    <td className="py-2.5 px-4 font-mono font-600 text-[var(--color-success)]">₹{Number(p.amount).toLocaleString("en-IN")}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        onClick={() => downloadReceipt(p)}
                        className="inline-flex items-center gap-1 text-[11px] font-heading font-600 text-[#1e40af] hover:text-[#1e3a8a] transition-colors"
                      >
                        <PiDownloadSimple size={13} /> Download
                      </button>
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
