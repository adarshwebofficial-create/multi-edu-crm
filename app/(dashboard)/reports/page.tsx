"use client";
import React, { useState, useEffect, useCallback } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend,
} from "chart.js";
import { Bar, Doughnut } from "react-chartjs-2";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { KpiCard } from "@/components/shared/KpiCard";
import { RevenueChart } from "@/components/charts/RevenueChart";
import { useAuth } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plans";
import { PlanLockCard } from "@/components/billing/PlanLockCard";
import {
  PiDownload,
  PiArrowRight,
  PiArrowLeft,
  PiCurrencyInr,
  PiUsers,
  PiCalendarBlank,
  PiExam,
  PiCheckSquare,
  PiChalkboardTeacher,
  PiPulse,
  PiWarning,
  PiSpinner,
  PiTrendUp,
  PiChartBar,
  PiTarget,
} from "react-icons/pi";

// ─── Chart.js registration ───────────────────────────────────────────────────
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend
);

// ─── Types ───────────────────────────────────────────────────────────────────

type ReportId =
  | "revenue"
  | "lead_roi"
  | "batch_profit"
  | "exam_perf"
  | "attendance"
  | "faculty_load"
  | "dropout"
  | "fee_collection";

type ReportCategory = "All" | "Finance" | "Academic" | "Marketing" | "Operations" | "Retention";

type ReportData = Record<string, unknown> | null;

const CATEGORY_COLORS: Record<string, string> = {
  Finance: "var(--chart-1)",
  Marketing: "var(--chart-2)",
  Academic: "var(--chart-3)",
  Operations: "var(--chart-4)",
  Retention: "var(--chart-5)",
};

const TAG_COLORS: Record<string, string> = {
  Finance: "badge-success",
  Marketing: "badge-info",
  Academic: "badge-gold",
  Operations: "badge-neutral",
  Retention: "badge-danger",
};

const REPORTS = [
  {
    id: "revenue" as ReportId,
    title: "Revenue Report",
    desc: "Collected vs pending vs forecast breakdown by batch and month",
    tag: "Finance" as ReportCategory,
    icon: <PiCurrencyInr size={20} />,
    apiReport: "revenue",
  },
  {
    id: "fee_collection" as ReportId,
    title: "Fee Collection Summary",
    desc: "Installment-wise collection rates and defaulter aging report",
    tag: "Finance" as ReportCategory,
    icon: <PiWarning size={20} />,
    apiReport: "fee-collection",
  },
  {
    id: "batch_profit" as ReportId,
    title: "Batch Profitability",
    desc: "Revenue, capacity utilization, and cost per batch",
    tag: "Finance" as ReportCategory,
    icon: <PiChartBar size={20} />,
    apiReport: "batch-performance",
  },
  {
    id: "exam_perf" as ReportId,
    title: "Exam Performance Trends",
    desc: "Institute-wide score trends across tests and batches",
    tag: "Academic" as ReportCategory,
    icon: <PiExam size={20} />,
    apiReport: "exam-performance",
  },
  {
    id: "attendance" as ReportId,
    title: "Attendance Compliance",
    desc: "Weekly attendance rates per batch with below-75% alerts",
    tag: "Academic" as ReportCategory,
    icon: <PiCheckSquare size={20} />,
    apiReport: "attendance",
  },
  {
    id: "lead_roi" as ReportId,
    title: "Lead Source ROI",
    desc: "Lead-to-enrollment conversion and revenue per acquisition source",
    tag: "Marketing" as ReportCategory,
    icon: <PiTarget size={20} />,
    apiReport: "lead-conversion",
  },
  {
    id: "faculty_load" as ReportId,
    title: "Faculty Load Report",
    desc: "Weekly teaching hours, batch count, and student coverage per faculty",
    tag: "Operations" as ReportCategory,
    icon: <PiChalkboardTeacher size={20} />,
    apiReport: "faculty-load",
  },
  {
    id: "dropout" as ReportId,
    title: "Dropout Risk Summary",
    desc: "All at-risk students ranked by dropout score with intervention notes",
    tag: "Retention" as ReportCategory,
    icon: <PiPulse size={20} />,
    apiReport: "dropout-risk",
  },
];

// ─── Shared empty state ──────────────────────────────────────────────────────

function EmptyState({ icon, label, hint }: { icon: React.ReactNode; label: string; hint: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="text-[var(--color-ink-muted)] mb-3">{icon}</div>
      <p className="font-heading font-600 text-sm text-[var(--color-ink)]">{label}</p>
      <p className="text-xs text-[var(--color-ink-muted)] mt-1">{hint}</p>
    </div>
  );
}

// ─── Report views ─────────────────────────────────────────────────────────────

function RevenueReport({ data }: { data?: ReportData }) {
  const r = data as any;
  const totalCollected: number = r?.total?.totalCollected ?? 0;
  const totalDue: number = r?.total?.totalDue ?? 0;
  const totalBilled: number = r?.total?.totalBilled ?? 0;
  const collectionPct: number =
    r?.recoveryRate ?? (totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0);

  const monthlyRaw: Array<{ month: string; revenue?: number; collected?: number; pending?: number }> =
    r?.monthly ?? [];
  // RevenueChart requires revenue: number (non-optional) — ensure it is always a number
  const monthly: Array<{ month: string; revenue: number; collected?: number; pending?: number }> =
    monthlyRaw.map((m) => ({
      month: m.month,
      revenue: m.revenue ?? m.collected ?? 0,
      collected: m.collected,
      pending: m.pending,
    }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <KpiCard label="Total Collected" value={totalCollected} isMonetary prefix="₹" changeDirection="up" />
        <KpiCard label="Total Due" value={totalDue} isMonetary prefix="₹" changeDirection="down" />
        <KpiCard label="Collection Rate" value={collectionPct} suffix="%" changeDirection={collectionPct >= 70 ? "up" : "down"} />
      </div>

      {monthly.length > 0 && (
        <div className="apple-card p-4">
          <p className="font-heading font-600 text-xs uppercase tracking-wide text-[var(--color-ink-muted)] mb-3">
            Monthly Trend
          </p>
          <RevenueChart data={monthly} />
        </div>
      )}

      <div
        className="apple-card overflow-hidden"
        style={{ borderRadius: "18px" }}
      >
        <table>
          <thead>
            <tr>
              <th>Month</th>
              <th>Collected</th>
              <th>Pending</th>
              <th>Total</th>
              <th>Rate</th>
            </tr>
          </thead>
          <tbody>
            {monthly.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center py-8 text-sm text-[var(--color-ink-muted)]">
                  No monthly data available yet.
                </td>
              </tr>
            )}
            {monthly.map((m) => {
              const col = m.collected ?? m.revenue;
              const pen = m.pending ?? 0;
              const tot = col + pen;
              const rate = tot > 0 ? Math.round((col / tot) * 100) : 0;
              return (
                <tr key={m.month}>
                  <td className="font-heading font-600 text-sm">{m.month}</td>
                  <td className="font-mono text-sm text-[var(--color-success)]">
                    ₹{(col / 1000).toFixed(0)}K
                  </td>
                  <td className="font-mono text-sm text-[var(--color-danger)]">
                    ₹{(pen / 1000).toFixed(0)}K
                  </td>
                  <td className="font-mono text-sm">₹{(tot / 1000).toFixed(0)}K</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="w-20 h-1.5 bg-[var(--color-canvas)] rounded-full overflow-hidden border border-[var(--color-hairline)]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${rate}%`,
                            backgroundColor: "var(--color-success)",
                          }}
                        />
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

function FeeCollectionReport({ data }: { data?: ReportData }) {
  const r = data as any;
  const statusBreakdown: Array<{ status: string; count: number; totalDue: number }> =
    r?.statusBreakdown ?? [];
  const defaulters: Array<any> = r?.defaulters ?? [];

  const totalCollectedFee: number = r?.totalCollected ?? 0;
  const totalStudents: number = r?.totalStudents ?? 0;

  const defaulterCount: number = statusBreakdown
    .filter((s) => s.status === "overdue")
    .reduce((sum, s) => sum + s.count, 0);
  const totalOverdue: number = statusBreakdown
    .filter((s) => ["overdue", "partial"].includes(s.status))
    .reduce((sum, s) => sum + s.totalDue, 0);

  const doughnutLabels = statusBreakdown.map((s) => s.status.charAt(0).toUpperCase() + s.status.slice(1));
  const doughnutValues = statusBreakdown.map((s) => s.count);
  const doughnutColors = statusBreakdown.map((s) =>
    s.status === "paid"
      ? "#34C759"
      : s.status === "overdue"
      ? "#FF3B30"
      : s.status === "partial"
      ? "#FF9500"
      : "#8A8D98"
  );

  const doughnutData = {
    labels: doughnutLabels,
    datasets: [
      {
        data: doughnutValues,
        backgroundColor: doughnutColors,
        borderColor: "rgba(255,255,255,0.8)",
        borderWidth: 2,
        hoverOffset: 4,
      },
    ],
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "bottom" as const,
        labels: {
          usePointStyle: true,
          pointStyle: "circle" as const,
          font: { size: 11 },
          color: "var(--color-ink-secondary)",
          padding: 12,
        },
      },
      tooltip: {
        callbacks: {
          label: (ctx: any) => ` ${ctx.label}: ${ctx.parsed} accounts`,
        },
      },
    },
    cutout: "65%",
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <KpiCard label="Total Collected" value={totalCollectedFee} isMonetary prefix="₹" changeDirection="up" />
        <KpiCard label="Total Students" value={totalStudents} changeDirection="flat" />
        <KpiCard label="Defaulters" value={defaulterCount} changeDirection={defaulterCount > 0 ? "down" : "flat"} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {statusBreakdown.length > 0 && (
          <div className="apple-card p-4 flex flex-col items-center">
            <p className="font-heading font-600 text-xs uppercase tracking-wide text-[var(--color-ink-muted)] mb-3 self-start">
              Status Breakdown
            </p>
            <div style={{ height: "200px", width: "100%" }}>
              <Doughnut data={doughnutData} options={doughnutOptions} />
            </div>
          </div>
        )}

        <div className="apple-card overflow-hidden" style={{ borderRadius: "18px" }}>
          <div className="px-4 pt-4 pb-2">
            <p className="font-heading font-600 text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">
              Defaulter List
            </p>
            {totalOverdue > 0 && (
              <p className="font-mono text-xs text-[var(--color-danger)] mt-0.5">
                Total overdue: ₹{(totalOverdue / 1000).toFixed(0)}K
              </p>
            )}
          </div>
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Batch</th>
                  <th>Overdue</th>
                  <th>Days</th>
                  <th>Urgency</th>
                </tr>
              </thead>
              <tbody>
                {defaulters.length > 0 ? (
                  defaulters.map((d: any, idx: number) => {
                    const daysOverdue: number = d.daysOverdue ?? 0;
                    const urgencyColor =
                      daysOverdue > 45
                        ? "var(--color-danger)"
                        : daysOverdue > 15
                        ? "var(--color-warning)"
                        : "var(--color-success)";
                    return (
                      <tr key={d.studentName + idx}>
                        <td>
                          <div className="flex items-center gap-2">
                            <div
                              className="w-2 h-2 rounded-full flex-shrink-0"
                              style={{ backgroundColor: urgencyColor }}
                            />
                            <div>
                              <p className="font-body font-500 text-sm">{d.studentName}</p>
                              <p className="font-mono text-[10px] text-[var(--color-ink-muted)]">
                                {d.phone}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="text-sm text-[var(--color-ink-secondary)]">{d.batchName}</td>
                        <td className="font-mono text-sm font-600 text-[var(--color-danger)]">
                          ₹{(d.amount ?? 0).toLocaleString("en-IN")}
                        </td>
                        <td>
                          <span
                            className="font-mono text-xs font-600 px-1.5 py-0.5 rounded"
                            style={{
                              color: urgencyColor,
                              backgroundColor: `${urgencyColor}18`,
                            }}
                          >
                            {daysOverdue}d
                          </span>
                        </td>
                        <td>
                          <span
                            className={cn(
                              "badge",
                              daysOverdue > 45
                                ? "badge-danger"
                                : daysOverdue > 30
                                ? "badge-gold"
                                : "badge-neutral"
                            )}
                          >
                            {daysOverdue === 0
                              ? "Pending"
                              : daysOverdue > 45
                              ? "Critical"
                              : daysOverdue > 30
                              ? "Urgent"
                              : "Moderate"}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-sm text-[var(--color-ink-muted)]">
                      No defaulter records yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function ExamPerfReport({ data }: { data?: ReportData }) {
  const r = data as {
    exams?: Array<{
      examName: string;
      subject: string;
      totalStudents: number;
      avgScore: number;
      passRate: number;
      highestScore: number;
      lowestScore: number;
    }>;
  } | null | undefined;
  const exams = r?.exams ?? [];

  const totalExams: number = exams.length;
  const avgPassRate: number =
    exams.length > 0
      ? Math.round(exams.reduce((sum, e) => sum + e.passRate, 0) / exams.length)
      : 0;
  const highestAvg: number =
    exams.length > 0 ? Math.max(...exams.map((e) => e.avgScore)) : 0;

  if (exams.length === 0) {
    return (
      <EmptyState
        icon={<PiExam size={32} />}
        label="No data available"
        hint="Exam performance trends will appear once test results are recorded."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <KpiCard label="Total Exams" value={totalExams} changeDirection="flat" />
        <KpiCard label="Avg Pass Rate" value={avgPassRate} suffix="%" changeDirection={avgPassRate >= 70 ? "up" : "down"} />
        <KpiCard label="Highest Avg Score" value={highestAvg} changeDirection="up" />
      </div>

      <div className="apple-card overflow-hidden" style={{ borderRadius: "18px" }}>
        <table>
          <thead>
            <tr>
              <th>Exam Name</th>
              <th>Subject</th>
              <th>Students</th>
              <th>Avg Score</th>
              <th>Pass Rate</th>
              <th>Highest</th>
              <th>Lowest</th>
            </tr>
          </thead>
          <tbody>
            {exams.map((e, idx) => {
              const passColor =
                e.passRate >= 80
                  ? "var(--color-success)"
                  : e.passRate >= 50
                  ? "var(--color-warning)"
                  : "var(--color-danger)";
              return (
                <tr key={e.examName + idx}>
                  <td className="font-heading font-600 text-sm">{e.examName}</td>
                  <td className="text-sm text-[var(--color-ink-secondary)]">{e.subject}</td>
                  <td className="font-mono text-sm">{e.totalStudents}</td>
                  <td className="font-mono text-sm">{e.avgScore}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-[var(--color-canvas)] rounded-full overflow-hidden border border-[var(--color-hairline)]" style={{ maxWidth: "80px" }}>
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${e.passRate}%`, backgroundColor: passColor }}
                        />
                      </div>
                      <span
                        className="font-mono text-xs font-600"
                        style={{ color: passColor }}
                      >
                        {e.passRate}%
                      </span>
                    </div>
                  </td>
                  <td className="font-mono text-sm text-[var(--color-success)]">
                    {e.highestScore}
                  </td>
                  <td className="font-mono text-sm text-[var(--color-danger)]">
                    {e.lowestScore}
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

function AttendanceReport({ data }: { data?: ReportData }) {
  const r = data as any;
  const apiDaily: Array<{
    date: string;
    present: number;
    absent: number;
    late: number;
    total: number;
    percentage: number;
  }> = r?.daily ?? [];

  const totalSessions: number = apiDaily.length;
  const avgAttendance: number =
    apiDaily.length > 0
      ? Math.round(apiDaily.reduce((sum, d) => sum + d.percentage, 0) / apiDaily.length)
      : 0;
  const daysBelowThreshold: number = apiDaily.filter((d) => d.percentage < 75).length;

  const barLabels = apiDaily.map((d) => {
    try {
      return new Date(d.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    } catch {
      return d.date;
    }
  });
  const barValues = apiDaily.map((d) => d.percentage);
  const barColors = apiDaily.map((d) =>
    d.percentage >= 85 ? "#34C759" : d.percentage >= 75 ? "#FF9500" : "#FF3B30"
  );

  const barData = {
    labels: barLabels,
    datasets: [
      {
        label: "Attendance %",
        data: barValues,
        backgroundColor: barColors,
        borderRadius: 4,
        borderSkipped: false as const,
      },
    ],
  };

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx: any) => ` ${ctx.parsed.y}%`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: "#8A8D98",
          font: { size: 10 },
          maxRotation: 45,
        },
      },
      y: {
        min: 0,
        max: 100,
        grid: { color: "rgba(230,225,214,0.6)" },
        border: { display: false },
        ticks: {
          color: "#8A8D98",
          font: { size: 10 },
          callback: (v: any) => `${v}%`,
        },
      },
    },
  };

  if (apiDaily.length === 0) {
    return (
      <EmptyState
        icon={<PiCheckSquare size={32} />}
        label="No data available"
        hint="Attendance data will appear once daily sessions are recorded."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <KpiCard label="Total Sessions" value={totalSessions} changeDirection="flat" />
        <KpiCard
          label="Avg Attendance"
          value={avgAttendance}
          suffix="%"
          changeDirection={avgAttendance >= 85 ? "up" : "down"}
        />
        <KpiCard
          label="Days Below 75%"
          value={daysBelowThreshold}
          changeDirection={daysBelowThreshold > 0 ? "down" : "flat"}
        />
      </div>

      <div className="apple-card p-4">
        <p className="font-heading font-600 text-xs uppercase tracking-wide text-[var(--color-ink-muted)] mb-3">
          Last 30 Days Attendance
        </p>
        <div style={{ height: "220px" }}>
          <Bar data={barData} options={barOptions} />
        </div>
      </div>

      <div className="apple-card overflow-hidden" style={{ borderRadius: "18px" }}>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Present</th>
              <th>Absent</th>
              <th>Late</th>
              <th>Total</th>
              <th>Rate</th>
            </tr>
          </thead>
          <tbody>
            {apiDaily.slice(-15).map((d) => (
              <tr key={d.date}>
                <td className="font-body font-500 text-sm">
                  {(() => {
                    try {
                      return new Date(d.date).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                      });
                    } catch {
                      return d.date;
                    }
                  })()}
                </td>
                <td className="font-mono text-sm text-[var(--color-success)]">{d.present}</td>
                <td className="font-mono text-sm text-[var(--color-danger)]">{d.absent}</td>
                <td className="font-mono text-sm text-[var(--color-warning)]">{d.late}</td>
                <td className="font-mono text-sm">{d.total}</td>
                <td>
                  <span
                    className="font-mono text-sm font-600"
                    style={{
                      color:
                        d.percentage >= 85
                          ? "var(--color-success)"
                          : d.percentage >= 75
                          ? "var(--color-warning)"
                          : "var(--color-danger)",
                    }}
                  >
                    {d.percentage}%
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

function BatchProfitReport({ data }: { data?: ReportData }) {
  const r = data as any;
  const apiBatches = r?.batches ?? [];

  const totalBatches: number = apiBatches.length;
  const totalEnrolled: number = apiBatches.reduce((sum: number, b: any) => sum + (b.enrolled ?? 0), 0);
  const totalRevenue: number = apiBatches.reduce((sum: number, b: any) => sum + (b.totalCollected ?? 0), 0);

  if (apiBatches.length === 0) {
    return (
      <EmptyState
        icon={<PiCalendarBlank size={32} />}
        label="No data available"
        hint="Batch profitability will appear once fee data is recorded."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <KpiCard label="Total Batches" value={totalBatches} changeDirection="flat" />
        <KpiCard label="Total Enrolled" value={totalEnrolled} changeDirection="flat" />
        <KpiCard label="Total Revenue" value={totalRevenue} isMonetary prefix="₹" changeDirection="up" />
      </div>

      <div className="apple-card overflow-hidden" style={{ borderRadius: "18px" }}>
        <table>
          <thead>
            <tr>
              <th>Batch</th>
              <th>Enrolled / Capacity</th>
              <th>Utilization</th>
              <th>Fee Collected</th>
              <th>Pending</th>
            </tr>
          </thead>
          <tbody>
            {apiBatches.map((b: any) => {
              const util: number = b.occupancy ?? 0;
              const collected: number = b.totalCollected ?? 0;
              const pending: number = (b.totalBilled ?? 0) - collected;
              return (
                <tr key={b.id}>
                  <td>
                    <p className="font-body font-500 text-sm">{b.name}</p>
                    <p className="text-[11px] text-[var(--color-ink-muted)]">{b.course || ""}</p>
                  </td>
                  <td className="font-mono text-sm">
                    {b.enrolled}/{b.capacity}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 bg-[var(--color-canvas)] rounded-full overflow-hidden border border-[var(--color-hairline)]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${util}%`,
                            backgroundColor: util >= 80 ? "var(--color-success)" : "var(--color-warning)",
                          }}
                        />
                      </div>
                      <span className="font-mono text-xs">{util}%</span>
                    </div>
                  </td>
                  <td className="font-mono text-sm text-[var(--color-success)]">
                    {collected > 0 ? `₹${(collected / 1000).toFixed(0)}K` : "—"}
                  </td>
                  <td
                    className="font-mono text-sm"
                    style={{ color: pending > 0 ? "var(--color-danger)" : "var(--color-ink-muted)" }}
                  >
                    {pending > 0 ? `₹${(pending / 1000).toFixed(0)}K` : "—"}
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
  // byStatus is a top-level array from the API — not nested inside each bySource entry
  const byStatus: Array<{ status: string; count: number }> = r?.byStatus ?? [];

  const totalLeads: number = bySource.reduce((sum, s) => sum + s.count, 0);
  const enrolledLeads: number =
    byStatus.find((s) => s.status === "enrolled")?.count ?? 0;
  const avgConversion: number =
    totalLeads > 0 ? Math.round((enrolledLeads / totalLeads) * 100) : 0;

  if (bySource.length === 0) {
    return (
      <EmptyState
        icon={<PiUsers size={32} />}
        label="No data available"
        hint="Lead source breakdown will appear once leads are added."
      />
    );
  }

  const labels: Record<string, string> = {
    walk_in: "Walk-in",
    whatsapp: "WhatsApp",
    meta_ads: "Meta Ads",
    google_ads: "Google Ads",
    referral: "Referral",
    website: "Website",
    other: "Other",
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <KpiCard label="Total Leads" value={totalLeads} changeDirection="flat" />
        <KpiCard label="Enrolled Leads" value={enrolledLeads} changeDirection={enrolledLeads > 0 ? "up" : "flat"} />
        <KpiCard label="Avg Conversion" value={avgConversion} suffix="%" changeDirection={avgConversion >= 20 ? "up" : "flat"} />
      </div>

      <div className="apple-card overflow-hidden" style={{ borderRadius: "18px" }}>
        <table>
          <thead>
            <tr>
              <th>Source</th>
              <th>Total Leads</th>
              <th>Enrolled</th>
              <th>Conversion</th>
              <th>Performance</th>
            </tr>
          </thead>
          <tbody>
            {bySource.map((s) => {
              // Per-source enrolled breakdown not available from API; use 0
              const enrolled: number = 0;
              const rate: number = s.count > 0 ? Math.round((enrolled / s.count) * 100) : 0;
              return (
                <tr key={s.source}>
                  <td className="font-heading font-600 text-sm">{labels[s.source] ?? s.source}</td>
                  <td className="font-mono text-sm">{s.count}</td>
                  <td className="font-mono text-sm text-[var(--color-success)]">{enrolled}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 bg-[var(--color-canvas)] rounded-full overflow-hidden border border-[var(--color-hairline)]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${rate}%`,
                            backgroundColor: rate > 20 ? "var(--color-success)" : "var(--color-warning)",
                          }}
                        />
                      </div>
                      <span className="font-mono text-xs">{rate}%</span>
                    </div>
                  </td>
                  <td>
                    <span
                      className={cn(
                        "badge",
                        rate >= 20 ? "badge-success" : rate >= 10 ? "badge-gold" : "badge-neutral"
                      )}
                    >
                      {rate >= 20 ? "High" : rate >= 10 ? "Medium" : "Low"}
                    </span>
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

function FacultyLoadReport({ data }: { data?: ReportData }) {
  const r = data as {
    faculty?: Array<{
      name: string;
      subject: string;
      batchCount: number;
      studentCount: number;
      batchNames: string[];
    }>;
  } | null | undefined;
  const faculty = r?.faculty ?? [];

  const totalFaculty: number = faculty.length;
  const totalBatchesCovered: number = faculty.reduce((sum, f) => sum + f.batchCount, 0);
  const totalStudentsCovered: number = faculty.reduce((sum, f) => sum + f.studentCount, 0);

  if (faculty.length === 0) {
    return (
      <EmptyState
        icon={<PiChalkboardTeacher size={32} />}
        label="No data available"
        hint="Faculty load data will appear once batch assignments are configured."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <KpiCard label="Total Faculty" value={totalFaculty} changeDirection="flat" />
        <KpiCard label="Batches Covered" value={totalBatchesCovered} changeDirection="flat" />
        <KpiCard label="Students Covered" value={totalStudentsCovered} changeDirection="flat" />
      </div>

      <div className="apple-card overflow-hidden" style={{ borderRadius: "18px" }}>
        <table>
          <thead>
            <tr>
              <th>Faculty Name</th>
              <th>Subject(s)</th>
              <th>Batches</th>
              <th>Total Students</th>
              <th>Batch Names</th>
            </tr>
          </thead>
          <tbody>
            {faculty.map((f, idx) => (
              <tr key={f.name + idx}>
                <td className="font-heading font-600 text-sm">{f.name}</td>
                <td className="text-sm text-[var(--color-ink-secondary)]">{f.subject || "—"}</td>
                <td className="font-mono text-sm">{f.batchCount}</td>
                <td className="font-mono text-sm">{f.studentCount}</td>
                <td className="text-xs text-[var(--color-ink-secondary)]">
                  {f.batchNames.join(", ") || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DropoutReport({ data }: { data?: ReportData }) {
  const r = data as {
    students?: Array<{
      name: string;
      batchName: string;
      attendancePercent: number;
      feeDue: number;
      riskLevel: "high" | "medium" | "low";
    }>;
    highRiskCount?: number;
    mediumRiskCount?: number;
  } | null | undefined;
  const students = r?.students ?? [];
  const highRiskCount: number = r?.highRiskCount ?? 0;
  const mediumRiskCount: number = r?.mediumRiskCount ?? 0;

  if (students.length === 0) {
    return (
      <EmptyState
        icon={<PiPulse size={32} />}
        label="No data available"
        hint="Dropout risk scores will appear once student activity data accumulates."
      />
    );
  }

  const riskDot = (level: "high" | "medium" | "low") => {
    const color =
      level === "high"
        ? "var(--color-danger)"
        : level === "medium"
        ? "var(--color-warning)"
        : "var(--color-success)";
    return (
      <div
        className="w-2 h-2 rounded-full flex-shrink-0"
        style={{ backgroundColor: color }}
      />
    );
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <KpiCard
          label="High Risk Students"
          value={highRiskCount}
          changeDirection={highRiskCount > 0 ? "down" : "flat"}
        />
        <KpiCard
          label="Medium Risk Students"
          value={mediumRiskCount}
          changeDirection={mediumRiskCount > 0 ? "down" : "flat"}
        />
        <KpiCard label="Total Monitored" value={students.length} changeDirection="flat" />
      </div>

      <div className="apple-card overflow-hidden" style={{ borderRadius: "18px" }}>
        <table>
          <thead>
            <tr>
              <th>Student Name</th>
              <th>Batch</th>
              <th>Attendance %</th>
              <th>Fee Due</th>
              <th>Risk Level</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s, idx) => (
              <tr
                key={s.name + idx}
                style={
                  s.riskLevel === "high"
                    ? { backgroundColor: "rgba(255,59,48,0.03)" }
                    : undefined
                }
              >
                <td>
                  <div className="flex items-center gap-2">
                    {riskDot(s.riskLevel)}
                    <span className="font-heading font-600 text-sm">{s.name}</span>
                  </div>
                </td>
                <td className="text-sm text-[var(--color-ink-secondary)]">{s.batchName}</td>
                <td>
                  <span
                    className="font-mono text-sm font-600"
                    style={{
                      color:
                        s.attendancePercent < 60
                          ? "var(--color-danger)"
                          : s.attendancePercent < 75
                          ? "var(--color-warning)"
                          : "var(--color-success)",
                    }}
                  >
                    {s.attendancePercent}%
                  </span>
                </td>
                <td
                  className="font-mono text-sm"
                  style={{ color: s.feeDue > 0 ? "var(--color-danger)" : "var(--color-ink-muted)" }}
                >
                  {s.feeDue > 0 ? `₹${s.feeDue.toLocaleString("en-IN")}` : "—"}
                </td>
                <td>
                  <span
                    className={cn(
                      "badge",
                      s.riskLevel === "high"
                        ? "badge-danger"
                        : s.riskLevel === "medium"
                        ? "badge-gold"
                        : "badge-neutral"
                    )}
                  >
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

// ─── Main page ────────────────────────────────────────────────────────────────

export default function ReportsPage() {
  const { user, hydrated } = useAuth();
  const [activeReport, setActiveReport] = useState<ReportId | null>(null);
  const [activeCategory, setActiveCategory] = useState<ReportCategory>("All");
  const [reportData, setReportData] = useState<ReportData>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const current = REPORTS.find((r) => r.id === activeReport);

  const fetchReportData = useCallback(async (reportId: ReportId) => {
    const reportConfig = REPORTS.find((r) => r.id === reportId);
    if (!reportConfig?.apiReport) {
      setReportData(null);
      return;
    }
    setLoadingData(true);
    setReportError(null);
    try {
      const res = await fetch(`/api/reports?report=${reportConfig.apiReport}`);
      const json = await res.json().catch(() => null);
      if (res.ok) {
        // withApiHandler wraps the report payload in an API envelope, and the
        // report handler itself returns { report, data }. Report views consume
        // that inner data object (totals, monthly rows, etc.).
        setReportData(json?.data?.data ?? null);
      } else {
        const msg = json?.error || json?.message || `Error ${res.status}`;
        setReportError(msg);
        setReportData(null);
      }
    } catch (e) {
      setReportError("Network error — could not load report.");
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
      revenue: "fees",
      fee_collection: "fees",
      lead_roi: "leads",
      batch_profit: "students",
      exam_perf: "students",
      attendance: "attendance",
      faculty_load: "students",
      dropout: "students",
    };
    const type = typeMap[activeReport] || "students";
    window.open(`/api/export?type=${type}`, "_blank");
  };

  const REPORT_VIEWS: Record<ReportId, React.ReactNode> = {
    revenue: <RevenueReport data={reportData} />,
    lead_roi: <LeadROIReport data={reportData} />,
    batch_profit: <BatchProfitReport data={reportData} />,
    exam_perf: <ExamPerfReport data={reportData} />,
    attendance: <AttendanceReport data={reportData} />,
    faculty_load: <FacultyLoadReport data={reportData} />,
    dropout: <DropoutReport data={reportData} />,
    fee_collection: <FeeCollectionReport data={reportData} />,
  };

  const CATEGORIES: ReportCategory[] = ["All", "Finance", "Academic", "Marketing", "Operations", "Retention"];

  const filteredReports =
    activeCategory === "All" ? REPORTS : REPORTS.filter((r) => r.tag === activeCategory);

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

  // ─── Report detail view ──────────────────────────────────────────────────
  if (activeReport && current) {
    return (
      <div className="max-w-[1100px] mx-auto animate-slide-up">
        {/* Premium header card */}
        <div className="apple-card p-4 sm:p-5 mb-5">
          <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                icon={<PiArrowLeft size={14} />}
                onClick={() => { setActiveReport(null); setReportError(null); }}
              >
                Back
              </Button>
              <div
                className="w-11 h-11 rounded-[14px] flex items-center justify-center flex-shrink-0"
                style={{
                  backgroundColor: `${CATEGORY_COLORS[current.tag]}18`,
                  border: `1px solid ${CATEGORY_COLORS[current.tag]}30`,
                  color: CATEGORY_COLORS[current.tag],
                }}
              >
                {current.icon}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="font-heading font-700 text-xl sm:text-[22px] text-[var(--color-ink)]">
                    {current.title}
                  </h1>
                  <span className={cn("badge flex-shrink-0", TAG_COLORS[current.tag])}>
                    {current.tag}
                  </span>
                </div>
                <p className="text-sm text-[var(--color-ink-secondary)] mt-0.5 hidden sm:block">
                  {current.desc}
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon={<PiDownload size={13} />}
              onClick={handleExport}
            >
              <span className="hidden sm:inline">Export CSV</span>
            </Button>
          </div>
        </div>

        {/* Report content */}
        <div className="overflow-x-auto">
          {loadingData ? (
            <div className="flex items-center justify-center py-12 text-[var(--color-ink-muted)]">
              <PiSpinner size={20} className="animate-spin mr-2" /> Loading report data…
            </div>
          ) : reportError ? (
            <div className="apple-card p-6 text-center">
              <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-3">
                <PiWarning size={24} className="text-red-500" />
              </div>
              <p className="font-semibold text-[var(--color-ink)] mb-1">Could not load report</p>
              <p className="text-sm text-[var(--color-ink-muted)]">{reportError}</p>
              <button
                onClick={() => fetchReportData(activeReport)}
                className="mt-4 text-sm text-[var(--color-primary)] hover:underline"
              >
                Try again
              </button>
            </div>
          ) : (
            REPORT_VIEWS[activeReport]
          )}
        </div>
      </div>
    );
  }

  // ─── Index view ──────────────────────────────────────────────────────────
  return (
    <div className="max-w-[1000px] mx-auto">
      {/* Page header */}
      <div className="mb-5 sm:mb-6 animate-slide-up">
        <div className="flex items-center gap-2 mb-1">
          <PiTrendUp size={22} className="text-[var(--color-primary)]" />
          <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">
            Reports & Analytics
          </h1>
        </div>
        <p className="text-sm text-[var(--color-ink-secondary)] mt-0.5">
          Live business intelligence across finance, academics, and operations
        </p>
      </div>

      {/* Category filter pills */}
      <div className="mb-5 overflow-x-auto pb-1">
        <div className="apple-segmented inline-flex">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={cn(
                "apple-segmented-item whitespace-nowrap",
                activeCategory === cat && "apple-segmented-item-active"
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Report cards grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 stagger-children">
        {filteredReports.map((r) => {
          const catColor = CATEGORY_COLORS[r.tag] ?? "var(--color-primary)";
          return (
            <button
              key={r.id}
              onClick={() => setActiveReport(r.id)}
              className={cn(
                "apple-card apple-press p-5 sm:p-6",
                "flex items-start gap-4 text-left w-full",
                "hover:scale-[1.01] hover:shadow-[0_12px_32px_rgba(0,0,0,0.07)]",
                "group transition-all duration-200"
              )}
            >
              {/* Category icon circle */}
              <div
                className="w-11 h-11 rounded-[14px] flex items-center justify-center flex-shrink-0 transition-all duration-200 group-hover:scale-110"
                style={{
                  backgroundColor: `${catColor}15`,
                  border: `1px solid ${catColor}25`,
                  color: catColor,
                }}
              >
                {r.icon}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <h3 className="font-heading font-600 text-[0.9375rem] text-[var(--color-ink)] leading-snug">
                    {r.title}
                  </h3>
                  <span className={cn("badge flex-shrink-0 mt-0.5", TAG_COLORS[r.tag])}>
                    {r.tag}
                  </span>
                </div>
                <p className="text-xs text-[var(--color-ink-secondary)] leading-relaxed line-clamp-2">
                  {r.desc}
                </p>
                <div className="flex items-center gap-1 mt-3">
                  <span
                    className="text-xs font-heading font-600 opacity-0 group-hover:opacity-100 transition-opacity"
                    style={{ color: catColor }}
                  >
                    View Report
                  </span>
                  <PiArrowRight
                    size={12}
                    className="opacity-0 group-hover:opacity-100 transition-opacity"
                    style={{ color: catColor }}
                  />
                </div>
              </div>
            </button>
          );
        })}

        {filteredReports.length === 0 && (
          <div className="col-span-2 text-center py-12 text-[var(--color-ink-muted)] text-sm">
            No reports in this category yet.
          </div>
        )}
      </div>
    </div>
  );
}
