"use client";
import React, { useState, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { PiArrowRight, PiCaretDown } from "react-icons/pi";

interface TimeRangePickerProps {
  value: string; // e.g. "04:00 PM - 06:30 PM"
  onChange: (value: string) => void;
  label?: string;
  error?: string;
  className?: string;
}

const HOURS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
const MINUTES = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"];

const PRESETS = [
  { label: "Morning", timing: "09:00 AM - 12:00 PM" },
  { label: "Afternoon", timing: "01:00 PM - 03:30 PM" },
  { label: "Evening", timing: "04:00 PM - 06:30 PM" },
  { label: "Late Eve", timing: "06:30 PM - 09:00 PM" },
];

function parseTime(str: string) {
  const match = str.match(/(\d{1,2}):(\d{2})\s*(AM|PM)\s*-\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (match) {
    return {
      startHour: match[1].padStart(2, "0"),
      startMin: match[2],
      startPeriod: match[3].toUpperCase() as "AM" | "PM",
      endHour: match[4].padStart(2, "0"),
      endMin: match[5],
      endPeriod: match[6].toUpperCase() as "AM" | "PM",
    };
  }
  return {
    startHour: "04",
    startMin: "00",
    startPeriod: "PM" as const,
    endHour: "06",
    endMin: "30",
    endPeriod: "PM" as const,
  };
}

function calcDuration(
  sH: string, sM: string, sP: "AM" | "PM",
  eH: string, eM: string, eP: "AM" | "PM"
) {
  let sHour = parseInt(sH, 10) % 12;
  if (sP === "PM") sHour += 12;
  const startMins = sHour * 60 + parseInt(sM, 10);

  let eHour = parseInt(eH, 10) % 12;
  if (eP === "PM") eHour += 12;
  let endMins = eHour * 60 + parseInt(eM, 10);

  if (endMins <= startMins) {
    endMins += 24 * 60;
  }

  const diff = endMins - startMins;
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  if (h === 0) return `${m} mins`;
  if (m === 0) return `${h} hrs`;
  return `${h}h ${m}m`;
}

// ── Custom non-clipping mini dropdown ──
function MiniDropdown({
  value,
  options,
  onChange,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "h-8 px-2.5 min-w-[48px] flex items-center justify-between gap-1 rounded-lg border text-xs font-mono font-bold transition-all cursor-pointer select-none",
          open
            ? "border-[var(--color-gold)] bg-[rgba(182,134,60,0.1)] text-[#0F172A] ring-1 ring-[var(--color-gold)]"
            : "border-[var(--color-hairline)] bg-[var(--color-surface)] text-[#0F172A] hover:border-[var(--color-gold)]"
        )}
      >
        <span>{value}</span>
        <PiCaretDown size={10} className={cn("text-[var(--color-ink-muted)] transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 left-0 w-18 max-h-44 overflow-y-auto bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-xl shadow-xl py-1 animate-fade-in">
          {options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                onChange(opt);
                setOpen(false);
              }}
              className={cn(
                "w-full px-2 py-1 text-xs font-mono text-center transition-colors cursor-pointer block",
                opt === value
                  ? "bg-[var(--color-gold)] text-white font-bold"
                  : "text-[#0F172A] hover:bg-[var(--color-canvas)]"
              )}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TimeRangePicker({
  value,
  onChange,
  label = "Timing / Schedule",
  error,
  className,
}: TimeRangePickerProps) {
  const parsed = parseTime(value || "04:00 PM - 06:30 PM");

  const [startHour, setStartHour] = useState(parsed.startHour);
  const [startMin, setStartMin] = useState(parsed.startMin);
  const [startPeriod, setStartPeriod] = useState<"AM" | "PM">(parsed.startPeriod);

  const [endHour, setEndHour] = useState(parsed.endHour);
  const [endMin, setEndMin] = useState(parsed.endMin);
  const [endPeriod, setEndPeriod] = useState<"AM" | "PM">(parsed.endPeriod);

  // Sync state if external value changes
  useEffect(() => {
    if (value) {
      const p = parseTime(value);
      setStartHour(p.startHour);
      setStartMin(p.startMin);
      setStartPeriod(p.startPeriod);
      setEndHour(p.endHour);
      setEndMin(p.endMin);
      setEndPeriod(p.endPeriod);
    }
  }, [value]);

  function emitChange(
    sH: string, sM: string, sP: "AM" | "PM",
    eH: string, eM: string, eP: "AM" | "PM"
  ) {
    const formatted = `${sH}:${sM} ${sP} - ${eH}:${eM} ${eP}`;
    onChange(formatted);
  }

  const duration = calcDuration(startHour, startMin, startPeriod, endHour, endMin, endPeriod);

  return (
    <div className={cn("space-y-1.5 w-full", className)}>
      <div className="flex items-center justify-between">
        <label className="block text-[10px] font-heading font-700 uppercase tracking-wider text-[#1E293B]">
          {label}
        </label>
        <span className="text-[10px] font-mono font-600 px-2 py-0.5 rounded-full bg-[rgba(31,111,84,0.08)] text-[var(--color-success)] border border-[rgba(31,111,84,0.2)]">
          {duration} duration
        </span>
      </div>

      <div className="p-3 rounded-2xl bg-[var(--color-canvas)] border border-[var(--color-hairline)] space-y-2.5">
        {/* Time Pickers Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Start Time */}
          <div className="flex-1 space-y-1">
            <span className="block text-[9px] font-heading font-700 uppercase tracking-wider text-[var(--color-ink-muted)]">
              Start Time
            </span>
            <div className="flex items-center gap-1.5">
              <MiniDropdown
                value={startHour}
                options={HOURS}
                onChange={(val) => {
                  setStartHour(val);
                  emitChange(val, startMin, startPeriod, endHour, endMin, endPeriod);
                }}
              />

              <span className="font-heading font-700 text-xs text-[var(--color-ink-muted)]">:</span>

              <MiniDropdown
                value={startMin}
                options={MINUTES}
                onChange={(val) => {
                  setStartMin(val);
                  emitChange(startHour, val, startPeriod, endHour, endMin, endPeriod);
                }}
              />

              {/* AM / PM Segmented */}
              <div className="flex rounded-lg bg-[var(--color-surface)] border border-[var(--color-hairline)] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setStartPeriod("AM");
                    emitChange(startHour, startMin, "AM", endHour, endMin, endPeriod);
                  }}
                  className={cn(
                    "px-2 py-0.5 text-[10px] font-heading font-700 rounded-md transition-all cursor-pointer",
                    startPeriod === "AM"
                      ? "bg-[#0F172A] text-white shadow-xs"
                      : "text-[var(--color-ink-muted)] hover:text-[#0F172A]"
                  )}
                >
                  AM
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStartPeriod("PM");
                    emitChange(startHour, startMin, "PM", endHour, endMin, endPeriod);
                  }}
                  className={cn(
                    "px-2 py-0.5 text-[10px] font-heading font-700 rounded-md transition-all cursor-pointer",
                    startPeriod === "PM"
                      ? "bg-[#0F172A] text-white shadow-xs"
                      : "text-[var(--color-ink-muted)] hover:text-[#0F172A]"
                  )}
                >
                  PM
                </button>
              </div>
            </div>
          </div>

          {/* Separator */}
          <div className="hidden sm:flex items-center justify-center pt-3 text-[var(--color-ink-muted)]">
            <PiArrowRight size={14} />
          </div>

          {/* End Time */}
          <div className="flex-1 space-y-1">
            <span className="block text-[9px] font-heading font-700 uppercase tracking-wider text-[var(--color-ink-muted)]">
              End Time
            </span>
            <div className="flex items-center gap-1.5">
              <MiniDropdown
                value={endHour}
                options={HOURS}
                onChange={(val) => {
                  setEndHour(val);
                  emitChange(startHour, startMin, startPeriod, val, endMin, endPeriod);
                }}
              />

              <span className="font-heading font-700 text-xs text-[var(--color-ink-muted)]">:</span>

              <MiniDropdown
                value={endMin}
                options={MINUTES}
                onChange={(val) => {
                  setEndMin(val);
                  emitChange(startHour, startMin, startPeriod, endHour, val, endPeriod);
                }}
              />

              {/* AM / PM Segmented */}
              <div className="flex rounded-lg bg-[var(--color-surface)] border border-[var(--color-hairline)] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setEndPeriod("AM");
                    emitChange(startHour, startMin, startPeriod, endHour, endMin, "AM");
                  }}
                  className={cn(
                    "px-2 py-0.5 text-[10px] font-heading font-700 rounded-md transition-all cursor-pointer",
                    endPeriod === "AM"
                      ? "bg-[#0F172A] text-white shadow-xs"
                      : "text-[var(--color-ink-muted)] hover:text-[#0F172A]"
                  )}
                >
                  AM
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEndPeriod("PM");
                    emitChange(startHour, startMin, startPeriod, endHour, endMin, "PM");
                  }}
                  className={cn(
                    "px-2 py-0.5 text-[10px] font-heading font-700 rounded-md transition-all cursor-pointer",
                    endPeriod === "PM"
                      ? "bg-[#0F172A] text-white shadow-xs"
                      : "text-[var(--color-ink-muted)] hover:text-[#0F172A]"
                  )}
                >
                  PM
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Presets Strip */}
        <div className="pt-2 border-t border-[var(--color-hairline)] flex items-center gap-1.5 flex-wrap">
          <span className="text-[9px] font-heading font-600 text-[var(--color-ink-muted)] mr-0.5">
            Presets:
          </span>
          {PRESETS.map((p) => {
            const isSelected = value === p.timing;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  onChange(p.timing);
                  const parsedPreset = parseTime(p.timing);
                  setStartHour(parsedPreset.startHour);
                  setStartMin(parsedPreset.startMin);
                  setStartPeriod(parsedPreset.startPeriod);
                  setEndHour(parsedPreset.endHour);
                  setEndMin(parsedPreset.endMin);
                  setEndPeriod(parsedPreset.endPeriod);
                }}
                className={cn(
                  "px-2 py-1 rounded-md text-[10px] font-heading font-600 transition-all cursor-pointer",
                  isSelected
                    ? "bg-[rgba(182,134,60,0.15)] text-[var(--color-gold-text)] border border-[rgba(182,134,60,0.3)]"
                    : "bg-[var(--color-surface)] text-[var(--color-ink-secondary)] hover:bg-[var(--color-hairline)] border border-[var(--color-hairline)]"
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && <p className="text-xs text-[var(--color-danger)]">{error}</p>}
    </div>
  );
}
