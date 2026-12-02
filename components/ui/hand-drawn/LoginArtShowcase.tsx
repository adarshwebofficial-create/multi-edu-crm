"use client";

import React from "react";
import Image from "next/image";
import { BrandLogo } from "@/components/shared/BrandLogo";

export function LoginArtShowcase() {
  return (
    <div className="relative w-full h-full min-h-screen bg-[#070B14] text-white overflow-hidden flex flex-col justify-between select-none">
      {/* ── Background Illustration Art (Clean, Full View, Unblocked) ── */}
      <div className="absolute inset-0 z-0">
        <Image
         src="/images/login-bg.webp"
          alt="Coaching Institute Education Ecosystem"
          fill
          priority
          sizes="50vw"
          className="object-cover object-center"
        />
        {/* Subtle, smooth top & bottom gradients for pristine text readability */}
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-[#070B14]/80 via-[#070B14]/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#070B14] via-[#070B14]/85 to-transparent" />
      </div>

      {/* ── Top Bar: Pure Brand Logo Only (No fake pills or badges) ── */}
      <div className="relative z-10 p-8 lg:p-10">
        <BrandLogo size="lg" theme="dark" />
      </div>

      {/* ── Bottom Content: Clean, Sophisticated Typography (Notion/Linear Style) ── */}
      <div className="relative z-10 p-8 lg:p-10">
        <h1 className="font-heading font-700 text-2xl lg:text-3xl text-white tracking-tight leading-snug">
          Run your institute.<br />
          <span className="text-slate-300 font-normal">Not your spreadsheets.</span>
        </h1>

        <p className="text-sm text-slate-400 mt-2.5 max-w-md leading-relaxed font-body">
          The modern platform for coaching admissions, batch schedules, fees, and student communication.
        </p>
      </div>
    </div>
  );
}
