"use client";
import React, { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

import {
  PiMagnifyingGlass, PiStudent, PiUsers, PiCalendarBlank,
  PiArrowRight, PiGauge, PiCurrencyInr, PiCheckSquare,
  PiExam, PiChalkboardTeacher, PiX, PiSpinner
} from "react-icons/pi";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface CommandItem {
  id: string;
  type: "nav" | "student" | "lead" | "batch" | "action";
  label: string;
  sub?: string;
  href?: string;
  action?: () => void;
  icon: React.ReactNode;
}

const navCommands: CommandItem[] = [
  { id: "nav-dashboard", type: "nav", label: "Dashboard", href: "/dashboard", icon: <PiGauge size={15} /> },
  { id: "nav-leads", type: "nav", label: "Leads", href: "/leads", icon: <PiUsers size={15} /> },
  { id: "nav-students", type: "nav", label: "Students", href: "/students", icon: <PiStudent size={15} /> },
  { id: "nav-batches", type: "nav", label: "Batches & Courses", href: "/batches", icon: <PiCalendarBlank size={15} /> },
  { id: "nav-fees", type: "nav", label: "Fees", href: "/fees", icon: <PiCurrencyInr size={15} /> },
  { id: "nav-attendance", type: "nav", label: "Attendance", href: "/attendance", icon: <PiCheckSquare size={15} /> },
  { id: "nav-exams", type: "nav", label: "Tests & Results", href: "/exams", icon: <PiExam size={15} /> },
  { id: "nav-faculty", type: "nav", label: "Faculty", href: "/faculty", icon: <PiChalkboardTeacher size={15} /> },
];

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [liveData, setLiveData] = useState<{ students: CommandItem[]; batches: CommandItem[] }>({ students: [], batches: [] });
  const [liveLoading, setLiveLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      setQuery("");
      setSelectedIndex(0);
      setLiveData({ students: [], batches: [] });
      inputRef.current?.focus();
    }, 50);
    return () => clearTimeout(t);
  }, [open]);

  // Debounced live search
  useEffect(() => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    if (query.trim().length < 2) return;

    searchTimerRef.current = setTimeout(async () => {
      setLiveLoading(true);
      try {
        const encoded = encodeURIComponent(query);
        const [studRes, batchRes] = await Promise.all([
          fetch(`/api/students?search=${encoded}&limit=5`),
          fetch(`/api/batches?search=${encoded}&limit=3`),
        ]);

        const [studJson, batchJson] = await Promise.all([
          studRes.json(),
          batchRes.json(),
        ]);

        type ApiStudentHit = {
          id: string;
          fullName?: string;
          firstName?: string;
          lastName?: string;
          admissionNumber?: string;
        };
        type ApiBatchHit = { id: string; name: string; course?: string; subject?: string };

        const students: CommandItem[] = ((studJson?.data?.data ?? []) as ApiStudentHit[]).map((s) => ({
          id: "live-s-" + s.id,
          type: "student" as const,
          label: s.fullName ?? `${s.firstName ?? ""} ${s.lastName ?? ""}`.trim(),
          sub: s.admissionNumber ?? "",
          href: "/students/" + s.id,
          icon: <PiStudent size={15} />,
        }));

        const batches: CommandItem[] = ((batchJson?.data?.data ?? []) as ApiBatchHit[]).map((b) => ({
          id: "live-b-" + b.id,
          type: "batch" as const,
          label: b.name,
          sub: (b.course ?? "") + (b.subject ? " · " + b.subject : ""),
          href: "/batches/" + b.id,
          icon: <PiCalendarBlank size={15} />,
        }));

        setLiveData({ students, batches });
      } catch {
        // fail silently — keep existing nav commands functional
      } finally {
        setLiveLoading(false);
      }
    }, 300);

    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [query]);

  // Live results only apply while a search query is active (>= 2 chars)
  const liveResults =
    query.trim().length >= 2 ? liveData : { students: [] as CommandItem[], batches: [] as CommandItem[] };

  const allItems = [...navCommands, ...liveResults.students, ...liveResults.batches];

  const filteredItems = query.trim()
    ? allItems.filter(
        (item) =>
          item.label.toLowerCase().includes(query.toLowerCase()) ||
          item.sub?.toLowerCase().includes(query.toLowerCase())
      )
    : navCommands;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        if (open) onClose();
      }
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, filteredItems.length - 1));
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
      }
      if (e.key === "Enter") {
        const item = filteredItems[selectedIndex];
        if (item) handleSelect(item);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  function handleSelect(item: CommandItem) {
    if (item.href) {
      router.push(item.href);
    }
    if (item.action) item.action();
    onClose();
  }

  const groups: Record<string, CommandItem[]> = {};
  filteredItems.forEach((item) => {
    const group =
      item.type === "nav" ? "Pages"
      : item.type === "student" ? "Students"
      : item.type === "lead" ? "Leads"
      : item.type === "batch" ? "Batches"
      : "Actions";
    if (!groups[group]) groups[group] = [];
    groups[group].push(item);
  });

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-black/25 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4">
        <div
          className={cn(
            "w-[620px] max-w-full",
            "backdrop-blur-2xl saturate-[180%] bg-white/90 border border-black/[0.08]",
            "rounded-[22px] shadow-[var(--shadow-modal)] overflow-hidden",
            "animate-slide-up"
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Search bar — macOS Spotlight style */}
          <div className="flex items-center gap-3 px-4.5 h-14 border-b border-black/[0.06] bg-white/50">
            <PiMagnifyingGlass size={19} className="text-[#007AFF] flex-shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setSelectedIndex(0); }}
              placeholder="Spotlight Search — students, leads, batches, pages…"
              className={cn(
                "flex-1 h-full bg-transparent border-0 text-[15px] text-[var(--color-ink)] font-body",
                "placeholder:text-[var(--color-ink-muted)]",
                "focus:outline-none focus:ring-0 focus:shadow-none"
              )}
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="p-1 rounded-md text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-canvas)] transition-colors flex-shrink-0"
                aria-label="Clear query"
              >
                <PiX size={15} />
              </button>
            )}
          </div>

          {/* Results */}
          <div className="max-h-[360px] overflow-y-auto p-2">
            {/* Loading spinner for live search */}
            {liveLoading && (
              <div className="flex items-center gap-2 px-3 py-2 text-[11px] text-[var(--color-ink-muted)]">
                <PiSpinner size={13} className="animate-spin flex-shrink-0" />
                <span>Searching…</span>
              </div>
            )}

            {filteredItems.length === 0 && !liveLoading && (
              <div className="py-10 text-center text-sm text-[var(--color-ink-muted)]">
                No results for &quot;{query}&quot;
              </div>
            )}
            {Object.entries(groups).map(([groupName, items]) => (
              <div key={groupName}>
                <p className="px-3 py-1.5 text-[10px] font-heading font-600 uppercase tracking-widest text-[var(--color-ink-muted)]">
                  {groupName}
                </p>
                {items.map((item) => {
                  const globalIndex = filteredItems.indexOf(item);
                  const isSelected = globalIndex === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelect(item)}
                      onMouseEnter={() => setSelectedIndex(globalIndex)}
                      className={cn(
                        "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left",
                        "transition-all duration-100 cursor-pointer",
                        isSelected
                          ? "bg-[#007AFF] text-white shadow-[0_2px_8px_rgba(0,122,255,0.28)]"
                          : "hover:bg-black/[0.04]"
                      )}
                    >
                      <span className={cn(
                        "flex-shrink-0",
                        isSelected ? "text-white" : "text-[var(--color-ink-muted)]"
                      )}>
                        {item.icon}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className={cn("text-[13.5px] font-heading font-500 truncate", isSelected ? "text-white" : "text-[var(--color-ink)]")}>{item.label}</p>
                        {item.sub && (
                          <p className={cn("text-[11px] truncate font-mono", isSelected ? "text-white/80" : "text-[var(--color-ink-muted)]")}>{item.sub}</p>
                        )}
                      </div>
                      {isSelected && (
                        <PiArrowRight size={13} className="text-white flex-shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="px-4 py-2 border-t border-[var(--color-hairline)] flex items-center gap-4">
            <span className="text-[10px] text-[var(--color-ink-muted)] font-mono flex items-center gap-1">
              <kbd className="px-1 py-0.5 rounded bg-[var(--color-canvas)] border border-[var(--color-hairline)] text-[9px]">↑↓</kbd>
              navigate
            </span>
            <span className="text-[10px] text-[var(--color-ink-muted)] font-mono flex items-center gap-1">
              <kbd className="px-1 py-0.5 rounded bg-[var(--color-canvas)] border border-[var(--color-hairline)] text-[9px]">↵</kbd>
              open
            </span>
            <span className="text-[10px] text-[var(--color-ink-muted)] font-mono flex items-center gap-1">
              <kbd className="px-1 py-0.5 rounded bg-[var(--color-canvas)] border border-[var(--color-hairline)] text-[9px]">Esc</kbd>
              close
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
