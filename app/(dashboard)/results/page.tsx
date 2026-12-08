"use client";
import React, { useState, useEffect, useCallback } from "react";
import { cn, formatDate } from "@/lib/utils";
import { CustomSelect } from "@/components/ui/custom-select";
import { useAuth } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plans";
import { PlanLockCard } from "@/components/billing/PlanLockCard";
import { PiTrophy } from "react-icons/pi";

// ── Types ────────────────────────────────────────────────────────────────────

interface ExamResultRow {
  studentId: string;
  studentName: string;
  marksObtained: number;
  isAbsent: boolean;
  percent: number | null;
  passed: boolean;
}

interface ExamSummary {
  examId: string;
  examTitle: string;
  subject: string;
  batchId: string;
  batchName: string;
  examDate: string;
  totalMarks: number;
  passingMarks: number;
  results: ExamResultRow[];
}

interface ResultsSummary {
  totalExams: number;
  totalStudentsAssessed: number;
  averageScore: number;
  passRate: number;
}

interface ResultsData {
  exams: ExamSummary[];
  summary: ResultsSummary;
}

// ── Flat row for the table ───────────────────────────────────────────────────

interface FlatRow {
  studentId: string;
  studentName: string;
  batchName: string;
  examTitle: string;
  subject: string;
  examDate: string;
  marksObtained: number;
  totalMarks: number;
  percent: number | null;
  isAbsent: boolean;
  passed: boolean;
}

// ── Top performer aggregate ──────────────────────────────────────────────────

interface Performer {
  studentId: string;
  studentName: string;
  avgPercent: number;
  examCount: number;
}

function computeTopPerformers(exams: ExamSummary[]): Performer[] {
  const map = new Map<
    string,
    { name: string; percents: number[] }
  >();

  for (const exam of exams) {
    for (const r of exam.results) {
      if (!r.isAbsent && r.percent !== null) {
        const entry = map.get(r.studentId) ?? {
          name: r.studentName,
          percents: [],
        };
        entry.percents.push(r.percent);
        map.set(r.studentId, entry);
      }
    }
  }

  const performers: Performer[] = [];
  map.forEach((v, studentId) => {
    const avg =
      v.percents.reduce((a, b) => a + b, 0) / v.percents.length;
    performers.push({
      studentId,
      studentName: v.name,
      avgPercent: parseFloat(avg.toFixed(1)),
      examCount: v.percents.length,
    });
  });

  return performers.sort((a, b) => b.avgPercent - a.avgPercent).slice(0, 5);
}

const RANK_MEDALS = ["🥇", "🥈", "🥉", "4", "5"];

// ── Stat card helper ─────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 text-center">
      <span className="text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] block mb-1">
        {label}
      </span>
      <span className="font-mono font-700 text-xl text-[var(--color-ink)]">
        {value}
      </span>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function ResultsPage() {
  const { user, hydrated } = useAuth();
  const [data, setData] = useState<ResultsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedBatch, setSelectedBatch] = useState("");

  // Plan gate
  if (
    hydrated &&
    !hasPlanFeature(
      user?.subscriptionPlan,
      user?.subscriptionStatus,
      user?.subscriptionExpiresAt,
      "examsAndResults"
    )
  ) {
    return (
      <PlanLockCard
        title="Results is a Paid Feature"
        description="Track student performance across all tests and batches from the Starter plan (₹50/month)."
        requiredPlanLabel="Starter Plan (₹50/mo) & Above"
      />
    );
  }

  // eslint-disable-next-line react-hooks/rules-of-hooks
  const fetchData = useCallback(async (batchId: string) => {
    setLoading(true);
    try {
      const url = batchId
        ? `/api/results?batchId=${encodeURIComponent(batchId)}`
        : "/api/results";
      const res = await fetch(url);
      const json = await res.json();
      if (json.success) {
        setData(json.data as ResultsData);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    fetchData(selectedBatch);
  }, [fetchData, selectedBatch]);

  // Derive batch options from current full data (always fetch without filter
  // to build full list; apply filter only on table rows)
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const [allData, setAllData] = useState<ResultsData | null>(null);
  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    if (!selectedBatch) {
      setAllData(data);
    }
  }, [data, selectedBatch]);

  const batchOptions = React.useMemo(() => {
    const source = allData ?? data;
    if (!source) return [];
    const seen = new Map<string, string>();
    for (const e of source.exams) {
      if (e.batchId && e.batchName && !seen.has(e.batchId)) {
        seen.set(e.batchId, e.batchName);
      }
    }
    return [
      { value: "", label: "All Batches" },
      ...Array.from(seen.entries()).map(([id, name]) => ({
        value: id,
        label: name,
      })),
    ];
  }, [allData, data]);

  // Flatten rows for table
  const flatRows: FlatRow[] = React.useMemo(() => {
    if (!data) return [];
    const rows: FlatRow[] = [];
    for (const exam of data.exams) {
      for (const r of exam.results) {
        rows.push({
          studentId: r.studentId,
          studentName: r.studentName,
          batchName: exam.batchName,
          examTitle: exam.examTitle,
          subject: exam.subject,
          examDate: exam.examDate,
          marksObtained: r.marksObtained,
          totalMarks: exam.totalMarks,
          percent: r.percent,
          isAbsent: r.isAbsent,
          passed: r.passed,
        });
      }
    }
    return rows;
  }, [data]);

  const topPerformers = React.useMemo(
    () => computeTopPerformers(data?.exams ?? []),
    [data]
  );

  const summary = data?.summary;

  return (
    <div className="max-w-[1200px] mx-auto">
      {/* Header */}
      <div className="mb-4 sm:mb-6">
        <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">
          Results
        </h1>
        <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
          Student performance across all tests and batches
        </p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-6 h-6 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
        </div>
      ) : data?.exams.length === 0 ? (
        <div className="text-center py-20 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8">
          <PiTrophy
            size={32}
            className="mx-auto text-[var(--color-ink-muted)] mb-2"
          />
          <p className="font-heading font-600 text-sm text-[var(--color-ink)]">
            No results yet
          </p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1">
            Schedule tests and enter marks on the Tests page to see results
            here.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Summary bar */}
          {summary && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <StatCard label="Total Tests" value={summary.totalExams} />
              <StatCard
                label="Students Assessed"
                value={summary.totalStudentsAssessed}
              />
              <StatCard
                label="Avg Score %"
                value={`${summary.averageScore}%`}
              />
              <StatCard label="Pass Rate %" value={`${summary.passRate}%`} />
            </div>
          )}

          {/* Batch filter */}
          <div className="flex items-center gap-3">
            <span className="text-xs font-heading font-600 text-[var(--color-ink-muted)] whitespace-nowrap">
              Filter by batch:
            </span>
            <div className="w-56">
              <CustomSelect
                value={selectedBatch}
                onChange={(val) => setSelectedBatch(val)}
                options={batchOptions}
              />
            </div>
          </div>

          {/* Results table */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
            <div className="p-3 bg-[var(--color-canvas)] border-b border-[var(--color-hairline)] flex justify-between items-center text-xs">
              <span className="font-heading font-600 text-[var(--color-ink)]">
                All Results
              </span>
              <span className="text-[var(--color-ink-muted)]">
                {flatRows.length} records
              </span>
            </div>

            {flatRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--color-ink-muted)]">
                No result records found for the selected batch.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-hairline)] text-left text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)]">
                      <th className="py-2.5 px-4">Student Name</th>
                      <th className="py-2.5 px-4">Batch</th>
                      <th className="py-2.5 px-4">Test Name</th>
                      <th className="py-2.5 px-4">Subject</th>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Marks</th>
                      <th className="py-2.5 px-4">%</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-hairline)]">
                    {flatRows.map((row, idx) => (
                      <tr
                        key={`${row.studentId}-${row.examTitle}-${idx}`}
                        className="hover:bg-[var(--color-canvas)] transition-colors"
                      >
                        <td className="py-2.5 px-4 font-heading font-600 text-[var(--color-ink)] whitespace-nowrap">
                          {row.studentName}
                        </td>
                        <td className="py-2.5 px-4 text-[var(--color-ink-secondary)] whitespace-nowrap">
                          {row.batchName}
                        </td>
                        <td className="py-2.5 px-4 text-[var(--color-ink)] whitespace-nowrap max-w-[180px] truncate">
                          {row.examTitle}
                        </td>
                        <td className="py-2.5 px-4 text-[var(--color-ink-secondary)]">
                          {row.subject}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[var(--color-ink-muted)] whitespace-nowrap">
                          {formatDate(row.examDate)}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[var(--color-ink)]">
                          {row.isAbsent
                            ? "Absent"
                            : `${row.marksObtained} / ${row.totalMarks}`}
                        </td>
                        <td className="py-2.5 px-4 font-mono">
                          {row.percent !== null ? `${row.percent}%` : "—"}
                        </td>
                        <td className="py-2.5 px-4">
                          {row.isAbsent ? (
                            <span className="badge badge-neutral text-[10px]">
                              ABSENT
                            </span>
                          ) : row.passed ? (
                            <span className="badge badge-success text-[10px]">
                              PASSED
                            </span>
                          ) : (
                            <span className="badge badge-danger text-[10px]">
                              FAILED
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Top Performers */}
          {topPerformers.length > 0 && (
            <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
              <div className="flex items-center gap-2 mb-3">
                <PiTrophy
                  size={16}
                  className="text-[var(--color-gold-text)]"
                />
                <h3 className="font-heading font-700 text-sm text-[var(--color-ink)]">
                  Top Performers
                </h3>
              </div>
              <div className="space-y-2">
                {topPerformers.map((p, i) => (
                  <div
                    key={p.studentId}
                    className={cn(
                      "flex items-center justify-between px-3 py-2 rounded-[var(--radius-sm)]",
                      i === 0 ? "bg-[var(--color-gold-light)]" : "bg-[var(--color-canvas)]"
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-base w-6 text-center leading-none">
                        {RANK_MEDALS[i]}
                      </span>
                      <span className="font-heading font-600 text-sm text-[var(--color-ink)]">
                        {p.studentName}
                      </span>
                      <span className="text-[10px] text-[var(--color-ink-muted)]">
                        ({p.examCount} test{p.examCount !== 1 ? "s" : ""})
                      </span>
                    </div>
                    <span
                      className={cn(
                        "font-mono font-700 text-sm",
                        i === 0
                          ? "text-[var(--color-gold-text)]"
                          : "text-[var(--color-ink)]"
                      )}
                    >
                      {p.avgPercent}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
