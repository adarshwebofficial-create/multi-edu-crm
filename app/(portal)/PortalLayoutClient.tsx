"use client";
import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import { cn } from "@/lib/utils";
import {
  PiGraduationCap, PiCalendarCheck, PiCurrencyInr,
  PiExam, PiBell, PiBook, PiFileText, PiSignOut,
  PiInfo, PiWarning, PiXCircle, PiCheckCircle,
  PiListChecks,
} from "react-icons/pi";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { useAuth } from "@/lib/auth";
import { timeAgo, SEVERITY_STYLES } from "@/lib/notification-ui";

// ── Types ────────────────────────────────────────────────────────────────────

interface PortalStudent {
  id: string;
  admissionNumber: string;
  fullName: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  photoUrl: string | null;
  batchName: string | null;
  stream: string | null;
  board: string | null;
}

interface PortalBatch {
  id: string;
  name: string;
  course: string;
  stream: string;
  subject: string;
  daysOfWeek: string[];
  timing: string | null;
}

interface PortalAttendance {
  percent: number;
  totalDays: number;
  presentDays: number;
}

interface PortalLastResult {
  marksObtained: number;
  totalMarks: number | null;
}

interface PortalMe {
  student: PortalStudent;
  batch: PortalBatch | null;
  attendance: PortalAttendance;
  lastResult: PortalLastResult | null;
}

interface PersistedNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  severity: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
  read: boolean;
}

interface NotifState {
  notifications: PersistedNotification[];
  unreadCount: number;
}

// ── Nav config ───────────────────────────────────────────────────────────────

const navItems = [
  { label: "Overview",      href: "/portal",               icon: <PiGraduationCap size={18} /> },
  { label: "Attendance",    href: "/portal/attendance",    icon: <PiCalendarCheck size={18} /> },
  { label: "My Fees",       href: "/portal/fees",          icon: <PiCurrencyInr size={18} /> },
  { label: "Tests",         href: "/portal/exams",         icon: <PiListChecks size={18} /> },
  { label: "Results",       href: "/portal/results",       icon: <PiExam size={18} /> },
  { label: "Documents",     href: "/portal/documents",     icon: <PiFileText size={18} /> },
  { label: "Materials",     href: "/portal/materials",     icon: <PiBook size={18} /> },
  { label: "Announcements", href: "/portal/announcements", icon: <PiBell size={18} /> },
];

// ── Severity icon helper ──────────────────────────────────────────────────────

function SeverityIcon({ severity, size = 13 }: { severity: string; size?: number }) {
  switch (severity) {
    case "success": return <PiCheckCircle size={size} />;
    case "warning": return <PiWarning size={size} />;
    case "error":
    case "danger":  return <PiXCircle size={size} />;
    default:        return <PiInfo size={size} />;
  }
}

// ── Component ────────────────────────────────────────────────────────────────

export default function PortalLayoutClient({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth();
  const [me, setMe] = useState<PortalMe | null>(null);
  const [loading, setLoading] = useState(true);

  // Notification state
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifState, setNotifState] = useState<NotifState>({ notifications: [], unreadCount: 0 });
  const [markedRead, setMarkedRead] = useState(false);
  const markTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/portal/me", { credentials: "include" });
        const json = await res.json() as { success: boolean; data?: PortalMe };
        if (!cancelled) {
          setMe(json.success && json.data ? json.data : null);
        }
      } catch {
        if (!cancelled) setMe(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { credentials: "include" });
      const data = await res.json();
      if (data.success && data.data) {
        setNotifState({
          notifications: data.data.notifications ?? [],
          unreadCount: data.data.unreadCount ?? 0,
        });
        setMarkedRead(false);
      }
    } catch {
      // silently fail
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60_000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  // On dropdown open: wait 2s then mark-all-read and refetch
  useEffect(() => {
    if (notifOpen && !markedRead && notifState.unreadCount > 0) {
      markTimerRef.current = setTimeout(async () => {
        setNotifState((prev) => ({
          ...prev,
          unreadCount: 0,
          notifications: prev.notifications.map((n) => ({
            ...n,
            read: true,
            readAt: new Date().toISOString(),
          })),
        }));
        setMarkedRead(true);
        try {
          await fetch("/api/notifications", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({}),
            credentials: "include",
          });
        } catch {
          // ignore
        }
        await fetchNotifications();
      }, 2000);
    }
    return () => {
      if (markTimerRef.current) clearTimeout(markTimerRef.current);
    };
  }, [notifOpen, markedRead, notifState.unreadCount, fetchNotifications]);

  const initials = me?.student?.fullName
    ? me.student.fullName.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()
    : "ST";
  const displayName  = me?.student?.fullName ?? (loading ? "Loading..." : "Student");
  const displaySub   = me?.student
    ? `${me.student.admissionNumber} · ${me.student.stream ?? me.batch?.name ?? ""}`
    : "";
  const attendancePct = me?.attendance?.percent ?? 0;

  async function handleSignOut() {
    await logout();
    router.push("/login");
  }

  const { notifications, unreadCount } = notifState;

  // During exam taking, render only children — no nav, no distractions
  const isExamTakePage = /^\/portal\/exams\/[^/]+\/take(\/.*)?$/.test(pathname);
  if (isExamTakePage) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] pb-16 sm:pb-0">
      {/* ── Top nav ──────────────────────────────────────────────────────── */}
      <header className="bg-[var(--color-sidebar-bg)] border-b border-[var(--color-sidebar-hairline)] sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between">
          <BrandLogo size="sm" showText={true} theme="dark" />

          {/* Right: bell + sign out */}
          <div className="flex items-center gap-2">
            {/* Notification bell */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative w-9 h-9 flex items-center justify-center rounded-xl text-[var(--color-sidebar-muted)] hover:text-white transition-colors"
                aria-label="Notifications"
              >
                <PiBell size={17} />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 flex items-center justify-center rounded-full bg-[#FF3B30] text-white text-[9px] font-heading font-700 ring-1 ring-[var(--color-sidebar-bg)]">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  {/* Dropdown */}
                  <div
                    className={cn(
                      "absolute top-full right-0 mt-2 w-80 sm:w-[22rem]",
                      "bg-[var(--color-surface)] border border-[var(--color-hairline)]",
                      "rounded-xl shadow-[var(--shadow-float)] z-50 overflow-hidden animate-slide-up"
                    )}
                  >
                    <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--color-hairline)]">
                      <h4 className="font-heading font-600 text-sm text-[var(--color-ink)]">Notifications</h4>
                      {unreadCount > 0 && (
                        <span className="text-xs text-[var(--color-gold-text)] font-heading font-600">
                          {unreadCount} new
                        </span>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-[var(--color-ink-muted)]">
                          No notifications right now.
                        </div>
                      ) : (
                        notifications.map((n) => {
                          const style = SEVERITY_STYLES[n.severity] ?? SEVERITY_STYLES.info;
                          return (
                            <button
                              key={n.id}
                              onClick={() => {
                                setNotifOpen(false);
                                if (n.link) router.push(n.link);
                              }}
                              className={cn(
                                "w-full text-left px-4 py-3 border-b border-[var(--color-hairline)] last:border-0",
                                "hover:bg-[var(--color-canvas)] transition-colors",
                                n.link ? "cursor-pointer" : "cursor-default",
                                !n.read && "bg-[rgba(182,134,60,0.04)]"
                              )}
                            >
                              <div className="flex items-start gap-2.5">
                                <span
                                  className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                                  style={{ backgroundColor: style.bg, color: style.iconColor }}
                                >
                                  <SeverityIcon severity={n.severity} size={13} />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="font-heading font-600 text-xs text-[var(--color-ink)]">{n.title}</p>
                                  <p className="text-xs text-[var(--color-ink-secondary)] mt-0.5 leading-relaxed line-clamp-2">{n.message}</p>
                                  <p className="text-[10px] text-[var(--color-ink-muted)] mt-1">{timeAgo(n.createdAt)}</p>
                                </div>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                  {/* Outside-click overlay */}
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                </>
              )}
            </div>

            {/* Sign out */}
            <button
              onClick={handleSignOut}
              className="flex items-center gap-1.5 text-xs text-[var(--color-sidebar-muted)] hover:text-white transition-colors font-heading font-600"
              aria-label="Sign out"
            >
              <PiSignOut size={14} aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* ── Student identity bar ─────────────────────────────────────────── */}
      <div className="bg-[var(--color-surface)] border-b border-[var(--color-hairline)]">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-3">
          {/* Avatar */}
          <div className="w-9 h-9 rounded-full bg-[var(--color-info)] flex items-center justify-center font-heading font-700 text-sm text-white flex-shrink-0 overflow-hidden">
            {me?.student?.photoUrl ? (
              <Image
                src={me.student.photoUrl}
                alt={displayName}
                width={36}
                height={36}
                className="w-full h-full object-cover"
                unoptimized={me.student.photoUrl.startsWith("http")}
              />
            ) : (
              <span aria-hidden="true">{initials}</span>
            )}
          </div>

          {/* Name + admission info */}
          <div className="min-w-0">
            <p className="font-heading font-600 text-sm text-[var(--color-ink)]">{displayName}</p>
            <p className="font-mono text-[10px] text-[var(--color-ink-muted)] truncate">
              {displaySub || (loading ? "Loading..." : "—")}
            </p>
          </div>

          {/* Stats */}
          <div className="ml-auto flex items-center gap-2 sm:gap-3 flex-shrink-0">
            <div className="text-right">
              <p className="text-[9px] sm:text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)]">
                Att.
              </p>
              <p
                className="font-mono text-sm font-500"
                style={{ color: attendancePct >= 75 ? "var(--color-success)" : "var(--color-danger)" }}
                aria-label={`Attendance ${attendancePct}%`}
              >
                {me ? `${attendancePct}%` : "—"}
              </p>
            </div>
            <div className="w-px h-8 bg-[var(--color-hairline)]" aria-hidden="true" />
            <div className="text-right">
              <p className="text-[9px] sm:text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)]">
                Score
              </p>
              <p
                className="font-mono text-sm font-500 text-[var(--color-ink)]"
                aria-label={me?.lastResult ? `Last score ${me.lastResult.marksObtained} out of ${me.lastResult.totalMarks}` : "No score yet"}
              >
                {me?.lastResult
                  ? `${me.lastResult.marksObtained}/${me.lastResult.totalMarks}`
                  : "—"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Desktop tab nav (hidden on mobile) ──────────────────────────── */}
      <div
        className="hidden sm:block bg-[var(--color-surface)] border-b border-[var(--color-hairline)] sticky top-14 z-20"
        role="navigation"
        aria-label="Portal sections"
      >
        <div className="max-w-4xl mx-auto px-4">
          <div className="flex items-center gap-0 overflow-x-auto scrollbar-none">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-1.5 px-4 py-3 text-xs font-heading font-600 whitespace-nowrap border-b-2 transition-all duration-150",
                    isActive
                      ? "border-[var(--color-gold)] text-[var(--color-gold-text)]"
                      : "border-transparent text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]"
                  )}
                >
                  <span aria-hidden="true">{item.icon}</span>
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Page content ─────────────────────────────────────────────────── */}
      <main className="max-w-4xl mx-auto px-4 py-4 sm:py-6 animate-slide-up">
        {children}
      </main>

      {/* ── Mobile bottom tab bar ────────────────────────────────────────── */}
      <nav
        className="sm:hidden fixed bottom-0 left-0 right-0 z-30 bg-[var(--color-surface)] border-t border-[var(--color-hairline)]"
        aria-label="Portal navigation"
      >
        <div className="flex items-stretch">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 transition-all duration-150",
                  isActive
                    ? "text-[var(--color-gold-text)]"
                    : "text-[var(--color-ink-muted)]"
                )}
              >
                <span
                  className={cn(
                    "flex items-center justify-center w-6 h-6 rounded-full transition-all",
                    isActive && "bg-[var(--color-gold-light)]"
                  )}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                <span className="text-[9px] font-heading font-600 leading-none truncate max-w-[48px] text-center">
                  {item.label === "Announcements" ? "Alerts" : item.label === "Materials" ? "Study" : item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
