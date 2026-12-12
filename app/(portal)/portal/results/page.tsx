"use client";
import React, { useEffect, useState } from "react";
import { formatDate } from "@/lib/utils";

export default function PortalResultsPage() {
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/portal/results", { credentials: "include" });
        const json = await res.json();
        if (json.success) setResults(json.data || []);
        else setError(json.error?.message || "Failed to load results");
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <div className="py-10 text-center text-sm text-[var(--color-ink-muted)]">Loading results...</div>;
  if (error) return <div className="py-10 text-center text-sm text-[var(--color-danger)]">{error}</div>;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-heading font-700 text-[22px] text-[var(--color-ink)]">Results</h2>
        <p className="text-sm text-[var(--color-ink-secondary)] mt-1">Your test scores and rankings</p>
      </div>

      {results.length > 0 ? (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
          <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th>Test</th>
                <th>Date</th>
                <th>Score</th>
                <th>%</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r: any) => (
                <tr key={r.examId}>
                  <td>
                    <p className="font-body font-500 text-sm text-[var(--color-ink)]">{r.title}</p>
                    <p className="text-[11px] text-[var(--color-ink-muted)]">{r.subject}</p>
                  </td>
                  <td className="font-mono text-xs text-[var(--color-ink-muted)]">{formatDate(r.examDate)}</td>
                  <td className="font-mono text-sm font-500 text-[var(--color-ink)]">
                    {r.published === false ? "—" : r.isAbsent ? "Absent" : <>{r.marksObtained}<span className="text-[var(--color-ink-muted)]">/{r.totalMarks}</span></>}
                  </td>
                  <td>
                    <span className="font-mono text-sm font-500" style={{
                      color: r.published === false ? "var(--color-ink-muted)" : r.isAbsent ? "var(--color-ink-muted)" : r.percent >= 80 ? "var(--color-success)" : r.percent >= 60 ? "var(--color-gold-text)" : "var(--color-danger)"
                    }}>
                      {r.published === false ? "—" : r.isAbsent ? "—" : `${r.percent}%`}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${r.published === false ? "badge-neutral" : r.status === "pass" ? "badge-success" : r.status === "fail" ? "badge-danger" : "badge-neutral"}`}>
                      {r.published === false ? "Pending" : r.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      ) : (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-12 text-center">
          <p className="text-sm text-[var(--color-ink-muted)]">No results published yet.</p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1">Results will appear here once faculty publishes marks.</p>
        </div>
      )}
    </div>
  );
}
