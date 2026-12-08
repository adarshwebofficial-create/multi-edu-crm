"use client";
import React, { useState, useEffect, useCallback } from "react";
import { cn, getAvatarUrl } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CustomSelect } from "@/components/ui/custom-select";
import { useAuth } from "@/lib/auth";
import { getPlanConfig, hasPlanFeature } from "@/lib/plans";
import { UpgradePlanModal } from "@/components/billing/UpgradePlanModal";
import {
  PiCheckCircle, PiXCircle, PiClock, PiFloppyDisk,
  PiCalendarBlank, PiUsersThree, PiCheck,
  PiSpinner, PiWhatsappLogo, PiPrinter, PiDownloadSimple, PiLockKey,
} from "react-icons/pi";

type AttStatus = "present" | "absent" | "late" | null;

interface BatchOption {
  id: string;
  name: string;
  course: string;
  studentCount: number;
}

interface StudentAttendanceRow {
  studentId: string;
  studentName: string;
  studentPhotoUrl?: string | null;
  admissionNumber: string;
  status: AttStatus;
  remarks?: string;
}

const STATUS_CONFIG = {
  present: {
    label: "Present",
    icon: <PiCheckCircle size={15} />,
    activeClass: "bg-[var(--color-success)] border-[var(--color-success)] text-white shadow-sm",
  },
  absent: {
    label: "Absent",
    icon: <PiXCircle size={15} />,
    activeClass: "bg-[var(--color-danger)] border-[var(--color-danger)] text-white shadow-sm",
  },
  late: {
    label: "Late",
    icon: <PiClock size={15} />,
    activeClass: "bg-[var(--color-gold)] border-[var(--color-gold)] text-white shadow-sm",
  },
} as const;

export default function AttendancePage() {
  const { user } = useAuth();
  const planConfig = getPlanConfig(user?.subscriptionPlan);
  const canExport = hasPlanFeature(
    user?.subscriptionPlan,
    user?.subscriptionStatus,
    user?.subscriptionExpiresAt,
    "excelExport"
  );

  const [upgradeModal, setUpgradeModal] = useState<{
    open: boolean;
    title?: string;
    message?: string;
    recommendedPlan?: "growth" | "enterprise";
  }>({ open: false });

  const [batches, setBatches] = useState<BatchOption[]>([]);
  const [selectedBatch, setSelectedBatch] = useState("");
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [records, setRecords] = useState<StudentAttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Load batches first
  useEffect(() => {
    async function loadBatches() {
      try {
        const res = await fetch("/api/batches?limit=100");
        const json = await res.json();
        if (json.success && json.data.data?.length > 0) {
          setBatches(json.data.data);
          setSelectedBatch(json.data.data[0].id);
        } else {
          setLoading(false);
        }
      } catch {
        setLoading(false);
      }
    }
    loadBatches();
  }, []);

  // Fetch attendance sheet when batch or date changes
  const fetchAttendance = useCallback(async () => {
    if (!selectedBatch) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/attendance?batchId=${selectedBatch}&date=${selectedDate}`);
      const json = await res.json();
      if (json.success) {
        setRecords(json.data.records || []);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [selectedBatch, selectedDate]);

  useEffect(() => {
    fetchAttendance();
  }, [fetchAttendance]);

  function markStatus(studentId: string, status: AttStatus) {
    setRecords((prev) =>
      prev.map((r) => (r.studentId === studentId ? { ...r, status } : r))
    );
  }

  function markAll(status: AttStatus) {
    setRecords((prev) => prev.map((r) => ({ ...r, status })));
  }

  async function handlePrint() {
    if (!selectedBatch) return;
    try {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 6);
      const from = weekAgo.toISOString().slice(0, 10);
      const to = selectedDate;
      const res = await fetch(`/api/attendance/print?batchId=${selectedBatch}&fromDate=${from}&toDate=${to}`);
      const data = await res.json();
      if (!data.success || !data.data) return;
      const d = data.data;
      const rows = d.students.map((s: any) => `
        <tr>
          <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:12px">${s.admissionNumber}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:12px">${s.firstName} ${s.lastName}</td>
          ${d.dates.map((dt: string) => {
            const st = (records.find(r => r.studentId === s.id) as any)?.status || '-';
            const color = st === 'present' ? '#16a34a' : st === 'absent' ? '#dc2626' : st === 'late' ? '#d97706' : '#999';
            return `<td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:center;color:${color};font-size:11px;font-weight:600">${st.charAt(0).toUpperCase()}</td>`;
          }).join('')}
          <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:center;font-size:12px;font-weight:600">${s.percentage}%</td>
        </tr>
      `).join('');
      const html = `<html><head><style>
        body{font-family:'Segoe UI',sans-serif;padding:30px;color:#1a1a1a}
        h1{font-size:18px;margin:0}h2{font-size:13px;color:#666;margin:4px 0 16px;font-weight:normal}
        table{width:100%;border-collapse:collapse}
        th{background:#f1f5f9;padding:6px 8px;text-align:left;font-size:10px;text-transform:uppercase;color:#64748b;border-bottom:2px solid #e2e8f0}
        @media print{body{padding:15px}}
      </style></head><body>
        <h1>${d.institute.name}</h1>
        <h2>Attendance Sheet — ${d.batch.name} (${d.batch.course}) | ${d.dateRange.from} to ${d.dateRange.to}</h2>
        <table><thead><tr>
          <th>Adm. No</th><th>Student Name</th>
          ${d.dates.map((dt: string) => `<th>${new Date(dt).toLocaleDateString('en-IN',{day:'numeric',month:'short'})}</th>`).join('')}
          <th>Attendance %</th>
        </tr></thead><tbody>${rows}</tbody></table>
        <p style="margin-top:16px;font-size:11px;color:#666">Average Attendance: ${d.summary.averageAttendance}% | Total Students: ${d.summary.totalStudents} | Generated: ${new Date(d.generatedAt).toLocaleString('en-IN')}</p>
      </body></html>`;
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `attendance-${d.batch.name.replace(/\s+/g, '-')}-${from}-to-${to}.html`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { /* noop */ }
  }

  async function handleSave() {
    if (!selectedBatch) return;
    setSaving(true);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: selectedBatch,
          date: selectedDate,
          records: records
            .filter((r) => r.status !== null)
            .map((r) => ({
              studentId: r.studentId,
              status: r.status!,
              remarks: r.remarks,
            })),
        }),
      });
      const json = await res.json();
      if (json.success) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }
    } catch {
      // silent
    } finally {
      setSaving(false);
    }
  }

  const total = records.length;
  const present = records.filter((r) => r.status === "present").length;
  const absent = records.filter((r) => r.status === "absent").length;
  const late = records.filter((r) => r.status === "late").length;
  const marked = records.filter((r) => r.status !== null).length;
  const attPct = marked > 0 ? Math.round(((present + late) / marked) * 100) : 0;

  return (
    <div className="max-w-[1200px] mx-auto">
      {/* Toast */}
      {saved && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-sm)] bg-[var(--color-success)] text-white font-heading font-600 text-sm shadow-float">
          <PiCheck size={15} /> Attendance saved successfully
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 sm:mb-6">
        <div>
          <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">Daily Attendance</h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
            Track student presence, absence, and daily attendance trends
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<PiPrinter size={14} />}
            onClick={handlePrint}
            disabled={!selectedBatch}
          >
            Print Sheet
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={canExport ? <PiDownloadSimple size={14} /> : <PiLockKey size={14} />}
            onClick={async () => {
              if (!canExport) {
                setUpgradeModal({ open: true, title: "Attendance Export — Pro Feature", message: "Attendance data CSV export Pro Enterprise plan (₹100/mo) mein available hai. Upgrade karein aur poora record download karein.", recommendedPlan: "enterprise" });
                return;
              }
              try {
                const res = await fetch("/api/export?type=attendance");
                if (!res.ok) return;
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `attendance-${new Date().toISOString().split("T")[0]}.csv`;
                a.click();
                URL.revokeObjectURL(url);
              } catch { /* silent */ }
            }}
            className="text-xs font-heading font-600 border-[#CBD5E1] bg-white hover:border-[#1E40AF]"
          >
            <span className="hidden sm:inline">Export CSV</span>
            <span className="sm:hidden">Export</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={saving ? <PiSpinner size={14} className="animate-spin" /> : <PiFloppyDisk size={14} />}
            onClick={handleSave}
            disabled={saving || total === 0}
          >
            {saving ? "Saving..." : "Save Attendance"}
          </Button>
        </div>
      </div>

      {/* Selectors Bar */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div>
            <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
              Select Batch
            </label>
            <CustomSelect
              value={selectedBatch}
              onChange={(val) => setSelectedBatch(val)}
              options={batches.map((b) => ({
                value: b.id,
                label: `${b.name} (${b.course})`,
              }))}
              className="min-w-[240px]"
            />
          </div>

          <div>
            <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
              Attendance Date
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="h-9 px-3 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] font-mono focus:outline-none"
            />
          </div>
        </div>

        {total > 0 && (
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <Button variant="ghost" size="sm" onClick={() => markAll("present")}>
              Mark All Present
            </Button>
            <Button variant="ghost" size="sm" onClick={() => markAll("absent")}>
              Mark All Absent
            </Button>
          </div>
        )}
      </div>

      {/* Stats row */}
      {total > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] p-3">
            <span className="text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] block">Total Students</span>
            <span className="font-mono font-700 text-lg text-[var(--color-ink)]">{total}</span>
          </div>
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] p-3">
            <span className="text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] block">Present</span>
            <span className="font-mono font-700 text-lg text-[var(--color-success)]">{present}</span>
          </div>
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] p-3">
            <span className="text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] block">Absent</span>
            <span className="font-mono font-700 text-lg text-[var(--color-danger)]">{absent}</span>
          </div>
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] p-3">
            <span className="text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] block">Attendance %</span>
            <span className="font-mono font-700 text-lg text-[var(--color-gold-text)]">{attPct}%</span>
          </div>
        </div>
      )}

      {/* Roster / Attendance List */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-6 h-6 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
        </div>
      ) : batches.length === 0 ? (
        <div className="text-center py-20 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8">
          <PiUsersThree size={32} className="mx-auto text-[var(--color-ink-muted)] mb-2" />
          <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No batches found</p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1">Create a batch and enroll students first to take attendance.</p>
        </div>
      ) : total === 0 ? (
        <div className="text-center py-20 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8">
          <PiUsersThree size={32} className="mx-auto text-[var(--color-ink-muted)] mb-2" />
          <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No students enrolled in this batch</p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1">Enroll students in this batch from the Batches page.</p>
        </div>
      ) : (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] divide-y divide-[var(--color-hairline)] overflow-hidden">
          {records.map((r) => (
            <div key={r.studentId} className="p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--color-canvas)] transition-colors">
              <div className="flex items-center gap-3">
                <img
                  src={r.studentPhotoUrl || getAvatarUrl(r.studentName)}
                  alt={r.studentName}
                  className="w-9 h-9 rounded-full object-cover bg-[var(--color-canvas)]"
                />
                <div>
                  <p className="font-heading font-600 text-sm text-[var(--color-ink)]">{r.studentName}</p>
                  <p className="font-mono text-xs text-[var(--color-ink-muted)]">{r.admissionNumber}</p>
                </div>
              </div>

              {/* Status buttons */}
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                {(["present", "absent", "late"] as const).map((st) => {
                  const cfg = STATUS_CONFIG[st];
                  const isActive = r.status === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => markStatus(r.studentId, st)}
                      className={cn(
                        "flex-1 sm:flex-none flex items-center justify-center gap-1 px-3 py-1.5 rounded-[var(--radius-sm)] border text-xs font-heading font-600 transition-all select-none",
                        isActive
                          ? cfg.activeClass
                          : "border-[var(--color-hairline)] text-[var(--color-ink-muted)] hover:border-[var(--color-hairline-strong)] hover:text-[var(--color-ink)] bg-[var(--color-surface)]"
                      )}
                    >
                      {cfg.icon}
                      {cfg.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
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
