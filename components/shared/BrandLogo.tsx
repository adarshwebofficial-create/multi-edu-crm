"use client";
import React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  theme?: "light" | "dark";
  className?: string;
}

export function BrandLogo({
  size = "md",
  showText = true,
  theme = "dark",
  className,
}: BrandLogoProps) {
  const dimensions = {
    sm: { img: 24, text: "text-xs", sub: "text-[9px]" },
    md: { img: 32, text: "text-sm", sub: "text-[10px]" },
    lg: { img: 40, text: "text-base", sub: "text-[11px]" },
  }[size];

  const textColor = theme === "dark" ? "text-white" : "text-[#18181B]";
  const subColor = theme === "dark" ? "text-white/60" : "text-[#71717A]";

  return (
    <div className={cn("flex items-center gap-2.5 select-none", className)}>
      <div
        className={cn(
          "relative flex-shrink-0 rounded-full overflow-hidden shadow-sm ring-1",
          theme === "dark" ? "ring-white/10" : "ring-black/5"
        )}
        style={{ width: dimensions.img, height: dimensions.img }}
      >
        <Image
          src="/logo.png"
          alt="Expecto EduCRM"
          width={dimensions.img}
          height={dimensions.img}
          className="object-cover w-full h-full"
          priority
          unoptimized
        />
      </div>

      {showText && (
        <div className="min-w-0 leading-tight">
          <p className={cn("font-heading font-700 tracking-tight", dimensions.text, textColor)}>
            Expecto
          </p>
          <p className={cn("font-heading font-600 tracking-[0.16em] uppercase", dimensions.sub, subColor)}>
            EduCRM
          </p>
        </div>
      )}
    </div>
  );
}
