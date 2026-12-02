"use client";
import React, { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { PiCaretDown, PiCheck } from "react-icons/pi";

export interface CustomSelectOption {
  value: string;
  label: string;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  label?: string;
  error?: string;
  className?: string;
  buttonClassName?: string;
}

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "Select...",
  label,
  error,
  className,
  buttonClassName,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className={cn("relative inline-block text-left w-full", className)}
    >
      {label && (
        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[var(--color-ink-secondary)] mb-1.5">
          {label}
        </label>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "w-full h-11 px-3.5 flex items-center justify-between gap-2",
          "bg-black/[0.035] hover:bg-black/[0.05] border border-black/[0.06] rounded-[12px]",
          "text-[14px] font-body font-medium text-[var(--color-ink)] transition-all duration-150 cursor-pointer whitespace-nowrap",
          "focus:outline-none focus:bg-white focus:border-[#007AFF] focus:ring-4 focus:ring-[#007AFF]/12",
          open && "bg-white border-[#007AFF] ring-4 ring-[#007AFF]/12",
          error && "border-[#FF3B30] focus:border-[#FF3B30]",
          buttonClassName
        )}
      >
        <span className="truncate text-left flex-1 font-body font-medium text-[var(--color-ink)]">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <PiCaretDown
          size={14}
          className={cn(
            "text-[var(--color-ink-muted)] transition-transform duration-200 flex-shrink-0 ml-1.5",
            open && "rotate-180 text-[#007AFF]"
          )}
        />
      </button>

      {open && (
        <div
          className={cn(
            "absolute z-50 mt-1.5 w-full min-w-[170px] p-1",
            "backdrop-blur-2xl saturate-[180%] bg-white/92 border border-black/[0.08] rounded-2xl",
            "shadow-[var(--shadow-float)]",
            "animate-slide-up"
          )}
        >
          <div className="max-h-60 overflow-y-auto py-0.5">
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    "w-full flex items-center justify-between px-3.5 py-2 text-xs text-left rounded-[8px]",
                    "font-body transition-colors cursor-pointer",
                    isSelected
                      ? "bg-[#007AFF]/8 text-[#007AFF] font-600"
                      : "text-[var(--color-ink)] hover:bg-[#F5F5F7]"
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <PiCheck size={14} className="text-[var(--color-primary)] flex-shrink-0 ml-2" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {error && <p className="text-xs text-[var(--color-danger)] mt-1">{error}</p>}
    </div>
  );
}
