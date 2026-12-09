"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { PiArrowRight, PiHardDrives } from "react-icons/pi";

interface StorageUsage {
  usedBytes: number;
  usedMb: number;
  limitBytes: number;
  limitMb: number;
  percentUsed: number;
  planName: string;
  isAtLimit: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return (bytes / 1024).toFixed(0) + " KB";
  }
  if (bytes < 1024 * 1024 * 1024) {
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  }
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " GB";
}

function planLabel(planName: string): string {
  if (planName === "free_trial") return "Free Trial";
  if (planName === "starter") return "Starter";
  if (planName === "growth") return "Growth";
  if (planName === "enterprise") return "Pro Enterprise";
  return planName;
}

function barColor(percent: number): string {
  if (percent >= 80) return "var(--color-danger, #FF3B30)";
  if (percent >= 60) return "#FF9500";
  return "var(--color-success, #34C759)";
}

export function StorageWidget() {
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/storage/usage")
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json?.success && json?.data) {
          setUsage(json.data as StorageUsage);
        }
      })
      .catch(() => {
        // hide widget gracefully on error
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  // Loading skeleton
  if (loading) {
    return (
      <div className="apple-card p-6 animate-pulse">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-black/[0.06]" />
            <div className="h-4 w-32 bg-black/[0.06] rounded" />
          </div>
          <div className="h-5 w-20 bg-black/[0.06] rounded-full" />
        </div>
        <div className="h-2.5 w-full bg-black/[0.06] rounded-full mb-4" />
        <div className="grid grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-10 bg-black/[0.04] rounded-[10px]" />
          ))}
        </div>
      </div>
    );
  }

  // Hide widget if fetch failed
  if (!usage) return null;

  const isFreeTrial = usage.limitBytes === 0;
  const percent = Math.min(100, usage.percentUsed);
  const remainingBytes = Math.max(0, usage.limitBytes - usage.usedBytes);
  const isNearLimit = percent >= 80 && !usage.isAtLimit;
  const isAtLimit = usage.isAtLimit;

  return (
    <div className="apple-card p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <span
            className="w-8 h-8 rounded-[10px] flex items-center justify-center"
            style={{
              background: isAtLimit
                ? "rgba(255,59,48,0.1)"
                : isNearLimit
                ? "rgba(255,149,0,0.1)"
                : "rgba(0,122,255,0.1)",
              color: isAtLimit ? "#FF3B30" : isNearLimit ? "#FF9500" : "#007AFF",
            }}
          >
            <PiHardDrives size={17} />
          </span>
          <h3 className="font-heading font-600 text-[16px] text-[var(--color-ink)]">
            💾 Storage Usage
          </h3>
        </div>
        <span
          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-heading font-600"
          style={{
            background: "rgba(0,122,255,0.08)",
            color: "#007AFF",
          }}
        >
          Plan: {planLabel(usage.planName)}
        </span>
      </div>

      {/* Free trial message */}
      {isFreeTrial ? (
        <div
          className="rounded-[12px] p-4 mb-4"
          style={{ background: "rgba(255,149,0,0.08)", border: "1px solid rgba(255,149,0,0.2)" }}
        >
          <p className="text-xs font-heading font-500 text-[#FF9500] leading-relaxed">
            File uploads are unavailable on the free trial.{" "}
            <Link href="/subscribe" className="underline font-600 hover:opacity-80">
              Upgrade to Starter
            </Link>{" "}
            for 150 MB storage.
          </p>
        </div>
      ) : (
        <>
          {/* Progress bar */}
          <div className="mb-4">
            <div className="flex justify-between text-xs mb-1.5 font-heading font-500">
              <span className="text-[var(--color-ink-secondary)]">Storage Used</span>
              <span
                className="font-mono"
                style={{
                  fontVariantNumeric: "tabular-nums",
                  color: isAtLimit ? "#FF3B30" : isNearLimit ? "#FF9500" : "var(--color-ink)",
                }}
              >
                {percent.toFixed(0)}%
              </span>
            </div>
            <div
              className="w-full h-2.5 rounded-full overflow-hidden"
              style={{ background: "var(--color-canvas, #F5F5F7)" }}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${percent}%`,
                  background: barColor(percent),
                }}
              />
            </div>
          </div>

          {/* Stats row */}
          <div
            className="grid grid-cols-3 gap-3 p-3 rounded-[12px] mb-4"
            style={{ background: "rgba(0,0,0,0.025)", border: "1px solid rgba(0,0,0,0.04)" }}
          >
            <div>
              <p
                className="text-[11px] font-heading font-600 uppercase tracking-wider"
                style={{ color: "#86868B" }}
              >
                Used
              </p>
              <p
                className="font-mono font-700 text-[15px] mt-0.5"
                style={{ color: "var(--color-ink)", fontVariantNumeric: "tabular-nums" }}
              >
                {formatBytes(usage.usedBytes)}
              </p>
            </div>
            <div>
              <p
                className="text-[11px] font-heading font-600 uppercase tracking-wider"
                style={{ color: "#86868B" }}
              >
                Remaining
              </p>
              <p
                className="font-mono font-700 text-[15px] mt-0.5"
                style={{
                  color: isAtLimit ? "#FF3B30" : "var(--color-success, #34C759)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {isAtLimit ? "0 KB" : formatBytes(remainingBytes)}
              </p>
            </div>
            <div>
              <p
                className="text-[11px] font-heading font-600 uppercase tracking-wider"
                style={{ color: "#86868B" }}
              >
                Limit
              </p>
              <p
                className="font-mono font-700 text-[15px] mt-0.5"
                style={{ color: "var(--color-ink)", fontVariantNumeric: "tabular-nums" }}
              >
                {formatBytes(usage.limitBytes)}
              </p>
            </div>
          </div>

          {/* Warning banners */}
          {isAtLimit && (
            <div
              className="rounded-[10px] px-3.5 py-2.5 mb-3"
              style={{ background: "rgba(255,59,48,0.08)", border: "1px solid rgba(255,59,48,0.2)" }}
            >
              <p className="text-xs font-heading font-600 text-[#FF3B30]">
                🚫 Storage full — uploads are blocked. Delete unused materials or{" "}
                {usage.planName !== "enterprise" && (
                  <Link href="/subscribe" className="underline hover:opacity-80">
                    upgrade your plan
                  </Link>
                )}
                {usage.planName === "enterprise" && "contact support"}.
              </p>
            </div>
          )}

          {isNearLimit && !isAtLimit && (
            <div
              className="rounded-[10px] px-3.5 py-2.5 mb-3"
              style={{ background: "rgba(255,149,0,0.08)", border: "1px solid rgba(255,149,0,0.2)" }}
            >
              <p className="text-xs font-heading font-500 text-[#FF9500]">
                ⚠️ Storage almost full — consider upgrading your plan or deleting unused materials.
              </p>
            </div>
          )}
        </>
      )}

      {/* Footer links */}
      <div className="flex items-center justify-between mt-1">
        <Link
          href="/materials"
          className="text-xs text-[#007AFF] font-heading font-600 hover:underline flex items-center gap-1"
        >
          Manage Materials <PiArrowRight size={12} />
        </Link>
        {!isFreeTrial && usage.planName !== "enterprise" && percent >= 80 && (
          <Link
            href="/subscribe"
            className="text-xs font-heading font-600 hover:underline flex items-center gap-1"
            style={{ color: isAtLimit ? "#FF3B30" : "#FF9500" }}
          >
            Upgrade Plan <PiArrowRight size={12} />
          </Link>
        )}
      </div>
    </div>
  );
}
