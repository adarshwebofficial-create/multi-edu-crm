import * as React from "react";
import { cn } from "@/lib/utils";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: "none" | "sm" | "md" | "lg";
}

export function Card({ className, padding = "md", children, ...props }: CardProps) {
  const paddingClass = {
    none: "",
    sm: "p-4",
    md: "p-5",
    lg: "p-6",
  }[padding];

  return (
    <div
      className={cn(
        "bg-white/88 backdrop-blur-xl saturate-[160%] border border-black/[0.055] rounded-[18px]",
        "shadow-[0_1px_2px_rgba(0,0,0,0.03),0_6px_20px_rgba(0,0,0,0.035),inset_0_1px_0_rgba(255,255,255,0.85)]",
        "transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
        paddingClass,
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

interface CardHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}

export function CardHeader({ title, subtitle, action, icon, className, ...props }: CardHeaderProps) {
  return (
    <div className={cn("flex items-start justify-between gap-3 mb-4", className)} {...props}>
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && (
          <span className="text-[var(--color-gold-text)] flex-shrink-0">{icon}</span>
        )}
        <div className="min-w-0">
          <h3 className="font-heading font-600 text-sm text-[var(--color-ink)] truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {action && <div className="flex-shrink-0">{action}</div>}
    </div>
  );
}
