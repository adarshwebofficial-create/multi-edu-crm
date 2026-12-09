"use client";
import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { useAuth, ROLE_NAV } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plans";
import { ALL_NAV_ITEMS } from "@/components/shared/Sidebar";
import { UpgradePlanModal } from "@/components/billing/UpgradePlanModal";
import { PiSignOut, PiLockKey } from "react-icons/pi";

interface MobileNavSheetProps {
  open: boolean;
  onClose: () => void;
}

export function MobileNavSheet({ open, onClose }: MobileNavSheetProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [upgradeModal, setUpgradeModal] = useState<{
    open: boolean;
    title?: string;
    message?: string;
    recommendedPlan?: "starter" | "growth" | "enterprise";
  }>({ open: false });

  // Filter nav items by role, same logic as Sidebar.tsx
  const allowedHrefs = user
    ? (ROLE_NAV[user.role] ?? ROLE_NAV["institute_owner"])
    : ROLE_NAV["institute_owner"];
  const navItems = ALL_NAV_ITEMS.filter((item) => allowedHrefs.includes(item.href));

  function handleLogout() {
    onClose();
    logout();
    router.push("/login");
  }

  let prevSection = "";

  return (
    <>
      <AnimatePresence>
        {open && (
          <>
            {/* Backdrop */}
            <motion.div
              key="mns-backdrop"
              className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onClose}
            />

            {/* Bottom Sheet */}
            <motion.div
              key="mns-sheet"
              className="fixed bottom-0 left-0 right-0 z-50 flex flex-col bg-[#161618]/95 backdrop-blur-2xl rounded-t-[20px] max-h-[85dvh] min-h-[40dvh] shadow-[0_-8px_40px_rgba(0,0,0,0.5)]"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              drag="y"
              dragConstraints={{ top: 0 }}
              dragElastic={0.15}
              onDragEnd={(_, info) => {
                if (info.offset.y > 100 || info.velocity.y > 500) onClose();
              }}
            >
              {/* Drag handle */}
              <div
                className="flex justify-center pt-3 pb-1 touch-none"
                style={{ touchAction: "none" }}
              >
                <div className="w-10 h-1 rounded-full bg-white/25" />
              </div>

              {/* User chip */}
              {user && (
                <div className="mx-3 mb-3 px-3 py-2.5 rounded-[14px] bg-white/[0.06] border border-white/[0.08]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full flex-shrink-0 overflow-hidden shadow-[0_2px_8px_rgba(0,122,255,0.4),inset_0_1px_0_rgba(255,255,255,0.25)]">
                      {user.photoUrl ? (
                        <img
                          src={user.photoUrl}
                          alt={user.name}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <span className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[#0A84FF] to-[#0066D6] font-heading font-600 text-[11px] text-white">
                          {user.initials}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-heading font-600 text-[13px] text-white/95 truncate leading-tight">
                        {user.name}
                      </p>
                      <p className="text-[11px] text-white/50 truncate mt-0.5">
                        {user.roleLabel}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Nav list */}
              <div
                className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-0.5 overscroll-contain"
                style={{ touchAction: "pan-y" }}
              >
                {navItems.map((item) => {
                  const showSection = item.section && item.section !== prevSection;
                  // eslint-disable-next-line react-hooks/immutability
                  if (item.section) prevSection = item.section;
                  const isActive =
                    pathname === item.href || pathname.startsWith(item.href + "/");
                  const isLocked =
                    !!user &&
                    !!item.requiredFeature &&
                    !hasPlanFeature(
                      user.subscriptionPlan,
                      user.subscriptionStatus,
                      user.subscriptionExpiresAt,
                      item.requiredFeature
                    );

                  return (
                    <React.Fragment key={item.href}>
                      {showSection && (
                        <p className="px-3 pt-4 pb-1.5 text-[10.5px] font-heading font-600 uppercase tracking-[0.06em] text-white/35 select-none">
                          {item.section}
                        </p>
                      )}
                      {isLocked ? (
                        <button
                          type="button"
                          onClick={() => {
                            setUpgradeModal({
                              open: true,
                              title: `${item.label} — Locked`,
                              message:
                                item.lockDescription ||
                                "Upgrade your plan to unlock this feature.",
                              recommendedPlan: item.recommendedPlan || "starter",
                            });
                            onClose();
                          }}
                          className={cn(
                            "w-full group relative flex items-center gap-3 py-[8.5px] px-3 rounded-[11px] cursor-pointer",
                            "font-heading font-500 text-[13.5px] tracking-[-0.01em]",
                            "text-white/45 hover:bg-white/[0.06] hover:text-white/75 transition-all duration-150 active:scale-[0.98]"
                          )}
                        >
                          <span className="flex-shrink-0 text-white/40 group-hover:text-white/70">
                            {item.icon}
                          </span>
                          <span className="truncate flex-1 text-left">{item.label}</span>
                          <PiLockKey size={14} className="text-[#FF9F0A] flex-shrink-0 opacity-85" />
                        </button>
                      ) : (
                        <Link
                          href={item.href}
                          onClick={onClose}
                          className={cn(
                            "group relative flex items-center gap-3 py-[8.5px] px-3 rounded-[11px]",
                            "font-heading font-500 text-[13.5px] tracking-[-0.01em]",
                            "transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]",
                            isActive
                              ? "bg-[#007AFF] text-white font-600 shadow-[0_2px_10px_rgba(0,122,255,0.36)]"
                              : "text-white/70 hover:bg-white/[0.08] hover:text-white"
                          )}
                        >
                          <span
                            className={cn(
                              "flex-shrink-0 transition-transform duration-150 group-hover:scale-105",
                              isActive ? "text-white" : "text-white/60 group-hover:text-white"
                            )}
                          >
                            {item.icon}
                          </span>
                          <span className="truncate">{item.label}</span>
                        </Link>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>

              {/* Footer — logout */}
              <div className="border-t border-white/[0.07] p-2.5">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[#FF453A] hover:bg-[#FF453A]/15 transition-all font-heading text-[12.5px] font-600"
                >
                  <PiSignOut size={16} className="flex-shrink-0" />
                  <span>Log Out</span>
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <UpgradePlanModal
        isOpen={upgradeModal.open}
        onClose={() => setUpgradeModal({ open: false })}
        title={upgradeModal.title}
        message={upgradeModal.message}
        recommendedPlan={upgradeModal.recommendedPlan}
      />
    </>
  );
}
