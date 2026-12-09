"use client";
import React, { useEffect, useState } from "react";
import { getAttendanceColor } from "@/lib/utils";

const statusColor: Record<string, string> = {
  present: "var(--color-success)",
  absent: "var(--color-danger)",
  late: "var(--color-gold)",
  excused: "var(--color-info)",
  holiday: "var(--color-hairline-strong)",
};

export default function PortalAttendancePage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/portal/attendance", { credentials: "include" });
        const json = await res.json();
        if (json.success) setData(json.data);
        else setError(json.error?.message || "Failed to load attendance");
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <div className="py-10 text-center text-sm text-[var(--color-ink-muted)]">Loading attendance...</div>;
  if (error) return <div className="py-10 text-center text-sm text-[var(--color-danger)]">{error}</div>;
  if (!data) return <div className="py-10 text-center text-sm text-[var(--color-ink-muted)]">No attendance records yet.</div>;

  const { present, absent, late, total, percent, history } = data;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-heading font-700 text-[22px] text-[var(--color-ink)]">Attendance</h2>
        <p className="text-sm text-[var(--color-ink-secondary)] mt-1">Real records from your institute</p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Overall %", value: `${percent}%`, color: getAttendanceColor(percent) },
          { label: "Present", value: `${present}`, color: "var(--color-success)" },
          { label: "Absent", value: `${absent}`, color: "var(--color-danger)" },
          { label: "Late", value: `${late}`, color: "var(--color-gold-text)" },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
            <p className="text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)]">{label}</p>
            <p className="font-mono font-500 text-xl mt-1" style={{ color }}>{value}</p>
          </div>
        ))}
      </div>

      {percent < 75 && total > 0 && (
        <div className="bg-[var(--color-danger-light)] border border-[rgba(179,67,45,0.2)] rounded-[var(--radius-sm)] px-4 py-3 text-sm text-[var(--color-danger)]">
          ⚠ Your attendance is below the 75% minimum required. Please attend classes regularly.
        </div>
      )}

      {/* Calendar / History */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
        <h3 className="font-heading font-600 text-sm text-[var(--color-ink)] mb-4">Attendance History {total > 0 ? `(${total} days)` : ""}</h3>
        {history.length === 0 ? (
          <p className="text-sm text-[var(--color-ink-muted)]">No attendance marked yet. Ask your teacher to mark attendance.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1">
              {history.map((r: any) => (
                <div
                  key={r.date + r.status}
                  title={`${r.date} — ${r.status}`}
                  className="w-4 h-4 rounded-[3px] transition-all duration-100 hover:scale-125 cursor-default"
                  style={{ backgroundColor: statusColor[r.status] || "var(--color-hairline)" }}
                />
              ))}
            </div>
            <div className="flex items-center gap-4 mt-4 pt-3 border-t border-[var(--color-hairline)]">
              {[
                { label: "Present", color: "var(--color-success)" },
                { label: "Late", color: "var(--color-gold)" },
                { label: "Absent", color: "var(--color-danger)" },
              ].map(({ label, color }) => (
                <span key={label} className="flex items-center gap-1.5 text-xs text-[var(--color-ink-secondary)]">
                  <span className="w-3 h-3 rounded-[2px]" style={{ backgroundColor: color }} />
                  {label}
                </span>
              ))}
            </div>
            {/* List */}
            <div className="mt-4 space-y-1 max-h-64 overflow-auto pr-1">
              {history.slice().reverse().slice(0, 30).map((r: any) => (
                <div key={r.date} className="flex items-center justify-between py-1.5 border-b border-[var(--color-hairline)] last:border-0 text-xs">
                  <span className="font-mono text-[var(--color-ink-secondary)]">{r.date}</span>
                  <span className="capitalize font-heading font-600" style={{ color: statusColor[r.status] }}>{r.status}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
