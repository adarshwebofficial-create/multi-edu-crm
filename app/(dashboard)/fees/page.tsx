"use client";
import React, { useState, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CustomSelect } from "@/components/ui/custom-select";
import { useAuth } from "@/lib/auth";
import { getPlanConfig, hasPlanFeature } from "@/lib/plans";
import { UpgradePlanModal } from "@/components/billing/UpgradePlanModal";
import {
  PiCurrencyInr, PiWhatsappLogo, PiCheckCircle, PiWarning,
  PiPlus, PiReceipt, PiX, PiClockCountdown,
  PiMagnifyingGlass, PiDownloadSimple, PiLockKey,
} from "react-icons/pi";

interface ApiFeePayment {
  id: string;
  receiptNumber: string;
  amount: number;
  paymentMode: string;
  transactionRef: string | null;
  paidDate: string;
  notes: string | null;
}

interface ApiStudentFee {
  id: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  phone: string;
  batchId: string | null;
  academicYear: string;
  totalAmount: number;
  discountAmount: number;
  netPayable: number;
  paidAmount: number;
  dueAmount: number;
  status: string;
  payments: ApiFeePayment[];
}

interface FeeSummary {
  totalBilled: number;
  totalCollected: number;
  totalDue: number;
  defaultersCount: number;
}

const TABS = ["Overview", "Defaulters", "Payment History"];

export default function FeesPage() {
  const { user } = useAuth();
  const planConfig = getPlanConfig(user?.subscriptionPlan);
  const canExport = hasPlanFeature(
    user?.subscriptionPlan,
    user?.subscriptionStatus,
    user?.subscriptionExpiresAt,
    "excelExport"
  );
  const canUseWhatsApp = hasPlanFeature(
    user?.subscriptionPlan,
    user?.subscriptionStatus,
    user?.subscriptionExpiresAt,
    "whatsAppAlerts"
  );

  const [fees, setFees] = useState<ApiStudentFee[]>([]);
  const [summary, setSummary] = useState<FeeSummary>({
    totalBilled: 0,
    totalCollected: 0,
    totalDue: 0,
    defaultersCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("Overview");
  const [search, setSearch] = useState("");

  const [upgradeModal, setUpgradeModal] = useState<{
    open: boolean;
    title?: string;
    message?: string;
    recommendedPlan?: "growth" | "enterprise";
  }>({ open: false });

  // Payment Modal
  const [showPayModal, setShowPayModal] = useState(false);
  const [selectedStudentFee, setSelectedStudentFee] = useState<ApiStudentFee | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState<"cash" | "upi" | "bank_transfer" | "cheque">("upi");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [paySaving, setPaySaving] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  // Assign Fee Modal
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [studentsWithoutFee, setStudentsWithoutFee] = useState<any[]>([]);
  const [assignStudentId, setAssignStudentId] = useState("");
  const [assignTotal, setAssignTotal] = useState("45000");
  const [assignDiscount, setAssignDiscount] = useState("0");
  const [assignSaving, setAssignSaving] = useState(false);

  // Receipt Modal
  const [viewReceipt, setViewReceipt] = useState<{
    receipt: ApiFeePayment;
    student: ApiStudentFee;
  } | null>(null);
  const [waNotice, setWaNotice] = useState<string | null>(null);

  const fetchFees = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (search) p.set("search", search);
      if (activeTab === "Defaulters") p.set("defaultersOnly", "true");

      const res = await fetch(`/api/fees?${p.toString()}`);
      const json = await res.json();
      if (json.success) {
        setFees(json.data.data || []);
        if (json.data.summary) {
          setSummary(json.data.summary);
        }
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [search, activeTab]);

  useEffect(() => {
    const t = setTimeout(fetchFees, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [fetchFees, search]);

  // Load students for assigning fee plan
  async function openAssignModal() {
    setShowAssignModal(true);
    try {
      const res = await fetch("/api/students?limit=100");
      const json = await res.json();
      if (json.success) {
        setStudentsWithoutFee(json.data.data || []);
        if (json.data.data?.length > 0) {
          setAssignStudentId(json.data.data[0].id);
        }
      }
    } catch {
      // silent
    }
  }

  async function handleAssignFee(e: React.FormEvent) {
    e.preventDefault();
    setAssignSaving(true);
    try {
      const res = await fetch("/api/fees/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: assignStudentId,
          totalAmount: parseFloat(assignTotal),
          discountAmount: parseFloat(assignDiscount) || 0,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setShowAssignModal(false);
        fetchFees();
      }
    } catch {
      // silent
    } finally {
      setAssignSaving(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudentFee) return;
    setPaySaving(true);
    setPayError(null);

    try {
      const res = await fetch("/api/fees/collect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: selectedStudentFee.studentId,
          amount: parseFloat(payAmount),
          paymentMode: payMode,
          transactionRef: payRef,
          notes: payNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setPayError(json.error?.message || "Failed to record payment.");
        return;
      }

      setShowPayModal(false);
      setPayAmount("");
      setPayRef("");
      setPayNotes("");
      fetchFees();

      // Show receipt for latest payment
      const updatedFee = json.data;
      if (updatedFee.payments?.length > 0) {
        const latest = updatedFee.payments[updatedFee.payments.length - 1];
        setViewReceipt({ receipt: latest, student: updatedFee });
      }
    } catch {
      setPayError("Network error. Please try again.");
    } finally {
      setPaySaving(false);
    }
  }

  function openPaymentModal(fee: ApiStudentFee) {
    setSelectedStudentFee(fee);
    setPayAmount(fee.dueAmount > 0 ? fee.dueAmount.toString() : "5000");
    setPayError(null);
    setShowPayModal(true);
  }

  async function openWhatsAppReminder(fee: ApiStudentFee) {
    if (!canUseWhatsApp) {
      setUpgradeModal({
        open: true,
        title: "WhatsApp Fee Reminder — Growth Feature",
        message: "1-Click WhatsApp fee reminders Growth plan (₹70/mo) aur usse upar mein available hain. Upgrade karein aur parents ko turant fee reminder bhejein.",
        recommendedPlan: "growth",
      });
      return;
    }
    const rawMessage = `Dear Parent of ${fee.studentName} (${fee.admissionNumber}),\n\nThis is a friendly reminder regarding the pending fee of ₹${fee.dueAmount.toLocaleString("en-IN")}. Please clear the due amount at the earliest.\n\nThank you,\nExpecto Academy`;

    try {
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: fee.phone, message: rawMessage }),
      });
      if (res.ok) {
        setWaNotice(`WhatsApp fee reminder sent in background to ${fee.studentName} (${fee.phone}).`);
        setTimeout(() => setWaNotice(null), 5000);
        return;
      }
    } catch {
      // Fallback to wa.me below
    }

    const text = encodeURIComponent(rawMessage);
    window.open(`https://wa.me/91${fee.phone}?text=${text}`, "_blank");
  }

  return (
    <div className="max-w-[1300px] mx-auto">
      {/* Header */}
      {waNotice && (
        <div className="mb-4 rounded-[var(--radius-sm)] border border-[#25D366]/30 bg-[#25D366]/10 px-4 py-2.5 text-xs font-500 text-[#1F6F54]">
          {waNotice}
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 sm:mb-6">
        <div>
          <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">Fee Management</h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
            Collection ledger, payment receipts & outstanding dues
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            icon={canExport ? <PiDownloadSimple size={15} /> : <PiLockKey size={14} />}
            onClick={async () => {
              if (!canExport) {
                setUpgradeModal({ open: true, title: "Fee Export — Pro Feature", message: "Fee collection data export Pro Enterprise plan (₹100/mo) mein available hai. Upgrade karein aur 1-click mein poora data backup karein.", recommendedPlan: "enterprise" });
                return;
              }
              try {
                const res = await fetch("/api/export?type=fees");
                if (!res.ok) return;
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `fees-${new Date().toISOString().split("T")[0]}.csv`;
                a.click();
                URL.revokeObjectURL(url);
              } catch { /* silent */ }
            }}
            className="text-xs font-heading font-600 border-[#CBD5E1] bg-white hover:border-[#1E40AF]"
          >
            <span className="hidden sm:inline">Export CSV</span>
            <span className="sm:hidden">Export</span>
          </Button>
          <Button variant="primary" size="sm" icon={<PiPlus size={14} />} onClick={openAssignModal}>
            Assign Fee Plan
          </Button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
          <p className="text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
            Total Billed
          </p>
          <p className="font-mono font-700 text-xl text-[var(--color-ink)]">
            ₹{summary.totalBilled.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
          <p className="text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
            Collected Revenue
          </p>
          <p className="font-mono font-700 text-xl text-[var(--color-success)]">
            ₹{summary.totalCollected.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
          <p className="text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
            Pending Dues
          </p>
          <p className="font-mono font-700 text-xl text-[var(--color-danger)]">
            ₹{summary.totalDue.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
          <p className="text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
            Defaulters Count
          </p>
          <p className="font-mono font-700 text-xl text-[var(--color-gold-text)]">
            {summary.defaultersCount} Students
          </p>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-1">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                "px-3 py-1.5 rounded-[var(--radius-sm)] font-heading font-600 text-xs transition-all",
                activeTab === tab ? "bg-[var(--color-ink)] text-white" : "text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]"
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="w-full sm:w-64">
          <Input
            placeholder="Search student or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            icon={<PiMagnifyingGlass size={15} />}
          />
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-6 h-6 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
        </div>
      ) : fees.length === 0 ? (
        <div className="text-center py-20 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8">
          <PiCurrencyInr size={32} className="mx-auto text-[var(--color-ink-muted)] mb-2" />
          <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No fee records found</p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1 mb-4">Assign a fee plan to enrolled students to track fees and generate receipts.</p>
          <Button variant="primary" size="sm" onClick={openAssignModal} icon={<PiPlus size={14} />}>
            Assign Fee Plan
          </Button>
        </div>
      ) : (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[var(--color-hairline)] text-left text-[11px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] bg-[var(--color-canvas)]">
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Net Fee</th>
                <th className="py-3 px-4">Paid</th>
                <th className="py-3 px-4">Due</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-hairline)] text-xs">
              {fees.map((fee) => (
                <tr key={fee.id} className="hover:bg-[var(--color-canvas)] transition-colors">
                  <td className="py-3 px-4">
                    <p className="font-heading font-600 text-[var(--color-ink)]">{fee.studentName}</p>
                    <p className="font-mono text-[10px] text-[var(--color-ink-muted)]">
                      {fee.admissionNumber} {fee.phone ? `• ${fee.phone}` : ""}
                    </p>
                  </td>
                  <td className="py-3 px-4 font-mono font-500">₹{fee.netPayable.toLocaleString("en-IN")}</td>
                  <td className="py-3 px-4 font-mono font-500 text-[var(--color-success)]">
                    ₹{fee.paidAmount.toLocaleString("en-IN")}
                  </td>
                  <td className="py-3 px-4 font-mono font-600 text-[var(--color-danger)]">
                    ₹{fee.dueAmount.toLocaleString("en-IN")}
                  </td>
                  <td className="py-3 px-4">
                    <span className={cn(
                      "badge text-[10px] uppercase font-mono",
                      fee.status === "paid" ? "badge-success" : fee.status === "partial" ? "badge-gold" : "badge-neutral"
                    )}>
                      {fee.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {fee.dueAmount > 0 && (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => openPaymentModal(fee)}
                          >
                            Collect
                          </Button>
                          <button
                            onClick={() => openWhatsAppReminder(fee)}
                            className="w-7 h-7 flex items-center justify-center rounded bg-[#25D366] text-white opacity-80 hover:opacity-100 transition-opacity"
                            title="Send WhatsApp Reminder"
                          >
                            <PiWhatsappLogo size={14} />
                          </button>
                        </>
                      )}
                      {fee.payments?.length > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<PiReceipt size={13} />}
                          onClick={() => setViewReceipt({ receipt: fee.payments[fee.payments.length - 1], student: fee })}
                        >
                          Receipt
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Record Payment Modal */}
      {showPayModal && selectedStudentFee && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs">
          <div className="fixed inset-0" onClick={() => setShowPayModal(false)} />
          <div className="relative z-10 bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] w-full max-w-[480px] shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-hairline)]">
              <div>
                <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">Record Payment</h3>
                <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                  Student: {selectedStudentFee.studentName} ({selectedStudentFee.admissionNumber})
                </p>
              </div>
              <button onClick={() => setShowPayModal(false)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
                <PiX size={18} />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="p-5 space-y-4">
              {payError && (
                <div className="bg-[rgba(179,67,45,0.08)] border border-[var(--color-danger)] rounded-[var(--radius-sm)] p-2.5 text-xs text-[var(--color-danger)]">
                  {payError}
                </div>
              )}

              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                  Amount to Collect (₹) *
                </label>
                <Input
                  required
                  type="number"
                  min="1"
                  max={selectedStudentFee.dueAmount || undefined}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="e.g. 10000"
                />
                <p className="text-[10px] text-[var(--color-ink-muted)] mt-1 font-mono">
                  Current Due: ₹{selectedStudentFee.dueAmount.toLocaleString("en-IN")}
                </p>
              </div>

              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                  Payment Mode *
                </label>
                <CustomSelect
                  value={payMode}
                  onChange={(val) => setPayMode(val as any)}
                  options={[
                    { value: "upi", label: "UPI (GPay / PhonePe / QR)" },
                    { value: "cash", label: "Cash" },
                    { value: "bank_transfer", label: "Bank Transfer (NEFT/IMPS)" },
                    { value: "cheque", label: "Cheque" },
                  ]}
                />
              </div>

              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                  Transaction / Cheque Ref No.
                </label>
                <Input
                  placeholder="e.g. UPI Ref # or Cheque #10492"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                  Notes / Remarks
                </label>
                <Input
                  placeholder="Optional notes"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[var(--color-hairline)]">
                <Button variant="primary" size="md" className="flex-1" type="submit" disabled={paySaving}>
                  {paySaving ? "Recording..." : "Record Payment & Generate Receipt"}
                </Button>
                <Button variant="ghost" size="md" type="button" onClick={() => setShowPayModal(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Fee Plan Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs">
          <div className="fixed inset-0" onClick={() => setShowAssignModal(false)} />
          <div className="relative z-10 bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] w-full max-w-[480px] shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-hairline)]">
              <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">Assign Fee Plan</h3>
              <button onClick={() => setShowAssignModal(false)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
                <PiX size={18} />
              </button>
            </div>

            <form onSubmit={handleAssignFee} className="p-5 space-y-4">
              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                  Select Student *
                </label>
                <CustomSelect
                  value={assignStudentId}
                  onChange={(val) => setAssignStudentId(val)}
                  options={studentsWithoutFee.map((s) => ({
                    value: s.id,
                    label: `${s.fullName} (${s.admissionNumber})`,
                  }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Course Fee (₹) *
                  </label>
                  <Input
                    required
                    type="number"
                    value={assignTotal}
                    onChange={(e) => setAssignTotal(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Discount (₹)
                  </label>
                  <Input
                    type="number"
                    value={assignDiscount}
                    onChange={(e) => setAssignDiscount(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[var(--color-hairline)]">
                <Button variant="primary" size="md" className="flex-1" type="submit" disabled={assignSaving}>
                  {assignSaving ? "Assigning..." : "Assign Fee Plan"}
                </Button>
                <Button variant="ghost" size="md" type="button" onClick={() => setShowAssignModal(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Receipt Preview Modal */}
      {viewReceipt && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs">
          <div className="fixed inset-0" onClick={() => setViewReceipt(null)} />
          <div className="relative z-10 bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] w-full max-w-[500px] shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-[var(--color-hairline)] text-center relative bg-gradient-to-b from-[#1e40af]/5 to-[var(--color-canvas)] border-t-4 border-t-[#1e40af]">
              <button
                onClick={() => setViewReceipt(null)}
                className="absolute top-4 right-4 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              >
                <PiX size={18} />
              </button>
              {user?.instituteLogo && (
                <img
                  src={user.instituteLogo}
                  alt={user.instituteName || "Institute"}
                  className="w-10 h-10 mx-auto mb-2 rounded-lg object-contain border border-black/[0.07] shadow-sm"
                />
              )}
              <h2 className="font-heading font-700 text-lg text-[var(--color-ink)]">{user?.instituteName || "Institute"}</h2>
              <p className="text-xs text-[var(--color-ink-muted)]">Official Fee Payment Receipt</p>
              <div className="inline-block mt-2 font-mono text-xs px-2.5 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-hairline)] text-[var(--color-gold-text)] font-600">
                {viewReceipt.receipt.receiptNumber}
              </div>
            </div>

            <div className="p-6 space-y-3 text-xs">
              <div className="flex justify-between py-1 border-b border-[var(--color-hairline)]">
                <span className="text-[var(--color-ink-muted)]">Student Name</span>
                <span className="font-heading font-600 text-[var(--color-ink)]">{viewReceipt.student.studentName}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[var(--color-hairline)]">
                <span className="text-[var(--color-ink-muted)]">Admission Number</span>
                <span className="font-mono text-[var(--color-ink)]">{viewReceipt.student.admissionNumber}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[var(--color-hairline)]">
                <span className="text-[var(--color-ink-muted)]">Date of Payment</span>
                <span className="font-mono text-[var(--color-ink)]">
                  {new Date(viewReceipt.receipt.paidDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[var(--color-hairline)]">
                <span className="text-[var(--color-ink-muted)]">Payment Mode</span>
                <span className="font-mono uppercase text-[var(--color-ink)]">{viewReceipt.receipt.paymentMode}</span>
              </div>
              {viewReceipt.receipt.transactionRef && (
                <div className="flex justify-between py-1 border-b border-[var(--color-hairline)]">
                  <span className="text-[var(--color-ink-muted)]">Ref / Transaction #</span>
                  <span className="font-mono text-[var(--color-ink)]">{viewReceipt.receipt.transactionRef}</span>
                </div>
              )}

              <div className="pt-3 pb-2 flex justify-between items-center text-sm font-heading font-700 bg-[var(--color-canvas)] p-3 rounded-[var(--radius-sm)] border border-[var(--color-hairline)]">
                <span>Amount Paid</span>
                <span className="font-mono text-[var(--color-success)] text-base">
                  ₹{viewReceipt.receipt.amount.toLocaleString("en-IN")}
                </span>
              </div>

              <div className="flex justify-between text-[11px] text-[var(--color-ink-muted)] pt-1">
                <span>Remaining Due: ₹{viewReceipt.student.dueAmount.toLocaleString("en-IN")}</span>
                <span className="text-[var(--color-success)] font-heading font-600">✓ Verified & Recorded</span>
              </div>
            </div>

            <div className="p-4 border-t border-[var(--color-hairline)] flex gap-2">
              <Button
                variant="secondary"
                size="md"
                className="flex items-center justify-center gap-1.5"
                onClick={async () => {
                  try {
                    const res = await fetch(`/api/fees/${viewReceipt.student.studentId}/receipt`);
                    const data = await res.json();
                    if (data.success && data.data) {
                      const receipt = data.data;
                      const lastPmt = receipt.payments[receipt.payments.length - 1];
                      const receiptHtml = `
                        <html><head><style>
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
                            ${receipt.institute.logoUrl ? `<img src='${receipt.institute.logoUrl}' alt='${receipt.institute.name}' />` : ''}
                            <h1>${receipt.institute.name}</h1>
                            <p>${receipt.institute.address || ''}</p>
                            <p>${receipt.institute.phone || ''}</p>
                          </div>
                          <div class="receipt-no"><span>${lastPmt?.receiptNumber || 'N/A'}</span></div>
                          <div class="row"><span class="label">Student Name</span><span class="value">${receipt.student.name}</span></div>
                          <div class="row"><span class="label">Admission No.</span><span class="value" style="font-family:monospace">${receipt.student.admissionNumber}</span></div>
                          <div class="row"><span class="label">Phone</span><span class="value">${receipt.student.phone}</span></div>
                          <div class="row"><span class="label">Payment Date</span><span class="value">${new Date(lastPmt?.paidDate).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</span></div>
                          <div class="row"><span class="label">Payment Mode</span><span class="value">${(lastPmt?.paymentMode || '').toUpperCase()}</span></div>
                          <div class="total"><p style="margin:0 0 4px;font-size:12px;color:#166534;font-weight:600">Amount Paid</p><div class="amount">&#8377;${lastPmt?.amount?.toLocaleString('en-IN') || '0'}</div></div>
                          <div class="row"><span class="label">Total Fee</span><span class="value">&#8377;${receipt.fee.netPayable.toLocaleString('en-IN')}</span></div>
                          <div class="row"><span class="label">Total Paid</span><span class="value">&#8377;${receipt.fee.paidAmount.toLocaleString('en-IN')}</span></div>
                          <div class="row"><span class="label">Balance Due</span><span class="value">&#8377;${receipt.fee.dueAmount.toLocaleString('en-IN')}</span></div>
                          <div class="footer">This is a computer-generated receipt. | ${receipt.institute.name} | Generated: ${new Date(receipt.generatedAt).toLocaleString('en-IN')}</div>
                        </body></html>`;
                      const blob = new Blob([receiptHtml], { type: 'text/html' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `receipt-${lastPmt?.receiptNumber || 'download'}.html`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }
                  } catch { /* noop */ }
                }}
              >
                <PiDownloadSimple size={14} /> Download
              </Button>
              <Button variant="ghost" size="md" onClick={() => setViewReceipt(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Plan Upgrade Modal */}
      <UpgradePlanModal
        isOpen={upgradeModal.open}
        onClose={() => setUpgradeModal({ open: false })}
        title={upgradeModal.title}
        message={upgradeModal.message}
        recommendedPlan={upgradeModal.recommendedPlan}
      />
    </div>
  );
}
