"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  /** Accessible label shown to screen readers when loading=true. Defaults to "Loading". */
  loadingLabel?: string;
  icon?: React.ReactNode;
  iconPosition?: "left" | "right";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      loadingLabel = "Loading",
      icon,
      iconPosition = "left",
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    const base =
      "inline-flex items-center justify-center gap-2 font-heading font-600 tracking-[-0.01em] transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] cursor-pointer select-none disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#007AFF]/20";

    const variants = {
      primary:
        "bg-[#007AFF] text-white hover:bg-[#0066D6] shadow-[0_2px_8px_rgba(0,122,255,0.28),inset_0_1px_0_rgba(255,255,255,0.22)]",
      secondary:
        "bg-white/90 backdrop-blur-sm border border-black/[0.08] text-[var(--color-ink)] hover:bg-white hover:border-black/[0.14] shadow-[0_1px_2px_rgba(0,0,0,0.04)]",
      ghost:
        "bg-transparent text-[var(--color-ink-secondary)] hover:bg-black/[0.05] hover:text-[var(--color-ink)]",
      danger:
        "bg-[#FF3B30]/10 border border-[#FF3B30]/20 text-[#FF3B30] hover:bg-[#FF3B30]/15",
    };

    const sizes = {
      sm: "min-h-[38px] h-9.5 px-4 text-[13px] rounded-[11px]",
      md: "min-h-[42px] h-10.5 px-5 text-[14px] rounded-[12px]",
      lg: "min-h-[46px] h-11.5 px-7 text-[15px] rounded-[14px]",
    };

    return (
      <button
        ref={ref}
        className={cn(base, variants[variant], sizes[size], className)}
        disabled={disabled || loading}
        aria-disabled={disabled || loading}
        aria-busy={loading}
        {...props}
      >
        {loading ? (
          <>
            <svg
              className="animate-spin w-4 h-4 flex-shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            {/* Visible loading text replaces children; screen readers read aria-label */}
            <span className="sr-only">{loadingLabel}</span>
            {children}
          </>
        ) : (
          <>
            {icon && iconPosition === "left" && (
              <span className="flex-shrink-0" aria-hidden="true">{icon}</span>
            )}
            {children}
            {icon && iconPosition === "right" && (
              <span className="flex-shrink-0" aria-hidden="true">{icon}</span>
            )}
          </>
        )}
      </button>
    );
  }
);
Button.displayName = "Button";
