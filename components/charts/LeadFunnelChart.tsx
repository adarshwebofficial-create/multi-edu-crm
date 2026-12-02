"use client";
import React from "react";
import { leadFunnelData } from "@/lib/data/mock";

export function LeadFunnelChart() {
  const max = leadFunnelData[0].count;

  return (
    <div className="space-y-2">
      {leadFunnelData.map((item, index) => {
        const width = (item.count / max) * 100;
        const dropPct =
          index > 0
            ? Math.round(
                ((leadFunnelData[index - 1].count - item.count) /
                  leadFunnelData[index - 1].count) *
                  100
              )
            : null;

        return (
          <div key={item.stage} className="group">
            {dropPct !== null && (
              <div className="flex items-center gap-1 mb-1 ml-2">
                <div className="w-px h-3 bg-[var(--color-hairline)]" />
                <span className="font-mono text-[10px] text-[var(--color-danger)]">
                  -{dropPct}%
                </span>
              </div>
            )}
            <div className="flex items-center gap-3">
              <div className="flex-1 h-7 bg-[var(--color-canvas)] rounded-[var(--radius-sm)] overflow-hidden border border-[var(--color-hairline)]">
                <div
                  className="h-full rounded-[var(--radius-sm)] transition-all duration-700 ease-out flex items-center px-2.5"
                  style={{
                    width: `${width}%`,
                    backgroundColor: item.color,
                    opacity: 0.85,
                  }}
                />
              </div>
              <div className="w-28 flex items-center justify-between gap-1 flex-shrink-0">
                <span className="text-xs font-body text-[var(--color-ink-secondary)] truncate">
                  {item.stage}
                </span>
                <span className="font-mono text-xs font-500 text-[var(--color-ink)]">
                  {item.count}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
