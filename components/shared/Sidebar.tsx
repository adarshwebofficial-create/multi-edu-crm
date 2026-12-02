"use client";
import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuth, ROLE_NAV } from "@/lib/auth";
import {
  PiGauge, PiUsers, PiStudent, PiCalendarBlank,
  PiCurrencyInr, PiCheckSquare, PiExam, PiChalkboardTeacher,
  PiChatTeardropDots, PiChartLine, PiGearSix, PiCaretLeft,
  PiCaretRight, PiGraduationCap, PiHouseLine, PiSignOut, PiBook,
  PiBell, PiMegaphone, PiClockCountdown,
} from "react-icons/pi";
import { BrandLogo } from "./BrandLogo";

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  section?: string;
}

const ALL_NAV_ITEMS: NavItem[] = [
  { label: "Dashboard",       href: "/dashboard",     icon: <PiGauge size={18} /> },
  { label: "Follow-ups",      href: "/followups",     icon: <PiClockCountdown size={18} />,  section: "Admissions" },
  { label: "Leads",           href: "/leads",         icon: <PiUsers size={18} /> },
  { label: "Students",        href: "/students",      icon: <PiStudent size={18} /> },
  { label: "Batches & Courses", href: "/batches",     icon: <PiCalendarBlank size={18} /> },
  { label: "Fees",            href: "/fees",          icon: <PiCurrencyInr size={18} />,       section: "Academic" },
  { label: "Attendance",      href: "/attendance",    icon: <PiCheckSquare size={18} /> },
  { label: "Tests & Results", href: "/exams",         icon: <PiExam size={18} /> },
  { label: "Study Material",  href: "/materials",     icon: <PiBook size={18} /> },
  { label: "Faculty",         href: "/faculty",       icon: <PiChalkboardTeacher size={18} /> },
  { label: "Announcements",   href: "/announcements", icon: <PiMegaphone size={18} />,         section: "Manage" },
  { label: "Communication",   href: "/communication", icon: <PiChatTeardropDots size={18} /> },
  { label: "Reports",         href: "/reports",       icon: <PiChartLine size={18} /> },
  { label: "Settings",        href: "/settings",      icon: <PiGearSix size={18} /> },
];

interface SidebarProps {
  collapsed?: boolean;
  onToggle?: () => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

export function Sidebar({ collapsed = false, onToggle, mobileOpen = false, onMobileClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  // Filter nav items based on role.
  // Fall back to institute_owner (full access) when no user is available
  // (e.g. during the initial hydration frame before the session loads).
  const allowedHrefs = user ? (ROLE_NAV[user.role] ?? ROLE_NAV["institute_owner"]) : ROLE_NAV["institute_owner"];
  const navItems = ALL_NAV_ITEMS.filter((item) => allowedHrefs.includes(item.href));

  function handleLogout() {
    logout();
    router.push("/login");
  }

  let prevSection = "";

  return (
    <aside className={cn(
      "fixed top-0 left-0 z-40 flex flex-col",
      "bg-[#161618]/92 backdrop-blur-2xl saturate-[180%] border-r border-white/[0.08]",
      "shadow-[4px_0_24px_rgba(0,0,0,0.08)]",
      "transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]",
      // Desktop: full screen height, always visible, collapsible
      "hidden md:flex md:h-screen",
      collapsed ? "md:w-[68px]" : "md:w-[248px]",
      // Mobile: slide in/out, height stops above the bottom nav bar (56px)
      mobileOpen && "flex w-[248px] !block",
      // On mobile when open: full height minus bottom nav
      mobileOpen ? "h-[calc(100dvh-56px)]" : "h-screen"
    )}>

      {/* Logo */}
      <div className={cn(
        "flex items-center border-b border-white/[0.07] h-[var(--topbar-height)]",
        collapsed ? "justify-center px-0" : "px-4"
      )}>
        <BrandLogo size="sm" showText={!collapsed} theme="dark" />
      </div>

      {/* Logged-in user chip */}
      {user && !collapsed && (
        <div className="mx-3 mt-3.5 mb-1.5 px-3 py-2.5 rounded-[14px] bg-white/[0.06] border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-gradient-to-b from-[#0A84FF] to-[#0066D6] flex items-center justify-center font-heading font-600 text-[11px] text-white flex-shrink-0 shadow-[0_2px_8px_rgba(0,122,255,0.4),inset_0_1px_0_rgba(255,255,255,0.25)]">
              {user.initials}
            </div>
            <div className="min-w-0">
              <p className="font-heading font-600 text-[13px] text-white/95 truncate leading-tight">{user.name}</p>
              <p className="text-[11px] text-white/50 truncate mt-0.5">{user.roleLabel}</p>
            </div>
          </div>
        </div>
      )}

      {/* Nav items */}
      <nav className="flex-1 overflow-y-auto py-2 px-2.5 space-y-0.5 pb-4 scrollbar-none">
        {navItems.map((item) => {
          const showSection = item.section && item.section !== prevSection;
          if (item.section) prevSection = item.section;
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/");

          return (
            <React.Fragment key={item.href}>
              {showSection && !collapsed && (
                <p className="px-3 pt-4 pb-1.5 text-[10.5px] font-heading font-600 uppercase tracking-[0.06em] text-white/35 select-none">
                  {item.section}
                </p>
              )}
              {showSection && collapsed && <div className="my-2 mx-2.5 border-t border-white/[0.08]" />}
              <Link
                href={item.href}
                onClick={onMobileClose}
                className={cn(
                  "group relative flex items-center gap-3 py-[8.5px] px-3 rounded-[11px]",
                  "font-heading font-500 text-[13.5px] tracking-[-0.01em]",
                  "transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]",
                  isActive
                    ? "bg-[#007AFF] text-white font-600 shadow-[0_2px_10px_rgba(0,122,255,0.36),inset_0_1px_0_rgba(255,255,255,0.22)]"
                    : "text-white/70 hover:bg-white/[0.08] hover:text-white",
                  collapsed && "justify-center px-0 py-2.5"
                )}
                title={collapsed ? item.label : undefined}
              >
                <span className={cn(
                  "flex-shrink-0 transition-transform duration-150 group-hover:scale-105",
                  isActive ? "text-white" : "text-white/60 group-hover:text-white"
                )}>
                  {item.icon}
                </span>
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            </React.Fragment>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div className="border-t border-white/[0.07] p-2.5 space-y-1">
        {/* Collapse toggle */}
        <button
          onClick={onToggle}
          className={cn(
            "w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px]",
            "text-white/60 hover:text-white hover:bg-white/[0.08]",
            "transition-all duration-150 active:scale-[0.98]",
            "font-heading text-[12.5px] font-500 cursor-pointer",
            collapsed && "justify-center px-0"
          )}
        >
          {collapsed ? <PiCaretRight size={16} /> : <><PiCaretLeft size={16} /><span>Collapse</span></>}
        </button>

        {/* Logout button */}
        <button
          onClick={handleLogout}
          className={cn(
            "w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px]",
            "text-[#FF453A] hover:bg-[#FF453A]/15",
            "transition-all duration-150 active:scale-[0.98]",
            "font-heading text-[12.5px] font-600 cursor-pointer",
            collapsed && "justify-center px-0"
          )}
          title={collapsed ? "Log Out" : undefined}
        >
          <PiSignOut size={16} className="flex-shrink-0" />
          {!collapsed && <span>Log Out</span>}
        </button>
      </div>
    </aside>
  );
}
