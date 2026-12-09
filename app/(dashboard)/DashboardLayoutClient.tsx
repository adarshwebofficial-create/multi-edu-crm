"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Sidebar } from "@/components/shared/Sidebar";
import { Topbar } from "@/components/shared/Topbar";
import { CommandPalette } from "@/components/shared/CommandPalette";
import { MobileNavSheet } from "@/components/shared/MobileNavSheet";
import { useAuth, requiresPlanSelection } from "@/lib/auth";
import { cn } from "@/lib/utils";
import {
  PiGauge, PiUsers, PiStudent,
  PiCurrencyInr, PiDotsThree,
  PiSpinner,
} from "react-icons/pi";

function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return isMobile;
}

// Bottom nav shows only the 4 most-used items + a "More" trigger on mobile
const MOBILE_NAV_LINKS = [
  { label: "Home",     href: "/dashboard", icon: <PiGauge size={20} /> },
  { label: "Leads",    href: "/leads",     icon: <PiUsers size={20} /> },
  { label: "Students", href: "/students",  icon: <PiStudent size={20} /> },
  { label: "Fees",     href: "/fees",      icon: <PiCurrencyInr size={20} /> },
];

export default function DashboardLayoutClient({
  children,
}: {
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const isMobile = useIsMobile();
  const pathname = usePathname();
  const router = useRouter();
  const { user, hydrated, loading } = useAuth();

  // Global keyboard shortcut
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Client-side funnel guard (UX convenience — the server layout in
  // app/(dashboard)/layout.tsx is the authoritative boundary).
  // Mirrors the server checks: onboarding first, then plan selection.
  const needsOnboarding = !!user && user.onboardingCompleted === false;
  const needsPlan = requiresPlanSelection(user);

  useEffect(() => {
    if (!hydrated || loading) return;
    if (needsOnboarding) {
      router.replace("/onboarding");
      return;
    }
    if (needsPlan) {
      router.replace("/subscribe");
    }
  }, [hydrated, loading, needsOnboarding, needsPlan, router]);

  // Show loading spinner while auth hydrates or while redirecting
  if (!hydrated || loading || needsOnboarding || needsPlan) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)] flex items-center justify-center">
        <PiSpinner size={28} className="animate-spin text-[var(--color-gold)]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-16 md:pb-0">
      {/* Mobile sidebar overlay — only shown on tablet when sidebar slides in */}
      {mobileOpen && !isMobile && (
        <div
          className="fixed inset-0 z-30 bg-black/35 backdrop-blur-xs md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen && !isMobile}
        onMobileClose={() => setMobileOpen(false)}
      />
      <MobileNavSheet open={mobileOpen && isMobile} onClose={() => setMobileOpen(false)} />
      <Topbar
        sidebarCollapsed={collapsed}
        onCommandPalette={() => setCmdOpen(true)}
        onMobileMenuToggle={() => setMobileOpen((v) => !v)}
      />
      <main
        className={cn(
          "transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] pt-[var(--topbar-height)]",
          "md:pl-[248px]",
          collapsed && "md:pl-[68px]"
        )}
      >
        <div className="p-4 sm:p-5 md:p-7 max-w-[1440px] mx-auto">{children}</div>
      </main>

      {/* Mobile bottom navigation bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/82 backdrop-blur-2xl saturate-[180%] border-t border-black/[0.08] safe-area-inset-bottom"
        aria-label="Mobile navigation"
      >
        <div className="flex items-stretch h-14">
          {MOBILE_NAV_LINKS.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex-1 flex flex-col items-center justify-center gap-0.5 transition-all duration-150 select-none",
                  isActive
                    ? "text-[var(--color-gold-text)]"
                    : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                )}
              >
                <span
                  className={cn(
                    "flex items-center justify-center w-8 h-6 rounded-full transition-all",
                    isActive && "bg-[var(--color-gold-light)]"
                  )}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                <span className="text-[9px] font-heading font-600 leading-none">{item.label}</span>
              </Link>
            );
          })}

          {/* "More" opens the sidebar — it's an action, not a navigation link */}
          <button
            onClick={() => setMobileOpen(true)}
            aria-label="Open full navigation menu"
            aria-expanded={mobileOpen}
            className="flex-1 flex flex-col items-center justify-center gap-0.5 transition-all duration-150 select-none text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            <span
              className="flex items-center justify-center w-8 h-6 rounded-full transition-all"
              aria-hidden="true"
            >
              <PiDotsThree size={20} />
            </span>
            <span className="text-[9px] font-heading font-600 leading-none">More</span>
          </button>
        </div>
      </nav>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
