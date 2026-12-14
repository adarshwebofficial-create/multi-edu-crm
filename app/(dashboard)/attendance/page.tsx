"use client";
import React, { useState, useEffect, useCallback } from "react";
import { cn, getAvatarUrl } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CustomSelect } from "@/components/ui/custom-select";
import { useAuth } from "@/lib/auth";
import { getPlanConfig, hasPlanFeature } from "@/lib/plans";
import { UpgradePlanModal } from "@/components/billing/UpgradePlanModal";
import { ContributionCalendar, type AttendanceCalendarEntry, type AttendanceDayStatus } from "@/components/attendance/ContributionCalendar";
import {
  PiCheckCircle, PiXCircle, PiClock, PiFloppyDisk,
  PiUsersThree, PiCheck,
  PiSpinner, PiPrinter, PiDownloadSimple, PiLockKey,
} from "react-icons/pi";

type AttStatus = "present" | "absent" | "late" | "excused" | null;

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
  excused: {
    label: "Leave",
    icon: <PiCheckCircle size={15} />,
    activeClass: "bg-[#F08B42] border-[#D97329] text-white shadow-sm",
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
  const [view, setView] = useState<"mark" | "history">("mark");
  const [historyMonth, setHistoryMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [historyDays, setHistoryDays] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historySelectedDate, setHistorySelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [historySelectedSession, setHistorySelectedSession] = useState<string | null>(null);
  const [holidayName, setHolidayName] = useState("");
  const [markingHoliday, setMarkingHoliday] = useState(false);
  const [isHoliday, setIsHoliday] = useState(false);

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
        setIsHoliday(json.data.dayType === "holiday");
        setHolidayName(json.data.holidayName || "");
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

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await fetch(`/api/attendance/history?month=${historyMonth}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message || "Could not load attendance history.");
      setHistoryDays(json.data.days || []);
    } catch (error: any) {
      setHistoryError(error.message || "Could not load attendance history.");
    } finally {
      setHistoryLoading(false);
    }
  }, [historyMonth]);

  useEffect(() => { if (view === "history") void fetchHistory(); }, [view, fetchHistory]);

  const historyEntries = historyDays.map((day: any): AttendanceCalendarEntry => {
    const sessions = day.sessions || [];
    const attendanceSessions = sessions.filter((session: any) => session.dayType !== "holiday");
    let status: AttendanceDayStatus = "holiday";
    if (attendanceSessions.length) {
      const total = attendanceSessions.reduce((sum: number, session: any) => sum + session.presentCount + session.lateCount + session.absentCount + session.leaveCount, 0);
      const attended = attendanceSessions.reduce((sum: number, session: any) => sum + session.presentCount + session.lateCount, 0);
      const absent = attendanceSessions.reduce((sum: number, session: any) => sum + session.absentCount, 0);
      status = total > 0 && attended / total >= 0.8 ? "present" : total > 0 && absent / total >= 0.8 ? "absent" : "mixed";
    }
    return { date: day.date, status, summary: `${sessions.length} ${sessions.length === 1 ? "batch" : "batches"}` };
  });
  const selectedHistoryDay = historyDays.find((day: any) => day.date === historySelectedDate);
  const selectedHistorySession = selectedHistoryDay?.sessions?.find((session: any) => session.id === historySelectedSession);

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
        setIsHoliday(false);
        setHolidayName("");
        setTimeout(() => setSaved(false), 2500);
      }
    } catch {
      // silent
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkHoliday() {
    if (!selectedBatch || !holidayName.trim()) return;
    setMarkingHoliday(true);
    try {
      const res = await fetch("/api/attendance/holiday", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId: selectedBatch, date: selectedDate, name: holidayName.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message || "Could not mark holiday.");
      setIsHoliday(true);
      setRecords((current) => current.map((record) => ({ ...record, status: null })));
    } catch (error: any) {
      window.alert(error.message || "Could not mark holiday.");
    } finally {
      setMarkingHoliday(false);
    }
  }

  async function handleClearHoliday() {
    if (!selectedBatch || !isHoliday) return;
    if (!window.confirm(`Clear the holiday for ${selectedDate}? This will only remove the holiday marker.`)) return;
    setMarkingHoliday(true);
    try {
      const query = new URLSearchParams({ batchId: selectedBatch, date: selectedDate });
      const res = await fetch(`/api/attendance/holiday?${query}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message || "Could not clear holiday.");
      setIsHoliday(false);
      setHolidayName("");
      await fetchAttendance();
    } catch (error: any) {
      window.alert(error.message || "Could not clear holiday.");
    } finally {
      setMarkingHoliday(false);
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

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] p-1">
            {([ ["mark", "Mark attendance"], ["history", "Browse history"] ] as const).map(([key, label]) => (
              <button key={key} type="button" onClick={() => setView(key)} className={cn("rounded-lg px-3 py-2 text-xs font-semibold transition", view === key ? "bg-[#1E40AF] text-white shadow-sm" : "text-[var(--color-ink-secondary)] hover:bg-[var(--color-canvas)]")}>{label}</button>
            ))}
          </div>
          {view === "mark" && <div className="flex items-center gap-2">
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
            disabled={saving || total === 0 || marked === 0}
          >
            {saving ? "Saving..." : "Save Attendance"}
          </Button>
          </div>}
      </div>
       </div>

      {view === "history" ? (
      <div className="space-y-5">
        {historyError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{historyError}</div>}
        <ContributionCalendar month={historyMonth} entries={historyEntries} selectedDate={historySelectedDate} onSelectDate={(date) => { setHistorySelectedDate(date); setHistorySelectedSession(null); }} onMonthChange={(nextMonth) => { setHistoryMonth(nextMonth); setHistorySelectedDate(`${nextMonth}-01`); setHistorySelectedSession(null); }} busy={historyLoading} />
        <section aria-live="polite" className="overflow-hidden rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-surface)] shadow-sm">
          <div className="border-b border-[var(--color-hairline)] px-4 py-3 sm:px-5">
            <h2 className="text-sm font-semibold text-[var(--color-ink)]">{new Date(`${historySelectedDate}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h2>
            <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">{selectedHistoryDay?.sessions?.length || 0} class or batch records</p>
          </div>
          {!selectedHistoryDay?.sessions?.length ? <p className="px-5 py-7 text-sm text-[var(--color-ink-muted)]">No attendance or holiday has been recorded for this date.</p> : (
            <div className="divide-y divide-[var(--color-hairline)]">
              {selectedHistoryDay.sessions.map((session: any) => (
                <button key={session.id} type="button" onClick={() => setHistorySelectedSession(session.id)} aria-pressed={historySelectedSession === session.id} className={cn("flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-[var(--color-canvas)] sm:px-5", historySelectedSession === session.id && "bg-blue-50/70")}>
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold text-[var(--color-ink)]">{session.batchName}</span><span className="mt-0.5 block truncate text-xs text-[var(--color-ink-muted)]">{session.course}{session.subject ? ` · ${session.subject}` : ""}{session.dayType === "holiday" ? ` · ${session.holidayName}` : ""}</span></span>
                  <span className="shrink-0 text-right"><span className="block text-xs font-semibold text-[var(--color-ink)]">{session.dayType === "holiday" ? "Holiday" : `${session.percentage}% present`}</span><span className="text-[10px] text-[var(--color-ink-muted)]">{session.dayType === "holiday" ? "Class closed" : `${session.totalStudents} students · by ${session.markedBy}`}</span></span>
                </button>
              ))}
            </div>
          )}
          {selectedHistorySession && selectedHistorySession.dayType !== "holiday" && (
            <div className="border-t border-[var(--color-hairline)] bg-[var(--color-canvas)] p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-secondary)]">{selectedHistorySession.batchName} · Student roster</h3><span className="text-[10px] text-[var(--color-ink-muted)]">{selectedHistorySession.records.length} students</span></div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {selectedHistorySession.records.map((record: any) => {
                  const tone = record.status === "present" ? "#168A55" : record.status === "absent" ? "#75808D" : record.status === "excused" ? "#D9762D" : "#C68A1A";
                  return <div key={record.studentId} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-2"><span className="min-w-0"><span className="block truncate text-xs font-semibold text-[var(--color-ink)]">{record.studentName}</span><span className="text-[10px] text-[var(--color-ink-muted)]">{record.admissionNumber || "—"}</span></span><span className="shrink-0 rounded-full px-2 py-1 text-[9px] font-bold uppercase" style={{ color: tone, backgroundColor: `${tone}14` }}>{record.status === "excused" ? "Leave" : record.status}</span></div>;
                })}
              </div>
            </div>
          )}
        </section>
      </div>
      ) : (
      <>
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

      <div className="mb-5 flex flex-col justify-between gap-3 rounded-2xl border border-[#D9DDFB] bg-[#F6F7FF] px-4 py-3 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#3949AB]">{isHoliday ? `Holiday marked: ${holidayName || "Institute holiday"}` : "Mark this class day as a holiday"}</p>
          <p className="mt-0.5 text-[10px] text-[var(--color-ink-muted)]">Holiday dates stay out of attendance percentage calculations.</p>
        </div>
        {isHoliday ? (
          <Button variant="secondary" size="sm" onClick={handleClearHoliday} disabled={markingHoliday || !selectedBatch}>
            {markingHoliday ? "Updating..." : "Clear holiday"}
          </Button>
        ) : (
          <div className="flex gap-2">
            <input value={holidayName} onChange={(event) => setHolidayName(event.target.value)} maxLength={100} placeholder="Holiday name" aria-label="Holiday name" className="h-9 min-w-0 rounded-lg border border-[#CDD3F4] bg-white px-3 text-xs text-[var(--color-ink)] outline-none focus:ring-2 focus:ring-[#6374D9]" />
            <Button variant="secondary" size="sm" onClick={handleMarkHoliday} disabled={markingHoliday || !holidayName.trim() || !selectedBatch}>{markingHoliday ? "Saving..." : "Mark holiday"}</Button>
          </div>
        )}
      </div>
      {isHoliday && <div className="mb-5 rounded-xl border border-[#CBD0FB] bg-[#EEF0FF] px-4 py-3 text-xs text-[#3949AB]">Holiday is active. Mark students and save attendance to convert this date back to a class day.</div>}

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
                {(["present", "absent", "late", "excused"] as const).map((st) => {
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

      </>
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
