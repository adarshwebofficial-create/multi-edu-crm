"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PiLockKey, PiArrowRight, PiSparkle } from "react-icons/pi";

interface PlanLockCardProps {
  title: string;
  description: string;
  requiredPlanLabel: string;
  ctaLabel?: string;
}

export function PlanLockCard({
  title,
  description,
  requiredPlanLabel,
  ctaLabel = "Upgrade Plan Now",
}: PlanLockCardProps) {
  const router = useRouter();

  return (
    <div className="apple-card p-8 sm:p-10 text-center max-w-lg mx-auto my-8">
      <div className="w-14 h-14 rounded-[18px] bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center mx-auto mb-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
        <PiLockKey size={26} />
      </div>

      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF9500]/12 text-[#B25000] text-[11px] font-heading font-600 mb-3">
        <PiSparkle size={12} />
        <span>{requiredPlanLabel}</span>
      </span>

      <h2 className="font-heading font-700 text-[20px] text-[var(--color-ink)] tracking-tight">
        {title}
      </h2>
      <p className="text-[13.5px] text-[var(--color-ink-muted)] mt-2 leading-relaxed">
        {description}
      </p>

      <div className="mt-6 flex justify-center">
        <Button
          variant="primary"
          size="md"
          icon={<PiArrowRight size={15} />}
          iconPosition="right"
          onClick={() => router.push("/settings?tab=Billing")}
        >
          {ctaLabel}
        </Button>
      </div>
    </div>
  );
}
