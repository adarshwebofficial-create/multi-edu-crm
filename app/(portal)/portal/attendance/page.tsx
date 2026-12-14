"use client";

import React, { useEffect, useMemo, useState } from "react";
import { getAttendanceColor } from "@/lib/utils";
import { ContributionCalendar, type AttendanceCalendarEntry, type AttendanceDayStatus } from "@/components/attendance/ContributionCalendar";

type HistoryItem = {
  date: string;
  status: AttendanceDayStatus;
  remarks?: string;
  holidayName?: string;
  batchId?: string;
  batchName?: string;
  course?: string;
  subject?: string;
};

const dateMonth = (date: string) => date.slice(0, 7);
const dateLabel = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

function calendarStatus(items: HistoryItem[]): AttendanceDayStatus {
  if (items.every((item) => item.status === "holiday")) return "holiday";
  const attendance = items.filter((item) => item.status !== "holiday");
  const statuses = new Set(attendance.map((item) => item.status));
  return statuses.size === 1 ? attendance[0]?.status || "present" : "mixed";
}

export default function PortalAttendancePage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));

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

  const history: HistoryItem[] = data?.history || [];
  const entries = useMemo<AttendanceCalendarEntry[]>(() => {
    const byDate = new Map<string, HistoryItem[]>();
    history.filter((item) => dateMonth(item.date) === month).forEach((item) => {
      if (!byDate.has(item.date)) byDate.set(item.date, []);
      byDate.get(item.date)!.push(item);
    });
    return Array.from(byDate.entries()).map(([date, items]) => ({
      date,
      status: calendarStatus(items),
      summary: `${items.length} ${items.length === 1 ? "class" : "classes"}`,
    }));
  }, [history, month]);
  const selectedItems = history.filter((item) => item.date === selectedDate);

  if (loading) return <div className="py-10 text-center text-sm text-[var(--color-ink-muted)]">Loading attendance...</div>;
  if (error) return <div className="py-10 text-center text-sm text-[var(--color-danger)]">{error}</div>;
  if (!data) return <div className="py-10 text-center text-sm text-[var(--color-ink-muted)]">No attendance records yet.</div>;

  const { present, absent, late, leave = 0, holiday = 0, total, percent } = data;

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#1E40AF]">My learning record</p>
          <h2 className="font-heading text-[22px] font-700 text-[var(--color-ink)] sm:text-2xl">Attendance</h2>
          <p className="mt-1 text-sm text-[var(--color-ink-secondary)]">Your class-by-class attendance, month by month.</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {[
            { label: "Attendance", value: `${percent}%`, color: getAttendanceColor(percent) },
            { label: "Classes", value: total, color: "var(--color-ink)" },
            { label: "Present", value: present + late, color: "#168A55" },
            { label: "Absent", value: absent, color: "#75808D" },
            { label: "Leave", value: leave, color: "#D9762D" },
            { label: "Holidays", value: holiday, color: "#5868CF" },
          ].map((stat) => (
            <div key={stat.label} className="min-w-[66px] rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-2 shadow-sm">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">{stat.label}</p>
              <p className="mt-0.5 font-mono text-base font-bold" style={{ color: stat.color }}>{stat.value}</p>
            </div>
          ))}
        </div>
      </div>

      {percent < 75 && total > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          Your attendance is below the 75% minimum. Please attend upcoming classes regularly.
        </div>
      )}

      <ContributionCalendar month={month} entries={entries} selectedDate={selectedDate} onSelectDate={setSelectedDate} onMonthChange={(nextMonth) => { setMonth(nextMonth); setSelectedDate(`${nextMonth}-01`); }} />

      <section aria-live="polite" className="overflow-hidden rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-surface)] shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-hairline)] px-4 py-3 sm:px-5">
          <div>
            <h3 className="text-sm font-semibold text-[var(--color-ink)]">{dateLabel(selectedDate)}</h3>
            <p className="text-xs text-[var(--color-ink-muted)]">{selectedItems.length ? `${selectedItems.length} class record${selectedItems.length === 1 ? "" : "s"}` : "No class or attendance record for this day"}</p>
          </div>
          <div className="flex gap-3 text-[10px] text-[var(--color-ink-muted)]">
            <span>{leave} leave</span><span>{holiday} holidays</span>
          </div>
        </div>
        {selectedItems.length === 0 ? (
          <p className="px-5 py-6 text-sm text-[var(--color-ink-muted)]">There is no class recorded on this date.</p>
        ) : (
          <div className="divide-y divide-[var(--color-hairline)]">
            {selectedItems.map((item, index) => {
              const holidayRecord = item.status === "holiday";
              const color = holidayRecord ? "#5868CF" : item.status === "present" ? "#168A55" : item.status === "absent" ? "#75808D" : item.status === "late" || item.status === "excused" ? "#D9762D" : "#1685A8";
              return (
                <article key={`${item.batchId || item.batchName}-${index}`} className="flex items-start justify-between gap-4 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--color-ink)]">{item.batchName || "Class"}</p>
                    <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">{[item.course, item.subject].filter(Boolean).join(" · ") || "Institute class"}</p>
                    {(item.remarks || item.holidayName) && <p className="mt-1.5 text-xs text-[var(--color-ink-secondary)]">{item.holidayName || item.remarks}</p>}
                  </div>
                  <span className="shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider" style={{ color, backgroundColor: `${color}12`, borderColor: `${color}40` }}>
                    {holidayRecord ? "Holiday" : item.status === "excused" ? "Leave" : item.status}
                  </span>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
