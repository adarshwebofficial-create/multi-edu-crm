"use client";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { PiTrendUp, PiTrendDown, PiArrowUpRight } from "react-icons/pi";

interface KpiCardProps {
  label: string;
  value: number;
  change?: number;
  changeDirection?: "up" | "down" | "flat";
  prefix?: string;
  suffix?: string;
  isMonetary?: boolean;
  link?: string;
  description?: string;
  size?: "sm" | "md";
}

function useCountUp(target: number, duration = 1000) {
  const [count, setCount] = useState(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const start = Date.now();

    function tick() {
      const elapsed = Date.now() - start;
      const progress = Math.min(elapsed / duration, 1);
      // ease-out quad for more natural feel
      const eased = 1 - Math.pow(1 - progress, 2);
      setCount(Math.round(target * eased));
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration]);

  return count;
}

export function KpiCard({
  label,
  value,
  change,
  changeDirection = "flat",
  prefix = "",
  suffix = "",
  isMonetary = false,
  link,
  description,
  size = "md",
}: KpiCardProps) {
  const displayValue = useCountUp(value);

  function formatValue(v: number): string {
    if (isMonetary) {
      if (v >= 100000) return `${(v / 100000).toFixed(1)}L`;
      if (v >= 1000) return `${(v / 1000).toFixed(0)}K`;
    }
    return v.toLocaleString("en-IN");
  }

  const isPositive = changeDirection === "up";
  const isNegative = changeDirection === "down";

  const changeColor = isPositive
    ? "text-[#34C759]"
    : isNegative
    ? "text-[#FF3B30]"
    : "text-[var(--color-ink-muted)]";

  const changeBg = isPositive
    ? "bg-[#34C759]/10"
    : isNegative
    ? "bg-[#FF3B30]/10"
    : "bg-[var(--color-canvas)]";

  const content = (
    <div
      className={cn(
        "bg-white/88 backdrop-blur-xl saturate-[160%] border border-black/[0.055] rounded-[18px]",
        "shadow-[0_1px_2px_rgba(0,0,0,0.03),0_6px_20px_rgba(0,0,0,0.035),inset_0_1px_0_rgba(255,255,255,0.85)]",
        "flex flex-col",
        "transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
        size === "md" ? "p-5 min-h-[120px]" : "p-4 min-h-[100px]",
        link && "group cursor-pointer hover:-translate-y-0.5 hover:border-[#007AFF]/30 hover:shadow-[0_8px_28px_rgba(0,122,255,0.08)] active:scale-[0.99]"
      )}
    >
      {/* Label row */}
      <div className="flex items-start justify-between mb-auto">
        <p className="font-heading font-600 text-[0.7333rem] uppercase tracking-[0.05em] text-[var(--color-ink-muted)] leading-none">
          {label}
        </p>
        {link && (
          <PiArrowUpRight
            size={14}
            className="text-[var(--color-ink-muted)] opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
          />
        )}
      </div>

      {/* Value */}
      <div className="mt-3">
        <div className="flex items-baseline gap-0.5">
          {prefix && (
            <span className="font-mono text-base text-[var(--color-ink-secondary)] font-500 mr-0.5">{prefix}</span>
          )}
          <span
            className={cn(
              "font-mono font-600 text-[var(--color-ink)] leading-none",
              "font-variant-numeric: tabular-nums",
              size === "md" ? "text-[1.75rem]" : "text-2xl"
            )}
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {formatValue(displayValue)}
          </span>
          {suffix && (
            <span className="font-mono text-base text-[var(--color-ink-secondary)] font-500 ml-0.5">{suffix}</span>
          )}
        </div>

        {/* Change indicator */}
        {change !== undefined && (
          <div className="flex items-center gap-2 mt-2.5">
            <span
              className={cn(
                "inline-flex items-center gap-1 font-mono text-xs font-500 px-1.5 py-0.5 rounded-[4px]",
                changeColor, changeBg
              )}
            >
              {isPositive ? <PiTrendUp size={14} strokeWidth={2} /> : isNegative ? <PiTrendDown size={14} strokeWidth={2} /> : null}
              {change > 0 ? "+" : ""}{change}%
            </span>
            {description && (
              <span className="text-[0.7333rem] text-[var(--color-ink-muted)]">{description}</span>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (link) {
    return <Link href={link} className="block">{content}</Link>;
  }
  return content;
}
