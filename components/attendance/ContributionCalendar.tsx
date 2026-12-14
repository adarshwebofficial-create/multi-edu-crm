"use client";

import React from "react";
import { PiCaretLeft, PiCaretRight, PiCalendarBlank } from "react-icons/pi";
import { cn } from "@/lib/utils";

export type AttendanceDayStatus = "present" | "absent" | "late" | "excused" | "holiday" | "mixed";

export interface AttendanceCalendarEntry {
  date: string;
  status: AttendanceDayStatus;
  summary?: string;
}

interface ContributionCalendarProps {
  month: string;
  entries: AttendanceCalendarEntry[];
  selectedDate?: string | null;
  onSelectDate: (date: string) => void;
  onMonthChange: (month: string) => void;
  busy?: boolean;
}

const statusClasses: Record<AttendanceDayStatus, string> = {
  present: "bg-[#22A86B] border-[#198958] text-white hover:bg-[#15965A]",
  absent: "bg-[#AAB2BD] border-[#929BA7] text-white hover:bg-[#929BA7]",
  late: "bg-[#F1B64A] border-[#D99B2B] text-[#563800] hover:bg-[#E9A82E]",
  excused: "bg-[#F08B42] border-[#D97329] text-white hover:bg-[#DE712B]",
  holiday: "bg-[#6374D9] border-[#4E5DC0] text-white hover:bg-[#5063CE]",
  mixed: "bg-[#1685A8] border-[#0F6F8E] text-white hover:bg-[#0D789A]",
};

const statusLabels: Record<AttendanceDayStatus, string> = {
  present: "Present",
  absent: "Absent",
  late: "Late",
  excused: "Leave",
  holiday: "Holiday",
  mixed: "Mixed attendance",
};

const pad = (value: number) => String(value).padStart(2, "0");
const toMonthKey = (year: number, monthIndex: number) => `${year}-${pad(monthIndex + 1)}`;

export function ContributionCalendar({ month, entries, selectedDate, onSelectDate, onMonthChange, busy }: ContributionCalendarProps) {
  const [year, monthIndex] = month.split("-").map(Number);
  const firstWeekday = new Date(year, monthIndex - 1, 1).getDay();
  const daysInMonth = new Date(year, monthIndex, 0).getDate();
  const entryMap = new Map(entries.map((entry) => [entry.date, entry]));
  const monthLabel = new Date(year, monthIndex - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const cells = Array.from({ length: Math.ceil((firstWeekday + daysInMonth) / 7) * 7 }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day > 0 && day <= daysInMonth ? day : null;
  });

  function shiftMonth(amount: number) {
    const date = new Date(year, monthIndex - 1 + amount, 1);
    onMonthChange(toMonthKey(date.getFullYear(), date.getMonth()));
  }

  const legend: Array<{ status: AttendanceDayStatus | "empty"; label: string }> = [
    { status: "present", label: "Present" },
    { status: "absent", label: "Absent" },
    { status: "late", label: "Late" },
    { status: "excused", label: "Leave" },
    { status: "holiday", label: "Holiday" },
    { status: "empty", label: "No class" },
  ];

  return (
    <section aria-label="Monthly attendance calendar" className="overflow-hidden rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-surface)] shadow-[0_8px_24px_rgba(15,23,42,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-hairline)] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF1FF] text-[#1E40AF]"><PiCalendarBlank size={18} /></span>
          <div>
            <h3 className="text-sm font-semibold text-[var(--color-ink)]">Attendance history</h3>
            <p className="text-[11px] text-[var(--color-ink-muted)]">Choose a day to see its class details</p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-1">
          <button type="button" onClick={() => shiftMonth(-1)} aria-label="Previous month" className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-secondary)] hover:bg-white hover:text-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"><PiCaretLeft size={16} /></button>
          <span className="min-w-32 text-center text-sm font-semibold text-[var(--color-ink)]">{monthLabel}</span>
          <button type="button" onClick={() => shiftMonth(1)} aria-label="Next month" className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-ink-secondary)] hover:bg-white hover:text-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"><PiCaretRight size={16} /></button>
        </div>
      </div>

      <div className="p-3 sm:p-5">
        <div className={cn("transition-opacity", busy && "opacity-50")} aria-busy={busy}>
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2" role="grid" aria-label={monthLabel}>
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <div key={day} role="columnheader" className="pb-1 text-center text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)] sm:text-[11px]">{day}</div>)}
            {cells.map((day, index) => {
              if (!day) return <div key={`blank-${index}`} aria-hidden="true" className="min-h-10 rounded-xl sm:min-h-12" />;
              const date = `${month}-${pad(day)}`;
              const entry = entryMap.get(date);
              const isSelected = selectedDate === date;
              const isToday = date === new Date().toISOString().slice(0, 10);
              const label = entry ? `${date}: ${statusLabels[entry.status]}${entry.summary ? `, ${entry.summary}` : ""}` : `${date}: no class marked`;
              return (
                <button
                  key={date}
                  type="button"
                  role="gridcell"
                  aria-label={label}
                  aria-pressed={isSelected}
                  title={label}
                  onClick={() => onSelectDate(date)}
                  className={cn(
                    "group relative flex min-h-10 flex-col items-center justify-center rounded-xl border text-xs font-semibold transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] focus-visible:ring-offset-2 sm:min-h-12",
                    entry ? statusClasses[entry.status] : "border-[var(--color-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink-muted)] hover:border-[#98A9C7] hover:bg-white",
                    isSelected && "z-10 scale-[1.04] ring-2 ring-[#1E40AF] ring-offset-2",
                    isToday && !isSelected && "after:absolute after:right-1.5 after:top-1.5 after:h-1.5 after:w-1.5 after:rounded-full after:bg-[#1E40AF] after:ring-2 after:ring-white"
                  )}
                >
                  <span>{day}</span>
                  {entry?.summary && <span className="mt-0.5 max-w-full truncate px-1 text-[8px] font-medium opacity-90 sm:text-[9px]">{entry.summary}</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--color-hairline)] pt-3">
          <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">Legend</span>
          {legend.map(({ status, label }) => (
            <span key={status} className="inline-flex items-center gap-1.5 text-[10px] text-[var(--color-ink-secondary)]">
              <span className={cn("h-3 w-3 rounded-[4px] border", status === "empty" ? "border-[var(--color-hairline)] bg-[var(--color-canvas)]" : statusClasses[status])} aria-hidden="true" />
              {label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
