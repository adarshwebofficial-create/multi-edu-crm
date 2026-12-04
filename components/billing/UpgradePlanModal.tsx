"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  PiCrown,
  PiX,
  PiCheckCircle,
  PiArrowRight,
  PiLockKey,
} from "react-icons/pi";

interface UpgradePlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  message?: string;
  recommendedPlan?: "starter" | "growth" | "enterprise";
  featureName?: string;
}

export function UpgradePlanModal({
  isOpen,
  onClose,
  title = "Upgrade Your Subscription Plan",
  message = "This feature or capacity limit requires a higher subscription plan.",
  recommendedPlan = "growth",
  featureName,
}: UpgradePlanModalProps) {
  const router = useRouter();

  if (!isOpen) return null;

  const planName =
    recommendedPlan === "enterprise"
      ? "Pro Enterprise (₹100/mo)"
      : recommendedPlan === "starter"
      ? "Starter (₹50/mo)"
      : "Growth (₹70/mo)";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div className="relative z-10 w-full max-w-md backdrop-blur-2xl saturate-[180%] bg-white/95 border border-black/[0.08] rounded-[22px] shadow-[var(--shadow-modal)] overflow-hidden animate-slide-up">
        {/* Header */}
        <div className="bg-black/[0.025] border-b border-black/[0.06] p-5 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#007AFF]/12 flex items-center justify-center text-[#007AFF] flex-shrink-0">
              <PiLockKey size={20} />
            </div>
            <div>
              <p className="text-[11px] font-heading font-700 tracking-wider text-[#007AFF] uppercase">
                Plan Upgrade Required
              </p>
              <h3 className="font-heading font-700 text-base text-[var(--color-ink)] leading-tight">
                {title}
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-[#94A3B8] hover:text-[#0F172A] transition-colors p-1"
          >
            <PiX size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 text-xs font-body text-[#475569]">
          <p className="leading-relaxed text-[#334155]">
            {message}
          </p>

          <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-heading font-700 text-xs text-[#0F172A]">
                Recommended: {planName}
              </span>
              <span className="text-[10px] font-mono uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">
                Affordable
              </span>
            </div>
            <p className="text-[11px] text-[#64748B]">
              {recommendedPlan === "enterprise"
                ? "Includes Unlimited Students, QR Code ID Cards, Custom Logo Branding, and Full Excel Export."
                : recommendedPlan === "starter"
                ? "Includes up to 60 Students, 3 Batches, Tests & Results, Study Materials (150 MB), and Announcements."
                : "Includes up to 250 Students, 5 Staff Logins, 10 Batches, Reports, and 1-Click WhatsApp Parent Alerts."}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="bg-[#F8FAFC] px-6 py-4 border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="text-xs text-[#64748B] hover:text-[#0F172A]"
          >
            Maybe Later
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              onClose();
              router.push("/settings?tab=Billing");
            }}
            className="text-xs font-heading font-700 bg-[#1E40AF] hover:bg-[#1E3A8A] text-white shadow-2xs"
            icon={<PiArrowRight size={14} />}
            iconPosition="right"
          >
            Upgrade Plan Now
          </Button>
        </div>
      </div>
    </div>
  );
}
