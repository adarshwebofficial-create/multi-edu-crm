import * as React from "react";
import { cn } from "@/lib/utils";

interface BadgeProps {
  children: React.ReactNode;
  variant?: "gold" | "success" | "danger" | "info" | "neutral";
  dot?: boolean;
  className?: string;
}

export function Badge({ children, variant = "neutral", dot = false, className }: BadgeProps) {
  const variantStyles = {
    gold: "bg-[#FF9500]/12 text-[#B25000] border-[#FF9500]/20",
    success: "bg-[#34C759]/12 text-[#248A3D] border-[#34C759]/20",
    danger: "bg-[#FF3B30]/12 text-[#D70015] border-[#FF3B30]/20",
    info: "bg-[#007AFF]/12 text-[#007AFF] border-[#007AFF]/20",
    neutral: "bg-black/[0.045] text-[var(--color-ink-secondary)] border-black/[0.06]",
  };

  const dotColors = {
    gold: "var(--color-warning)",
    success: "var(--color-success)",
    danger: "var(--color-danger)",
    info: "var(--color-info)",
    neutral: "var(--color-ink-muted)",
  };

  return (
    <span 
      className={cn(
        "inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border",
        "text-[11.5px] font-heading font-600 leading-none tracking-[-0.01em]",
        variantStyles[variant],
        className
      )}
    >
      {dot && (
        <span
          className="inline-block w-1.5 h-1.5 rounded-full flex-shrink-0"
          style={{ backgroundColor: dotColors[variant] }}
        />
      )}
      {children}
    </span>
  );
}

interface FeeStatusBadgeProps {
  status: "paid" | "pending" | "overdue" | "partial" | "unpaid" | string;
}

export function FeeStatusBadge({ status }: FeeStatusBadgeProps) {
  const config: Record<string, { label: string; variant: "gold" | "success" | "danger" | "info" | "neutral" }> = {
    paid: { label: "Paid", variant: "success" },
    pending: { label: "Pending", variant: "neutral" },
    unpaid: { label: "Unpaid", variant: "neutral" },
    overdue: { label: "Overdue", variant: "danger" },
    partial: { label: "Partial", variant: "gold" },
  };
  const entry = config[status] || { label: status ? status.charAt(0).toUpperCase() + status.slice(1) : "Unknown", variant: "neutral" as const };
  return <Badge variant={entry.variant} dot>{entry.label}</Badge>;
}

interface LeadScoreBadgeProps {
  score: "hot" | "warm" | "cold";
}

export function LeadScoreBadge({ score }: LeadScoreBadgeProps) {
  const config = {
    hot: { label: "Hot", variant: "danger" as const },
    warm: { label: "Warm", variant: "gold" as const },
    cold: { label: "Cold", variant: "info" as const },
  };
  const { label, variant } = config[score];
  return <Badge variant={variant} dot>{label}</Badge>;
}

interface DropoutRiskBadgeProps {
  risk: "high" | "medium" | "low" | "none";
  showLabel?: boolean;
}

export function DropoutRiskBadge({ risk, showLabel = true }: DropoutRiskBadgeProps) {
  if (risk === "none") return null;
  const config = {
    high: { label: "High Risk", variant: "danger" as const },
    medium: { label: "At Risk", variant: "gold" as const },
    low: { label: "Low Risk", variant: "info" as const },
  };
  const { label, variant } = config[risk];
  return <Badge variant={variant} dot>{showLabel ? label : ""}</Badge>;
}
