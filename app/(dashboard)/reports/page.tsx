"use client";
import React, { useState, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plans";
import { PlanLockCard } from "@/components/billing/PlanLockCard";
import {
  PiDownload, PiArrowRight, PiArrowLeft,
  PiCurrencyInr, PiUsers, PiCalendarBlank, PiExam,
  PiCheckSquare, PiChalkboardTeacher, PiPulse, PiWarning, PiSpinner,
} from "react-icons/pi";

// ─── Types ──────────────────────────────────────────────────────────────────

type ReportId =
  | "revenue" | "lead_roi" | "batch_profit" | "exam_perf"
  | "attendance" | "faculty_load" | "dropout" | "fee_collection";

type ReportData = Record<string, unknown> | null;

const REPORTS = [
  { id: "revenue"        as ReportId, title: "Revenue Report",          desc: "Collected vs pending vs forecast breakdown by batch and month",       tag: "Finance",    icon: <PiCurrencyInr size={16} />, apiReport: "revenue" },
  { id: "lead_roi"       as ReportId, title: "Lead Source ROI",          desc: "Lead-to-enrollment conversion and revenue per acquisition source",    tag: "Marketing",  icon: <PiUsers size={16} />,       apiReport: "lead-conversion" },
  { id: "batch_profit"   as ReportId, title: "Batch Profitability",      desc: "Revenue, capacity utilization, and cost per batch",                  tag: "Finance",    icon: <PiCalendarBlank size={16} />, apiReport: "batch-performance" },
  { id: "exam_perf"      as ReportId, title: "Exam Performance Trends",  desc: "Institute-wide score trends across tests and batches",               tag: "Academic",   icon: <PiExam size={16} />,         apiReport: "exam-performance" },
  { id: "attendance"     as ReportId, title: "Attendance Compliance",    desc: "Weekly attendance rates per batch with below-75% alerts",            tag: "Academic",   icon: <PiCheckSquare size={16} />,  apiReport: "attendance" },
  { id: "faculty_load"   as ReportId, title: "Faculty Load Report",      desc: "Weekly teaching hours, batch count, and student coverage per faculty",tag: "Operations", icon: <PiChalkboardTeacher size={16} />, apiReport: "faculty-load" },
  { id: "dropout"        as ReportId, title: "Dropout Risk Summary",     desc: "All at-risk students ranked by dropout score with intervention notes",tag: "Retention",  icon: <PiPulse size={16} />,        apiReport: "dropout-risk" },
  { id: "fee_collection" as ReportId, title: "Fee Collection Summary",   desc: "Installment-wise collection rates and defaulter aging report",       tag: "Finance",    icon: <PiWarning size={16} />,      apiReport: "fee-collection" },
];

const TAG_COLORS: Record<string, string> = {
  Finance: "badge-success", Marketing: "badge-info",
  Academic: "badge-gold",   Operations: "badge-neutral", Retention: "badge-danger",
};

// ─── Report views ────────────────────────────────────────────────────────────

function RevenueReport({ data }: { data?: ReportData }) {
  const r = data as any;
  const totalCollected = r?.total?.totalCollected ?? 0;
  const totalDue = r?.total?.totalDue ?? 0;
  const totalBilled = r?.total?.totalBilled ?? 0;
  const collectionPct = r?.recoveryRate ?? (totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        {[
          { label: "Total Collected", value: `₹${(totalCollected/100000).toFixed(2)}L`, color: "var(--color-success)" },
          { label: "Total Due",       value: `₹${(totalDue/100000).toFixed(2)}L`,       color: "var(--color-danger)" },
          { label: "Collection Rate", value: `${collectionPct}%`,                        color: "var(--color-gold-text)" },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] p-4">
            <p className="text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)]">{label}</p>
            <p className="font-mono font-500 text-2xl mt-1" style={{ color }}>{value}</p>
          </div>
        ))}
      </div>
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
        <table>
          <thead><tr><th>Month</th><th>Collected</th><th>Pending</th><th>Total</th><th>Rate</th></tr></thead>
          <tbody>
            {(r?.monthly ?? []).length === 0 && (
              <tr><td colSpan={5} className="text-center py-6 text-sm text-[var(--color-ink-muted)]">No monthly data available yet.</td></tr>
            )}
            {(r?.monthly ?? []).map((m: any) => {
              const col = m.collected ?? 0;
              const pen = m.pending ?? 0;
              const tot = col + pen;
              const rate = tot > 0 ? Math.round((col / tot) * 100) : 0;
              return (
                <tr key={m.month}>
                  <td className="font-heading font-600 text-sm">{m.month}</td>
                  <td className="font-mono text-sm text-[var(--color-success)]">₹{(col/1000).toFixed(0)}K</td>
                  <td className="font-mono text-sm text-[var(--color-danger)]">₹{(pen/1000).toFixed(0)}K</td>
                  <td className="font-mono text-sm">₹{(tot/1000).toFixed(0)}K</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="w-20 h-1.5 bg-[var(--color-canvas)] rounded-full overflow-hidden border border-[var(--color-hairline)]">
                        <div className="h-full rounded-full bg-[var(--color-success)]" style={{ width: `${rate}%` }} />
                      </div>
                      <span className="font-mono text-xs">{rate}%</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LeadROIReport({ data }: { data?: ReportData }) {
  const r = data as any;
  const bySource: Array<{ source: string; count: number }> = r?.bySource ?? [];

  if (bySource.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <PiUsers size={32} className="text-[var(--color-ink-muted)] mb-3" />
        <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No data available</p>
        <p className="text-xs text-[var(--color-ink-muted)] mt-1">Lead source breakdown will appear once leads are added.</p>
      </div>
    );
  }

  const sourceMap: Record<string, { total: number; enrolled: number }> = {};
  bySource.forEach((s: any) => {
    sourceMap[s.source] = { total: s.count, enrolled: 0 };
  });

  const labels: Record<string, string> = {
    walk_in: "Walk-in", whatsapp: "WhatsApp", meta_ads: "Meta Ads",
    google_ads: "Google Ads", referral: "Referral", website: "Website", other: "Other",
  };
  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
      <table>
        <thead><tr><th>Source</th><th>Total Leads</th><th>Enrolled</th><th>Conversion</th><th>Performance</th></tr></thead>
        <tbody>
          {Object.entries(sourceMap).map(([src, d]) => {
            const rate = d.total > 0 ? Math.round((d.enrolled / d.total) * 100) : 0;
            return (
              <tr key={src}>
                <td className="font-heading font-600 text-sm">{labels[src] ?? src}</td>
                <td className="font-mono text-sm">{d.total}</td>
                <td className="font-mono text-sm text-[var(--color-success)]">{d.enrolled}</td>
                <td>
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-1.5 bg-[var(--color-canvas)] rounded-full overflow-hidden border border-[var(--color-hairline)]">
                      <div className="h-full rounded-full" style={{ width: `${rate}%`, backgroundColor: rate > 20 ? "var(--color-success)" : "var(--color-gold)" }} />
                    </div>
                    <span className="font-mono text-xs">{rate}%</span>
                  </div>
                </td>
                <td><span className={cn("badge", rate >= 20 ? "badge-success" : rate >= 10 ? "badge-gold" : "badge-neutral")}>{rate >= 20 ? "High" : rate >= 10 ? "Medium" : "Low"}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function BatchProfitReport({ data }: { data?: ReportData }) {
  const r = data as any;
  const apiBatches = r?.batches ?? [];
  const hasApiData = apiBatches.length > 0;

  if (!hasApiData) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <PiCalendarBlank size={32} className="text-[var(--color-ink-muted)] mb-3" />
        <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No data available</p>
        <p className="text-xs text-[var(--color-ink-muted)] mt-1">Batch profitability will appear once fee data is recorded.</p>
      </div>
    );
  }

  const batchRows = apiBatches.map((b: any) => ({
    id: b.id, name: b.name, stream: b.course || "",
    enrolled: b.enrolled, capacity: b.capacity, utilization: b.occupancy,
    collected: b.totalCollected, pending: b.totalBilled - b.totalCollected,
  }));

  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
      <table>
        <thead><tr><th>Batch</th><th>Enrolled / Capacity</th><th>Utilization</th><th>Fee Collected</th><th>Pending</th></tr></thead>
        <tbody>
          {batchRows.map((b: any) => {
            const util = b.utilization;
            return (
              <tr key={b.id}>
                <td><p className="font-body font-500 text-sm">{b.name}</p><p className="text-[11px] text-[var(--color-ink-muted)]">{b.stream}</p></td>
                <td className="font-mono text-sm">{b.enrolled}/{b.capacity}</td>
                <td>
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-1.5 bg-[var(--color-canvas)] rounded-full overflow-hidden border border-[var(--color-hairline)]">
                      <div className="h-full rounded-full" style={{ width: `${util}%`, backgroundColor: util >= 80 ? "var(--color-success)" : "var(--color-gold)" }} />
                    </div>
                    <span className="font-mono text-xs">{util}%</span>
                  </div>
                </td>
                <td className="font-mono text-sm text-[var(--color-success)]">{b.collected > 0 ? `₹${(b.collected/1000).toFixed(0)}K` : "—"}</td>
                <td className="font-mono text-sm" style={{ color: b.pending > 0 ? "var(--color-danger)" : "var(--color-ink-muted)" }}>{b.pending > 0 ? `₹${(b.pending/1000).toFixed(0)}K` : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ExamPerfReport({ data }: { data?: ReportData }) {
  const r = data as { exams?: Array<{
    examName: string; subject: string; totalStudents: number;
    avgScore: number; passRate: number; highestScore: number; lowestScore: number;
  }> } | null | undefined;
  const exams = r?.exams ?? [];

  if (exams.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <PiExam size={32} className="text-[var(--color-ink-muted)] mb-3" />
        <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No data available</p>
        <p className="text-xs text-[var(--color-ink-muted)] mt-1">Exam performance trends will appear once test results are recorded.</p>
      </div>
    );
  }

  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
      <table>
        <thead>
          <tr>
            <th>Exam Name</th><th>Subject</th><th>Students</th>
            <th>Avg Score</th><th>Pass Rate</th><th>Highest</th><th>Lowest</th>
          </tr>
        </thead>
        <tbody>
          {exams.map((e, idx) => (
            <tr key={e.examName + idx}>
              <td className="font-heading font-600 text-sm">{e.examName}</td>
              <td className="text-sm text-[var(--color-ink-secondary)]">{e.subject}</td>
              <td className="font-mono text-sm">{e.totalStudents}</td>
              <td className="font-mono text-sm">{e.avgScore}</td>
              <td>
                <span className={cn("font-mono text-sm font-600", e.passRate >= 80 ? "text-[var(--color-success)]" : e.passRate >= 50 ? "text-[var(--color-gold-text)]" : "text-[var(--color-danger)]")}>
                  {e.passRate}%
                </span>
              </td>
              <td className="font-mono text-sm text-[var(--color-success)]">{e.highestScore}</td>
              <td className="font-mono text-sm text-[var(--color-danger)]">{e.lowestScore}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AttendanceReport({ data }: { data?: ReportData }) {
  const r = data as any;
  const apiDaily: Array<{ date: string; present: number; absent: number; late: number; total: number; percentage: number }> = r?.daily ?? [];
  const hasApiData = apiDaily.length > 0;

  if (hasApiData) {
    return (
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
        <table>
          <thead><tr><th>Date</th><th>Present</th><th>Absent</th><th>Late</th><th>Total</th><th>Rate</th></tr></thead>
          <tbody>
            {apiDaily.slice(-15).map((d) => (
              <tr key={d.date}>
                <td className="font-body font-500 text-sm">{new Date(d.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</td>
                <td className="font-mono text-sm text-[var(--color-success)]">{d.present}</td>
                <td className="font-mono text-sm text-[var(--color-danger)]">{d.absent}</td>
                <td className="font-mono text-sm text-[var(--color-gold-text)]">{d.late}</td>
                <td className="font-mono text-sm">{d.total}</td>
                <td><span className={cn("font-mono text-sm font-600", d.percentage >= 85 ? "text-[var(--color-success)]" : d.percentage >= 75 ? "text-[var(--color-gold-text)]" : "text-[var(--color-danger)]")}>{d.percentage}%</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <PiCheckSquare size={32} className="text-[var(--color-ink-muted)] mb-3" />
      <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No data available</p>
      <p className="text-xs text-[var(--color-ink-muted)] mt-1">Attendance data will appear once daily sessions are recorded.</p>
    </div>
  );
}

function FacultyLoadReport({ data }: { data?: ReportData }) {
  const r = data as { faculty?: Array<{
    name: string; subject: string; batchCount: number;
    studentCount: number; batchNames: string[];
  }> } | null | undefined;
  const faculty = r?.faculty ?? [];

  if (faculty.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <PiChalkboardTeacher size={32} className="text-[var(--color-ink-muted)] mb-3" />
        <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No data available</p>
        <p className="text-xs text-[var(--color-ink-muted)] mt-1">Faculty load data will appear once batch assignments are configured.</p>
      </div>
    );
  }

  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
      <table>
        <thead>
          <tr>
            <th>Faculty Name</th><th>Subject(s)</th><th>Batches</th>
            <th>Total Students</th><th>Batch Names</th>
          </tr>
        </thead>
        <tbody>
          {faculty.map((f, idx) => (
            <tr key={f.name + idx}>
              <td className="font-heading font-600 text-sm">{f.name}</td>
              <td className="text-sm text-[var(--color-ink-secondary)]">{f.subject || "—"}</td>
              <td className="font-mono text-sm">{f.batchCount}</td>
              <td className="font-mono text-sm">{f.studentCount}</td>
              <td className="text-xs text-[var(--color-ink-secondary)]">{f.batchNames.join(", ") || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DropoutReport({ data }: { data?: ReportData }) {
  const r = data as { students?: Array<{
    name: string; batchName: string; attendancePercent: number;
    feeDue: number; riskLevel: "high" | "medium" | "low";
  }>; highRiskCount?: number; mediumRiskCount?: number } | null | undefined;
  const students = r?.students ?? [];
  const highRiskCount = r?.highRiskCount ?? 0;
  const mediumRiskCount = r?.mediumRiskCount ?? 0;

  if (students.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <PiPulse size={32} className="text-[var(--color-ink-muted)] mb-3" />
        <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No data available</p>
        <p className="text-xs text-[var(--color-ink-muted)] mt-1">Dropout risk scores will appear once student activity data accumulates.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        {[
          { label: "High Risk Students",   value: `${highRiskCount}`,   color: "var(--color-danger)" },
          { label: "Medium Risk Students", value: `${mediumRiskCount}`, color: "var(--color-gold-text)" },
          { label: "Total Monitored",      value: `${students.length}`, color: "var(--color-ink)" },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] p-4">
            <p className="text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)]">{label}</p>
            <p className="font-mono font-500 text-2xl mt-1" style={{ color }}>{value}</p>
          </div>
        ))}
      </div>
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
        <table>
          <thead>
            <tr>
              <th>Student Name</th><th>Batch</th><th>Attendance %</th>
              <th>Fee Due</th><th>Risk Level</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s, idx) => (
              <tr key={s.name + idx}>
                <td className="font-heading font-600 text-sm">{s.name}</td>
                <td className="text-sm text-[var(--color-ink-secondary)]">{s.batchName}</td>
                <td>
                  <span className={cn("font-mono text-sm font-600",
                    s.attendancePercent < 60 ? "text-[var(--color-danger)]" :
                    s.attendancePercent < 75 ? "text-[var(--color-gold-text)]" :
                    "text-[var(--color-success)]"
                  )}>
                    {s.attendancePercent}%
                  </span>
                </td>
                <td className="font-mono text-sm" style={{ color: s.feeDue > 0 ? "var(--color-danger)" : "var(--color-ink-muted)" }}>
                  {s.feeDue > 0 ? `₹${s.feeDue.toLocaleString("en-IN")}` : "—"}
                </td>
                <td>
                  <span className={cn("badge",
                    s.riskLevel === "high" ? "badge-danger" :
                    s.riskLevel === "medium" ? "badge-gold" :
                    "badge-neutral"
                  )}>
                    {s.riskLevel.charAt(0).toUpperCase() + s.riskLevel.slice(1)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FeeCollectionReport({ data }: { data?: ReportData }) {
  const r = data as any;
  const statusBreakdown: Array<{ status: string; count: number; totalDue: number }> = r?.statusBreakdown ?? [];
  const defaulters: Array<any> = r?.defaulters ?? [];
  const hasStatusData = statusBreakdown.length > 0;

  const totalOverdue = hasStatusData
    ? statusBreakdown.filter((s: any) => ["overdue", "partial"].includes(s.status)).reduce((sum: number, s: any) => sum + s.totalDue, 0)
    : 0;
  const defaulterCount = hasStatusData
    ? statusBreakdown.filter((s: any) => s.status === "overdue").reduce((sum: number, s: any) => sum + s.count, 0)
    : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        {[
          { label: "Defaulters",    value: `${defaulterCount} students`,                       color: "var(--color-danger)" },
          { label: "Total Overdue", value: `₹${(totalOverdue/100000).toFixed(2)}L`,             color: "var(--color-danger)" },
          ...(hasStatusData ? statusBreakdown.map((s: any) => ({
            label: s.status.charAt(0).toUpperCase() + s.status.slice(1),
            value: `${s.count} accounts`,
            color: s.status === "paid" ? "var(--color-success)" : s.status === "overdue" ? "var(--color-danger)" : "var(--color-gold-text)",
          })) : []),
        ].slice(0, 3).map(({ label, value, color }) => (
          <div key={label} className="bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] p-4">
            <p className="text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)]">{label}</p>
            <p className="font-mono font-500 text-2xl mt-1" style={{ color }}>{value}</p>
          </div>
        ))}
      </div>
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
        <table>
          <thead><tr><th>Student</th><th>Batch</th><th>Amount Overdue</th><th>Days Overdue</th><th>Urgency</th></tr></thead>
          <tbody>
            {defaulters.length > 0
              ? defaulters.map((d: any, idx: number) => (
                  <tr key={d.studentName + idx}>
                    <td><p className="font-body font-500 text-sm">{d.studentName}</p><p className="font-mono text-[10px] text-[var(--color-ink-muted)]">{d.phone}</p></td>
                    <td className="text-sm text-[var(--color-ink-secondary)]">{d.batchName}</td>
                    <td className="font-mono text-sm font-500 text-[var(--color-danger)]">₹{(d.amount ?? 0).toLocaleString("en-IN")}</td>
                    <td className="font-mono text-sm" style={{ color: (d.daysOverdue ?? 0) > 30 ? "var(--color-danger)" : "var(--color-gold-text)" }}>{d.daysOverdue}d</td>
                    <td><span className={cn("badge", (d.daysOverdue ?? 0) > 45 ? "badge-danger" : (d.daysOverdue ?? 0) > 30 ? "badge-gold" : "badge-neutral")}>{(d.daysOverdue ?? 0) === 0 ? "Pending" : (d.daysOverdue ?? 0) > 45 ? "Critical" : (d.daysOverdue ?? 0) > 30 ? "Urgent" : "Moderate"}</span></td>
                  </tr>
                ))
              : (
                <tr><td colSpan={5} className="text-center py-6 text-sm text-[var(--color-ink-muted)]">No defaulter records yet.</td></tr>
              )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Main page ───────────────────────────────────────────────────────────────

export default function ReportsPage() {
  const { user, hydrated } = useAuth();
  const [activeReport, setActiveReport] = useState<ReportId | null>(null);
  const [reportData, setReportData] = useState<ReportData>(null);
  const [loadingData, setLoadingData] = useState(false);

  const current = REPORTS.find((r) => r.id === activeReport);

  const fetchReportData = useCallback(async (reportId: ReportId) => {
    const reportConfig = REPORTS.find((r) => r.id === reportId);
    if (!reportConfig?.apiReport) {
      setReportData(null);
      return;
    }
    setLoadingData(true);
    try {
      const res = await fetch(`/api/reports?report=${reportConfig.apiReport}`);
      if (res.ok) {
        const data = await res.json();
        setReportData(data.data || null);
      } else {
        setReportData(null);
      }
    } catch {
      setReportData(null);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (activeReport) {
      fetchReportData(activeReport);
    }
  }, [activeReport, fetchReportData]);

  const handleExport = () => {
    if (!activeReport) return;
    const typeMap: Record<ReportId, string> = {
      revenue: "fees", fee_collection: "fees", lead_roi: "leads",
      batch_profit: "students", exam_perf: "students", attendance: "attendance",
      faculty_load: "students", dropout: "students",
    };
    const type = typeMap[activeReport] || "students";
    window.open(`/api/export?type=${type}`, "_blank");
  };

  const REPORT_VIEWS: Record<ReportId, React.ReactNode> = {
    revenue:        <RevenueReport data={reportData} />,
    lead_roi:       <LeadROIReport data={reportData} />,
    batch_profit:   <BatchProfitReport data={reportData} />,
    exam_perf:      <ExamPerfReport data={reportData} />,
    attendance:     <AttendanceReport data={reportData} />,
    faculty_load:   <FacultyLoadReport data={reportData} />,
    dropout:        <DropoutReport data={reportData} />,
    fee_collection: <FeeCollectionReport data={reportData} />,
  };

  if (
    hydrated &&
    !hasPlanFeature(
      user?.subscriptionPlan,
      user?.subscriptionStatus,
      user?.subscriptionExpiresAt,
      "reports"
    )
  ) {
    return (
      <PlanLockCard
        title="Reports & Analytics — Growth Feature"
        description="Unlock revenue breakdowns, attendance compliance, lead conversion ROI, and fee collection reports on the Growth plan (₹70/month) and above."
        requiredPlanLabel="Growth Plan (₹70/mo) & Above"
      />
    );
  }

  if (activeReport && current) {
    return (
      <div className="max-w-[1100px] mx-auto">
        <button
          onClick={() => setActiveReport(null)}
          className="inline-flex items-center gap-1.5 text-sm text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] mb-4 transition-colors font-heading font-500"
        >
          <PiArrowLeft size={14} /> Back to Reports
        </button>
        <div className="flex items-start sm:items-center justify-between mb-5 gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[var(--radius-sm)] bg-[var(--color-gold-light)] border border-[rgba(182,134,60,0.2)] flex items-center justify-center text-[var(--color-gold-text)] flex-shrink-0">
              {current.icon}
            </div>
            <div>
              <h1 className="font-heading font-700 text-xl sm:text-[22px] text-[var(--color-ink)]">{current.title}</h1>
              <p className="text-sm text-[var(--color-ink-secondary)] mt-0.5 hidden sm:block">{current.desc}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn("badge", TAG_COLORS[current.tag])}>{current.tag}</span>
            <Button variant="secondary" size="sm" icon={<PiDownload size={13} />} onClick={handleExport}>
              <span className="hidden sm:inline">Export CSV</span>
            </Button>
          </div>
        </div>
        {/* Wrap all report tables in overflow-x-auto for mobile */}
        <div className="overflow-x-auto">
          {loadingData ? (
            <div className="flex items-center justify-center py-12 text-[var(--color-ink-muted)]">
              <PiSpinner size={20} className="animate-spin mr-2" /> Loading report data...
            </div>
          ) : (
            REPORT_VIEWS[activeReport]
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1000px] mx-auto">
      <div className="mb-4 sm:mb-6">
        <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">Reports & Analytics</h1>
        <p className="text-sm text-[var(--color-ink-secondary)] mt-1">Click any report to view live data</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        {REPORTS.map((r) => (
          <button
            key={r.id}
            onClick={() => setActiveReport(r.id)}
            className={cn(
              "bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 sm:p-5",
              "flex items-start gap-3 sm:gap-4 text-left",
              "hover:border-[var(--color-gold)] hover:translate-y-[-1px] transition-all duration-150 group"
            )}
          >
            <div className="w-10 h-10 rounded-[var(--radius-sm)] bg-[var(--color-gold-light)] border border-[rgba(182,134,60,0.25)] flex items-center justify-center flex-shrink-0 text-[var(--color-gold-text)] group-hover:bg-[rgba(182,134,60,0.18)] group-hover:border-[rgba(182,134,60,0.45)] group-hover:scale-105 transition-all duration-150">
              {r.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-start gap-2 mb-1 flex-wrap">
                <h3 className="font-heading font-600 text-sm text-[var(--color-ink)]">{r.title}</h3>
                <span className={cn("badge flex-shrink-0", TAG_COLORS[r.tag])}>{r.tag}</span>
              </div>
              <p className="text-xs text-[var(--color-ink-secondary)] leading-relaxed">{r.desc}</p>
              <span className="inline-flex items-center gap-1 mt-3 text-xs font-heading font-600 text-[var(--color-gold-text)]">
                View Report <PiArrowRight size={12} />
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
