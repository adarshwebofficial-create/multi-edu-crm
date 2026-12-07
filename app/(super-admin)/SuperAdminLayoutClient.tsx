"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import {
  PiBuildings,
  PiChartLineUp,
  PiSignOut,
  PiArrowSquareOut,
  PiUsersThree,
  PiShield,
  PiKey,
  PiCurrencyInr,
  PiListChecks,
} from "react-icons/pi";
import { cn } from "@/lib/utils";

interface SuperAdminLayoutClientProps {
  children: React.ReactNode;
  /** Pre-resolved from server — used as fallback before client auth hydrates */
  userName: string;
}

const navItems = [
  { label: "Overview", href: "/super-admin", icon: PiChartLineUp },
  { label: "Payments & Discounts", href: "/super-admin/payments", icon: PiCurrencyInr },
  { label: "Plan Pricing", href: "/super-admin/plans", icon: PiListChecks },
  { label: "Institutes", href: "/super-admin/institutes", icon: PiBuildings },
  { label: "Users", href: "/super-admin/users", icon: PiUsersThree },
  { label: "Audit Logs", href: "/super-admin/audit", icon: PiShield },
  { label: "Security", href: "/super-admin/security", icon: PiKey },
];

export default function SuperAdminLayoutClient({
  children,
  userName,
}: SuperAdminLayoutClientProps) {
  const pathname = usePathname();
  const { logout, user } = useAuth();
  const displayName = user?.name || userName;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      {/* ── Top Enterprise Header Bar ── */}
      <header className="h-14 bg-slate-800 border-b border-slate-600 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-50 text-white select-none">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="font-heading font-700 text-sm tracking-tight text-white">EXPECTO</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono text-white bg-slate-600 border border-slate-500 uppercase">
              Root
            </span>
          </div>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Super admin navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/super-admin"
                  ? pathname === "/super-admin"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors",
                    isActive
                      ? "bg-white text-slate-900 font-semibold"
                      : "text-slate-200 hover:text-white hover:bg-slate-600"
                  )}
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="hidden sm:inline-flex items-center gap-1.5 text-xs text-white hover:text-white px-2.5 py-1 rounded bg-slate-600 hover:bg-slate-500 border border-slate-500 transition-colors"
          >
            <span>CRM Console</span>
            <PiArrowSquareOut size={12} aria-hidden="true" />
          </Link>

          <div className="flex items-center gap-2 pl-3 border-l border-slate-500">
            <div className="text-right hidden sm:block">
              <p className="text-xs text-white font-semibold leading-none">{displayName}</p>
              <p className="text-[10px] text-slate-300 font-mono mt-0.5">super_admin</p>
            </div>
            <button
              onClick={logout}
              className="p-1.5 text-slate-200 hover:text-white hover:bg-slate-600 rounded transition-colors cursor-pointer"
              title="Sign Out"
              aria-label="Sign out"
            >
              <PiSignOut size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* ── Sub-header mobile navigation ── */}
      <div className="lg:hidden bg-slate-700 border-b border-slate-600 px-3 py-1.5 flex gap-1 overflow-x-auto text-xs">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/super-admin"
              ? pathname === "/super-admin"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1 rounded whitespace-nowrap",
                isActive ? "bg-white text-slate-900 font-semibold" : "text-slate-200 hover:text-white hover:bg-slate-600"
              )}
            >
              <Icon size={13} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>

      {/* ── Main High-Density Workspace ── */}
      <main className="flex-1 p-4 sm:p-6 max-w-7xl mx-auto w-full">
        {children}
      </main>
    </div>
  );
}
