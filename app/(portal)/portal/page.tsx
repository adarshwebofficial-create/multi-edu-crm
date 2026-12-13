"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { cn, formatDate, getAttendanceColor } from "@/lib/utils";
import {
  PiCalendarCheck, PiCurrencyInr, PiExam, PiBell,
  PiArrowRight, PiTrophy,
} from "react-icons/pi";

export default function PortalOverviewPage() {
  const [me, setMe] = useState<any>(null);
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [meRes, resultsRes] = await Promise.all([
          fetch("/api/portal/me", { credentials: "include" }),
          fetch("/api/portal/results", { credentials: "include" }),
        ]);
        const meJson = await meRes.json();
        const resJson = await resultsRes.json();
        if (meJson.success) {
          setMe(meJson.data);
          if (meJson.data?.student?.importedAccount) {
            const key = "wb_dismissed_" + meJson.data.student.id;
            if (!localStorage.getItem(key)) setShowWelcomeBanner(true);
          }
        } else {
          setError(meJson.error?.message || "Failed to load");
        }
        if (resJson.success) setResults(resJson.data || []);
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return <div className="py-10 text-center text-sm text-[var(--color-ink-muted)]">Loading portal...</div>;
  }
  if (error || !me) {
    return <div className="py-10 text-center text-sm text-[var(--color-danger)]">{error || "Student profile not found. Please contact institute."}</div>;
  }

  const student = me.student;
  const batch = me.batch;
  const fees = me.fees;
  const attendance = me.attendance;
  const lastResult = me.lastResult;

  const nextPending = fees?.installments?.find((i: any) => i.status === "pending" || i.status === "overdue" || i.status === "unpaid");

  return (
    <div className="space-y-5">
      {/* Welcome */}
      <div>
        <h1 className="font-heading font-700 text-[24px] text-[var(--color-ink)]">
          Good morning, {student.firstName} 👋
        </h1>
        <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
          {new Date().toLocaleDateString("en-IN", {
            weekday: "long", day: "numeric", month: "long", year: "numeric",
          })}
        </p>
      </div>

      {/* Welcome banner for imported accounts */}
      {showWelcomeBanner && (
        <div className="bg-[#007AFF]/10 border border-[#007AFF]/20 rounded-[14px] p-4 flex items-start justify-between gap-4">
          <p className="text-sm text-[var(--color-ink)]">
            <span className="font-heading font-700">Welcome to {me.student.instituteName || "your coaching"}!</span>{" "}
            Aapka account institute ne set up kiya hai. Ab aap apna portal dekh sakte hain.
          </p>
          <button
            onClick={() => {
              localStorage.setItem("wb_dismissed_" + me.student.id, "1");
              setShowWelcomeBanner(false);
            }}
            className="flex-shrink-0 text-xs font-heading font-600 text-[#007AFF] hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Quick stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          {
            label: "Attendance",
            value: `${attendance.percent}%`,
            color: getAttendanceColor(attendance.percent),
            icon: <PiCalendarCheck size={16} />,
            sub: attendance.percent >= 75 ? "Above minimum" : "⚠ Below 75%",
            href: "/portal/attendance",
          },
          {
            label: "Last Score",
            value: lastResult ? `${lastResult.marksObtained}/${lastResult.totalMarks}` : "—",
            color: "var(--color-ink)",
            icon: <PiExam size={16} />,
            sub: lastResult ? `${Math.round((lastResult.marksObtained / lastResult.totalMarks) * 100)}%` : "No results yet",
            href: "/portal/results",
          },
          {
            label: "Fees Due",
            value: !fees ? "—" : fees.dueAmount === 0 ? "Nil" : `₹${(fees.dueAmount / 1000).toFixed(0)}K`,
            color: !fees || fees.dueAmount === 0 ? "var(--color-success)" : "var(--color-danger)",
            icon: <PiCurrencyInr size={16} />,
            sub: !fees ? "No fee plan" : fees.dueAmount === 0 ? "All clear" : nextPending ? `Due ${formatDate(nextPending.dueDate)}` : "",
            href: "/portal/fees",
          },
          {
            label: "Batch",
            value: batch?.name ? batch.name.split(" ").slice(0, 2).join(" ") : "—",
            color: "var(--color-info)",
            icon: <PiBell size={16} />,
            sub: batch?.course || student.stream || "—",
            href: "/portal/attendance",
          },
        ].map(({ label, value, color, icon, sub, href }) => (
          <Link key={label} href={href}>
            <div className={cn(
              "bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4",
              "hover:border-[var(--color-hairline-strong)] hover:translate-y-[-1px] transition-all duration-150"
            )}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)]">
                  {label}
                </span>
                <span style={{ color }} className="opacity-70">{icon}</span>
              </div>
              <p className="font-mono font-500 text-xl" style={{ color }}>{value}</p>
              <p className="text-[11px] text-[var(--color-ink-muted)] mt-1 truncate">{sub}</p>
            </div>
          </Link>
        ))}
      </div>

      {/* Batch info + recent results */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Batch */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
          <h3 className="font-heading font-600 text-sm text-[var(--color-ink)] mb-3">My Batch</h3>
          {batch ? (
            <>
              <div className="mb-3 pb-3 border-b border-[var(--color-hairline)]">
                <p className="font-body font-500 text-sm text-[var(--color-ink)]">{batch.name}</p>
                <p className="font-mono text-xs text-[var(--color-ink-muted)] mt-0.5">{batch.course} {batch.stream ? `· ${batch.stream}` : ""}</p>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-[var(--color-ink-secondary)]">Days: {batch.daysOfWeek?.join(", ") || "—"}</span>
                  {batch.timing && <span className="font-mono text-xs text-[var(--color-ink-muted)]">{batch.timing}</span>}
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-[var(--color-ink-muted)]">No batch assigned yet.</p>
          )}
        </div>

        {/* Recent results */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-heading font-600 text-sm text-[var(--color-ink)]">Recent Results</h3>
            <Link href="/portal/results" className="flex items-center gap-1 text-xs text-[var(--color-gold-text)] font-heading font-600 hover:underline">
              All <PiArrowRight size={11} />
            </Link>
          </div>
          {results.length > 0 ? (
            <div className="space-y-0">
              {results.slice(0, 4).map((r: any) => (
                <div key={r.examId} className="flex items-center gap-3 py-2.5 border-b border-[var(--color-hairline)] last:border-0">
                  {r.percent >= 90 && <PiTrophy size={14} className="text-[var(--color-gold-text)] flex-shrink-0" />}
                  <div className="flex-1 min-w-0">
                    <p className="font-body text-sm font-500 text-[var(--color-ink)] truncate">{r.title}</p>
                    <p className="font-mono text-[10px] text-[var(--color-ink-muted)]">
                      {formatDate(r.examDate)} · {r.subject}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="font-mono text-sm font-500" style={{
                      color: r.status === "absent" ? "var(--color-ink-muted)" : r.percent >= 80 ? "var(--color-success)" : r.percent >= 60 ? "var(--color-gold-text)" : "var(--color-danger)"
                    }}>
                      {r.isAbsent ? "Absent" : `${r.marksObtained}/${r.totalMarks}`}
                    </p>
                    <p className="font-mono text-[10px] text-[var(--color-ink-muted)]">{r.isAbsent ? "—" : `${r.percent}%`}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[var(--color-ink-muted)]">No results published yet.</p>
          )}
        </div>
      </div>

      {/* Fee summary */}
      {fees && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-heading font-600 text-sm text-[var(--color-ink)]">Fee Status</h3>
            <Link href="/portal/fees" className="flex items-center gap-1 text-xs text-[var(--color-gold-text)] font-heading font-600 hover:underline">
              View ledger <PiArrowRight size={11} />
            </Link>
          </div>
          <div className="mb-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs text-[var(--color-ink-secondary)]">Payment Progress</span>
              <span className="font-mono text-xs font-500 text-[var(--color-ink)]">
                {Math.round((fees.paidAmount / fees.totalAmount) * 100)}% paid
              </span>
            </div>
            <div className="h-2 bg-[var(--color-canvas)] rounded-full border border-[var(--color-hairline)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--color-success)] transition-all duration-700"
                style={{ width: `${Math.round((fees.paidAmount / fees.totalAmount) * 100)}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-6">
            {[
              { label: "Total", value: `₹${(fees.totalAmount / 1000).toFixed(0)}K`, color: "var(--color-ink)" },
              { label: "Paid", value: `₹${(fees.paidAmount / 1000).toFixed(0)}K`, color: "var(--color-success)" },
              { label: "Pending", value: `₹${(fees.dueAmount / 1000).toFixed(0)}K`, color: fees.dueAmount > 0 ? "var(--color-danger)" : "var(--color-ink-muted)" },
            ].map(({ label, value, color }) => (
              <div key={label}>
                <p className="text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)]">{label}</p>
                <p className="font-mono text-base font-500 mt-0.5" style={{ color }}>{value}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
