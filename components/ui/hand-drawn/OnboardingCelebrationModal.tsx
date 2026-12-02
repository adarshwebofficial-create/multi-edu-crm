"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { PiArrowRight, PiSparkle } from "react-icons/pi";
import { useRouter } from "next/navigation";

interface CelebrationModalProps {
  isOpen: boolean;
  instituteName: string;
  slug: string;
  /**
   * Where to go once the celebration finishes. Required for the onboarding
   * funnel to work — without it the modal falls back to /dashboard.
   */
  onProceed?: () => void;
}

// Seconds the modal waits before auto-advancing to the next onboarding step.
const AUTO_ADVANCE_SECONDS = 4;

// Confetti particle definition
const PARTICLES = Array.from({ length: 32 }, (_, i) => ({
  id: i,
  x: (Math.random() - 0.5) * 440,
  y: -(Math.random() * 260 + 80),
  rot: Math.random() * 720 - 360,
  scale: Math.random() * 0.6 + 0.6,
  color: [
    "#3B82F6",
    "#10B981",
    "#F59E0B",
    "#EC4899",
    "#8B5CF6",
    "#06B6D4",
    "#F97316",
  ][i % 7],
  shape: i % 3 === 0 ? "circle" : i % 3 === 1 ? "rect" : "strip",
  delay: Math.random() * 0.35,
}));

export function OnboardingCelebrationModal({
  isOpen,
  instituteName,
  slug,
  onProceed,
}: CelebrationModalProps) {
  const router = useRouter();
  const [countdown, setCountdown] = useState(AUTO_ADVANCE_SECONDS);
  const launchedRef = useRef(false);

  // `onProceed` is usually an inline arrow, so its identity changes on every
  // parent render. Mirroring it into a ref keeps the timer from restarting
  // each time the parent re-renders.
  const onProceedRef = useRef(onProceed);
  useEffect(() => {
    onProceedRef.current = onProceed;
  });

  // Hand off exactly once. The navigation is deferred to its own macrotask so
  // it never lands in the same task as the countdown state update — calling
  // router.push() from a state-update batch made Next's Router setState fire
  // mid-render ("Cannot update a component (Router) while rendering a
  // different component"), which left the /subscribe hand-off unreliable.
  const fire = useCallback(() => {
    if (launchedRef.current) return;
    launchedRef.current = true;
    if (onProceedRef.current) onProceedRef.current();
    else router.push("/dashboard");
  }, [router]);

  useEffect(() => {
    if (!isOpen) return;

    let remaining = AUTO_ADVANCE_SECONDS;
    let timer: ReturnType<typeof setTimeout>;

    const tick = () => {
      remaining -= 1;
      if (remaining > 0) {
        setCountdown(remaining);
        timer = setTimeout(tick, 1000);
        return;
      }
      setCountdown(0);
      timer = setTimeout(fire, 0);
    };

    timer = setTimeout(tick, 1000);
    return () => clearTimeout(timer);
  }, [isOpen, fire]);

  const handleLaunch = () => {
    fire();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop with subtle blur */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-[#0F172A]/70 backdrop-blur-md"
          />

          {/* Dialog Container */}
          <motion.div
            initial={{ scale: 0.8, opacity: 0, y: 30 }}
            animate={{
              scale: 1,
              opacity: 1,
              y: 0,
              transition: {
                type: "spring",
                damping: 22,
                stiffness: 280,
              },
            }}
            exit={{ scale: 0.85, opacity: 0, y: 20 }}
            className="relative w-full max-w-md bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-100 text-center overflow-hidden z-10"
          >
            {/* Confetti Explosion System */}
            <div className="absolute top-1/3 left-1/2 -translate-x-1/2 pointer-events-none w-0 h-0">
              {PARTICLES.map((p) => (
                <motion.div
                  key={p.id}
                  initial={{ x: 0, y: 0, scale: 0, rotate: 0, opacity: 1 }}
                  animate={{
                    x: p.x,
                    y: [0, p.y, p.y + 360],
                    rotate: p.rot,
                    scale: [0, p.scale, p.scale * 0.8],
                    opacity: [1, 1, 0],
                  }}
                  transition={{
                    duration: 2.8,
                    delay: p.delay,
                    ease: "easeOut",
                  }}
                  className="absolute"
                  style={{
                    width: p.shape === "strip" ? "12px" : p.shape === "rect" ? "8px" : "7px",
                    height: p.shape === "strip" ? "4px" : p.shape === "rect" ? "8px" : "7px",
                    borderRadius: p.shape === "circle" ? "50%" : "2px",
                    backgroundColor: p.color,
                  }}
                />
              ))}
            </div>

            {/* Generated High-Definition 2D Celebration Art */}
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{
                scale: 1,
                opacity: 1,
                y: [0, -6, 0],
              }}
              transition={{
                scale: { duration: 0.5, type: "spring" },
                y: { repeat: Infinity, duration: 3, ease: "easeInOut" },
              }}
              className="relative mx-auto w-44 h-44 mb-3 rounded-2xl overflow-hidden border border-amber-200/80 shadow-lg bg-gradient-to-b from-amber-50 to-white p-1 select-none"
            >
              <Image
                src="/images/illustrations/onboarding-success.jpg"
                alt="Celebration Trophy & Graduate"
                fill
                sizes="200px"
                className="object-contain"
                priority
              />
            </motion.div>

            {/* Title & Congratulations Message */}
            <motion.div
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.2 }}
            >
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-heading font-700 uppercase tracking-wider mb-2">
                <PiSparkle size={14} className="animate-spin text-emerald-600" />
                Setup Complete!
              </div>

              <h2 className="font-heading font-800 text-2xl text-[#0F172A] tracking-tight">
                {instituteName || "Your Institute"} is Live!
              </h2>

              <p className="text-sm text-[#64748B] mt-2 max-w-sm mx-auto leading-relaxed">
                Your portal domain, automated batches, and fee receipts are officially configured.
              </p>
            </motion.div>

            {/* Live Domain Pill */}
            <motion.div
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="mt-4 p-3 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-between text-xs"
            >
              <span className="text-slate-500 font-medium">Your Student Portal</span>
              <span className="font-mono font-semibold text-[#1E40AF]">
                app.expecto.in/{slug || "workspace"}
              </span>
            </motion.div>

            {/* Launch CTA */}
            <motion.div
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="mt-6"
            >
              <button
                onClick={handleLaunch}
                className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#1E40AF] to-[#2563EB] hover:from-[#1E3A8A] hover:to-[#1D4ED8] text-white font-heading font-700 text-sm shadow-lg shadow-blue-900/20 hover:shadow-xl transition-all duration-200 flex items-center justify-center gap-2 group cursor-pointer"
              >
                <span>Enter Institute Dashboard</span>
                <PiArrowRight
                  size={18}
                  className="transition-transform duration-200 group-hover:translate-x-1"
                />
              </button>

              <p className="text-[11px] text-slate-400 mt-3 font-mono">
                Auto-redirecting in {countdown}s…
              </p>
            </motion.div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
