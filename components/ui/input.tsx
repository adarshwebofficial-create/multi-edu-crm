import * as React from "react";
import { cn } from "@/lib/utils";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  icon?: React.ReactNode;
  iconPosition?: "left" | "right";
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, hint, error, icon, iconPosition = "left", ...props }, ref) => {
    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label className="font-heading text-xs font-600 uppercase tracking-wide text-[var(--color-ink-secondary)]">
            {label}
          </label>
        )}
        <div className="relative w-full flex items-center">
          {icon && iconPosition === "left" && (
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)] pointer-events-none flex items-center justify-center z-10 w-5 h-5">
              {icon}
            </span>
          )}
          <input
            ref={ref}
            className={cn(
              "w-full h-11 text-[14px] font-body font-500",
              "bg-black/[0.035] hover:bg-black/[0.05] focus:bg-white border border-black/[0.06] rounded-[12px]",
              "text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]",
              "transition-all duration-150 ease-out",
              "focus:outline-none focus:border-[#007AFF] focus:ring-4 focus:ring-[#007AFF]/12",
              error && "border-[#FF3B30] bg-[#FF3B30]/[0.03] focus:border-[#FF3B30] focus:ring-4 focus:ring-[#FF3B30]/12",
              icon && iconPosition === "left" ? "!pl-11 pr-3.5" : "px-3.5",
              icon && iconPosition === "right" && "!pr-10",
              className
            )}
            {...props}
          />
          {icon && iconPosition === "right" && (
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)] pointer-events-none flex items-center justify-center z-10">
              {icon}
            </span>
          )}
        </div>
        {hint && !error && (
          <p className="text-xs text-[var(--color-ink-muted)]">{hint}</p>
        )}
        {error && (
          <p className="text-xs text-[var(--color-danger)]">{error}</p>
        )}
      </div>
    );
  }
);
Input.displayName = "Input";

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: { value: string; label: string }[];
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, error, options, ...props }, ref) => {
    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label className="font-heading text-xs font-600 uppercase tracking-wide text-[var(--color-ink-secondary)]">
            {label}
          </label>
        )}
        <div className="relative w-full">
          <select
            ref={ref}
            className={cn(
              "w-full h-11 pl-3.5 pr-8 text-sm font-body appearance-none cursor-pointer",
              "bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)]",
              "text-[var(--color-ink)]",
              "transition-[border-color,box-shadow,background-color] duration-150 ease-out",
              "hover:border-[var(--color-hairline-strong)] hover:bg-[var(--color-surface-hover)]",
              "focus:outline-none focus:border-[var(--color-primary)] focus:shadow-[0_0_0_3px_var(--color-primary-light)]",
              error && "border-[var(--color-danger)] focus:border-[var(--color-danger)] focus:shadow-[0_0_0_3px_var(--color-danger-light)]",
              className
            )}
            {...props}
          >
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-[var(--color-ink-muted)]">
            <svg className="h-4 w-4 fill-current" viewBox="0 0 20 20">
              <path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" />
            </svg>
          </div>
        </div>
        {error && <p className="text-xs text-[var(--color-danger)]">{error}</p>}
      </div>
    );
  }
);
Select.displayName = "Select";
