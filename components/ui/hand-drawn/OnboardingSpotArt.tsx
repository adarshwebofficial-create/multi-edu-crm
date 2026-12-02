"use client";

import React from "react";
import Image from "next/image";
import { motion } from "framer-motion";

/**
 * Step 1: Institute Profile Illustration
 * High-definition 2D hand-drawn editorial art of modern academy facade with books and pencil
 */
export function OnboardingProfileSpotArt({ className = "w-28 h-28" }: { className?: string }) {
  return (
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.4 }}
      className={`relative rounded-2xl overflow-hidden shadow-md border border-slate-200/80 bg-white select-none ${className}`}
    >
      <Image
        src="/images/illustrations/onboarding-profile.jpg"
        alt="Institute Setup"
        fill
        sizes="160px"
        className="object-contain p-1"
        priority
      />
    </motion.div>
  );
}

/**
 * Step 2: Contact & Location Spot Art
 * High-definition 2D hand-drawn editorial art of campus map with location pin and envelope
 */
export function OnboardingContactSpotArt({ className = "w-28 h-28" }: { className?: string }) {
  return (
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.4 }}
      className={`relative rounded-2xl overflow-hidden shadow-md border border-slate-200/80 bg-white select-none ${className}`}
    >
      <Image
        src="/images/illustrations/onboarding-contact.jpg"
        alt="Campus Location"
        fill
        sizes="160px"
        className="object-contain p-1"
        priority
      />
    </motion.div>
  );
}
