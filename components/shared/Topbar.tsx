"use client";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  PiMagnifyingGlass, PiBell, PiCaretDown,
  PiBuildings, PiCheck, PiSignOut, PiList,
  PiInfo, PiWarning, PiXCircle, PiCheckCircle,
} from "react-icons/pi";
import { branches } from "@/lib/data/mock";
import { useAuth } from "@/lib/auth";
import { timeAgo, SEVERITY_STYLES } from "@/lib/notification-ui";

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

interface TopbarProps {
  sidebarCollapsed: boolean;
  onCommandPalette?: () => void;
  onMobileMenuToggle?: () => void;
}

function SeverityIcon({ severity, size = 14 }: { severity: string; size?: number }) {
  switch (severity) {
    case "success": return <PiCheckCircle size={size} />;
    case "warning": return <PiWarning size={size} />;
    case "error":
    case "danger":  return <PiXCircle size={size} />;
    default:        return <PiInfo size={size} />;
  }
}

export function Topbar({ sidebarCollapsed, onCommandPalette, onMobileMenuToggle }: TopbarProps) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [selectedBranch, setSelectedBranch] = useState(branches[0]);
  const [branchOpen, setBranchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifState, setNotifState] = useState<NotifState>({ notifications: [], unreadCount: 0 });
  const [notifLoading, setNotifLoading] = useState(false);
  const [markedRead, setMarkedRead] = useState(false);
  const markTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchNotifications = useCallback(async () => {
    try {
      setNotifLoading(true);
      const res = await fetch("/api/notifications");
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
    } finally {
      setNotifLoading(false);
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
        // Optimistically clear unread
        setNotifState((prev) => ({
          ...prev,
          unreadCount: 0,
          notifications: prev.notifications.map((n) => ({ ...n, read: true, readAt: new Date().toISOString() })),
        }));
        setMarkedRead(true);
        try {
          await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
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

  function handleLogout() {
    logout();
    router.push("/login");
  }

  function handleNotifClick(link?: string | null) {
    setNotifOpen(false);
    if (link) router.push(link);
  }

  const { notifications, unreadCount } = notifState;

  return (
    <header
      className={cn(
        "fixed top-0 right-0 z-30 flex items-center justify-between",
        "h-[var(--topbar-height)] px-3 sm:px-5 gap-2 sm:gap-4",
        "backdrop-blur-2xl saturate-[180%] bg-white/72 border-b border-black/[0.06]",
        "transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]",
        "left-0 md:left-[248px]",
        sidebarCollapsed && "md:left-[68px]"
      )}
    >
      {/* Mobile hamburger */}
      <button
        onClick={onMobileMenuToggle}
        className="md:hidden flex items-center justify-center w-9 h-9 rounded-xl text-[var(--color-ink-secondary)] hover:bg-black/[0.05] active:scale-95 transition-all flex-shrink-0"
        aria-label="Open menu"
      >
        <PiList size={20} />
      </button>

      {/* Spotlight Search trigger */}
      <button
        onClick={onCommandPalette}
        className={cn(
          "flex items-center gap-2.5 h-9 px-3.5 rounded-xl",
          "bg-black/[0.04] hover:bg-black/[0.065] border border-black/[0.04]",
          "shadow-[inset_0_1px_1px_rgba(0,0,0,0.03)]",
          "text-[var(--color-ink-muted)] text-[13px] font-body",
          "transition-all duration-150 active:scale-[0.99] cursor-pointer",
          "flex-1 max-w-[380px] min-w-0"
        )}
      >
        <PiMagnifyingGlass size={15} className="flex-shrink-0 text-[var(--color-ink-muted)]" />
        <span className="flex-1 text-left text-[13px] text-[var(--color-ink-muted)] truncate hidden sm:block">
          Search students, leads, batches…
        </span>
        <kbd className="ml-auto font-mono text-[10.5px] font-500 px-1.5 py-0.5 rounded-md bg-white/85 border border-black/[0.08] text-[var(--color-ink-secondary)] shadow-2xs hidden sm:block">
          ⌘K
        </kbd>
      </button>

      {/* Right actions */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
        {/* Branch / Institute Campus Badge */}
        <div className="relative hidden sm:block">
          <div
            className={cn(
              "flex items-center gap-2 h-9 px-3 rounded-xl",
              "bg-white/85 border border-black/[0.06]",
              "font-heading font-600 text-xs text-[var(--color-ink)]",
              "shadow-[0_1px_2px_rgba(0,0,0,0.03)] select-none"
            )}
          >
            {user?.instituteLogo ? (
              <img
                src={user.instituteLogo}
                alt={user.instituteName || "Institute Logo"}
                className="w-5 h-5 rounded-md object-contain flex-shrink-0 border border-black/[0.06]"
              />
            ) : (
              <span className="w-5 h-5 rounded-md bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center flex-shrink-0">
                <PiBuildings size={13} />
              </span>
            )}
            <span className="max-w-[140px] truncate">{user?.instituteName || "Main Campus"}</span>
            {(() => {
              let planLabel = "Trial";
              let bgClass = "bg-amber-100";
              let textClass = "text-amber-700";
              const plan = user?.subscriptionPlan;
              const status = user?.subscriptionStatus;
              if (status === "trial" || !plan || plan === "free_trial") {
                planLabel = "Trial"; bgClass = "bg-amber-100"; textClass = "text-amber-700";
              } else if (plan === "starter") {
                planLabel = "Starter"; bgClass = "bg-blue-100"; textClass = "text-blue-700";
              } else if (plan === "growth") {
                planLabel = "Growth"; bgClass = "bg-emerald-100"; textClass = "text-emerald-700";
              } else if (plan === "enterprise") {
                planLabel = "Pro"; bgClass = "bg-purple-100"; textClass = "text-purple-700";
              }
              return (
                <span className={`text-[9.5px] font-mono font-600 uppercase px-1.5 py-0.5 rounded-md ${bgClass} ${textClass}`}>
                  {planLabel}
                </span>
              );
            })()}
          </div>
        </div>

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => { setNotifOpen(!notifOpen); setBranchOpen(false); setUserMenuOpen(false); }}
            className={cn(
              "relative w-9 h-9 flex items-center justify-center rounded-xl",
              "bg-white/70 hover:bg-white border border-black/[0.06]",
              "shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-150 active:scale-95 cursor-pointer",
              "text-[var(--color-ink-secondary)]"
            )}
          >
            <PiBell size={17} />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 flex items-center justify-center rounded-full bg-[#FF3B30] text-white text-[9.5px] font-heading font-700 shadow-xs ring-2 ring-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              className={cn(
                "absolute top-full right-0 mt-2 w-80 sm:w-96",
                "backdrop-blur-2xl saturate-[180%] bg-white/92 border border-black/[0.08]",
                "rounded-2xl shadow-[var(--shadow-float)] z-50 overflow-hidden animate-slide-up"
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
              <div className="max-h-80 overflow-y-auto">
                {notifLoading && notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-[var(--color-ink-muted)]">
                    Loading notifications...
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-[var(--color-ink-muted)]">
                    No notifications right now.
                  </div>
                ) : (
                  notifications.map((n) => {
                    const style = SEVERITY_STYLES[n.severity] ?? SEVERITY_STYLES.info;
                    return (
                      <button
                        key={n.id}
                        onClick={() => handleNotifClick(n.link)}
                        className={cn(
                          "w-full text-left px-4 py-3 border-b border-[var(--color-hairline)] last:border-0",
                          "hover:bg-[#F5F5F7] transition-colors",
                          n.link ? "cursor-pointer" : "cursor-default",
                          !n.read && "bg-[rgba(182,134,60,0.03)]"
                        )}
                      >
                        <div className="flex items-start gap-2.5">
                          <span
                            className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                            style={{ backgroundColor: style.bg, color: style.iconColor }}
                          >
                            <SeverityIcon severity={n.severity} size={14} />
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
          )}
        </div>

        {/* User avatar + dropdown */}
        <div className="relative">
          <button
            onClick={() => { setUserMenuOpen(!userMenuOpen); setBranchOpen(false); setNotifOpen(false); }}
            className={cn(
              "flex items-center gap-2.5 h-9 pl-1.5 pr-3 rounded-xl",
              "bg-white/70 hover:bg-white border border-black/[0.06]",
              "shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-150 active:scale-[0.98] cursor-pointer"
            )}
          >
            <div className="w-6.5 h-6.5 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden shadow-[0_1px_4px_rgba(0,122,255,0.35)]">
              {user?.photoUrl ? (
                <img
                  src={user.photoUrl}
                  alt={user.name ?? "User"}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[#0A84FF] to-[#0066D6] text-white font-heading font-700 text-[10px]">
                  {user?.initials ?? "??"}
                </span>
              )}
            </div>
            <div className="text-left hidden sm:block">
              <p className="font-heading font-600 text-xs text-[var(--color-ink)] leading-none">{user?.name ?? "Guest"}</p>
              <p className="text-[10px] text-[var(--color-ink-muted)] mt-0.5 leading-none">{user?.roleLabel ?? "—"}</p>
            </div>
            <PiCaretDown size={12} className="text-[var(--color-ink-muted)] ml-1 hidden sm:block" />
          </button>

          {userMenuOpen && (
            <div className={cn(
              "absolute top-full right-0 mt-1 w-48 py-1",
              "backdrop-blur-md bg-white/95 border border-[var(--color-hairline)]",
              "rounded-[12px] shadow-[var(--shadow-float)] z-50"
            )}>
              <div className="px-3 py-2 border-b border-[var(--color-hairline)]">
                <p className="font-heading font-600 text-xs text-[var(--color-ink)]">{user?.name}</p>
                <p className="font-mono text-[10px] text-[var(--color-ink-muted)] mt-0.5">{user?.email ?? ""}</p>
                <span className="badge badge-gold mt-1">{user?.roleLabel}</span>
              </div>
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-[8px] text-sm text-[var(--color-danger)] hover:bg-[var(--color-danger-light)] transition-colors font-heading font-600"
              >
                <PiSignOut size={14} />
                Log Out
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Click outside overlay */}
      {(branchOpen || notifOpen || userMenuOpen) && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => { setBranchOpen(false); setNotifOpen(false); setUserMenuOpen(false); }}
        />
      )}
    </header>
  );
}
