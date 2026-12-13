"use client";
import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import type { MembershipRole } from "@/lib/server/roles";

// ── Public types ──────────────────────────────────────────────────────────────
// UserRole is aligned with the canonical MembershipRole from lib/server/roles.ts.
// "owner" and "branch_admin" are NOT valid roles in this system.
// DO NOT add "owner" or "branch_admin" — they are legacy demo artifacts.
export type UserRole = MembershipRole;

export interface AuthUser {
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  initials: string;
  photoUrl?: string;
  instituteName?: string;
  instituteSlug?: string;
  instituteLogo?: string;
  onboardingCompleted?: boolean;
  subscriptionPlan?: "free_trial" | "starter" | "growth" | "enterprise";
  subscriptionStatus?: "trial" | "active" | "expired" | "grace_period";
  subscriptionExpiresAt?: string | Date;
  subscriptionSelectedAt?: string | Date;
}

export interface SessionPayload {
  user: {
    id: string;
    name: string;
    email: string;
    status: string;
    avatarInitials?: string;
    photoUrl?: string;
  };
  institute?: {
    id: string;
    name: string;
    slug: string;
    status: string;
    logoUrl?: string;
    phone?: string;
    supportEmail?: string;
    onboardingCompleted?: boolean;
    subscriptionPlan?: "free_trial" | "starter" | "growth" | "enterprise";
    subscriptionStatus?: "trial" | "active" | "expired" | "grace_period";
    subscriptionExpiresAt?: string | Date;
    subscriptionSelectedAt?: string | Date;
  } | null;
  role: string;
  roleLabel: string;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  hydrated: boolean;
  login: (
    email: string,
    password: string,
    otp?: string
  ) => Promise<{
    success: boolean;
    requiresOtp?: boolean;
    cooldownSeconds?: number;
    error?: string;
    role?: string;
    user?: AuthUser;
  }>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  signup: (data: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    instituteName: string;
    otp: string;
  }) => Promise<{ success: boolean; error?: string; user?: AuthUser }>;
  /** Redirects the browser to Google's OAuth consent screen. */
  signInWithGoogle: (mode?: "student" | "owner") => void;
}

// ── Role → allowed routes ─────────────────────────────────────────────────────
// Canonical ROLE_NAV aligned with lib/server/roles.ts MembershipRole values.
// "owner" is NOT a valid role — use "institute_owner" instead.
// "branch_admin" is NOT implemented — see product decision in PHASE-1-CODEBASE-AUDIT.md.
export const ROLE_NAV: Record<UserRole, string[]> = {
  super_admin:     ["/dashboard", "/followups", "/leads", "/students", "/import", "/batches", "/courses", "/fees", "/attendance", "/exams", "/results", "/materials", "/faculty", "/announcements", "/communication", "/reports", "/settings"],
  institute_owner: ["/dashboard", "/followups", "/leads", "/students", "/import", "/batches", "/courses", "/fees", "/attendance", "/exams", "/results", "/materials", "/faculty", "/announcements", "/communication", "/reports", "/settings"],
  admin:           ["/dashboard", "/followups", "/leads", "/students", "/import", "/batches", "/courses", "/fees", "/attendance", "/exams", "/results", "/materials", "/faculty", "/announcements", "/communication", "/reports", "/settings"],
  counselor:       ["/dashboard", "/followups", "/leads", "/students"],
  teacher:         ["/dashboard", "/students", "/batches", "/courses", "/attendance", "/exams", "/results", "/materials"],
  accountant:      ["/dashboard", "/fees", "/reports"],
  student:         ["/portal"],
  parent:          ["/portal"],
};

const AuthContext = createContext<AuthContextType | null>(null);

/** Roles that are responsible for choosing (and paying for) a plan. */
const PLAN_CHOOSING_ROLES: readonly UserRole[] = ["institute_owner", "super_admin"];

/**
 * True when the owner has finished onboarding but has still never committed to
 * a plan. Mirrors `requiresPlanSelection` in lib/server/auth.ts.
 */
export function requiresPlanSelection(user: AuthUser | null): boolean {
  if (!user) return false;
  if (!PLAN_CHOOSING_ROLES.includes(user.role)) return false;
  if (user.onboardingCompleted !== true) return false;
  return !user.subscriptionSelectedAt;
}

/**
 * Single source of truth for "where does this user belong right now".
 *
 * Forced funnel: /login -> /onboarding -> /subscribe -> /dashboard
 * Staff roles skip the funnel because an owner already paid for the institute.
 */
export function landingRouteFor(user: AuthUser | null): string {
  if (!user) return "/login";
  if (user.role === "student" || user.role === "parent") return "/portal";
  if (user.role === "super_admin") return "/super-admin";
  if (user.onboardingCompleted !== true) return "/onboarding";
  if (requiresPlanSelection(user)) return "/subscribe";
  return "/dashboard";
}

function initialsFor(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function mapSessionToAuthUser(session: SessionPayload): AuthUser {
  const role = session.role as UserRole;
  return {
    name: session.user.name,
    email: session.user.email,
    role,
    roleLabel: session.roleLabel,
    initials: session.user.avatarInitials || initialsFor(session.user.name),
    photoUrl: session.user.photoUrl,
    instituteName: session.institute?.name,
    instituteSlug: session.institute?.slug,
    instituteLogo: session.institute?.logoUrl,
    onboardingCompleted: session.institute?.onboardingCompleted,
    subscriptionPlan: session.institute?.subscriptionPlan,
    subscriptionStatus: session.institute?.subscriptionStatus,
    subscriptionExpiresAt: session.institute?.subscriptionExpiresAt,
    subscriptionSelectedAt: session.institute?.subscriptionSelectedAt,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [hydrated, setHydrated] = useState(false);

  // Restore session from server on mount.
  // The server-side session (HttpOnly cookie) is the source of truth.
  // We do NOT persist auth state to localStorage or sessionStorage.
  const fetchSession = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/auth/session", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        setUser(null);
        return;
      }
      const json = await res.json();
      if (json && json.success && json.data) {
        const sess = json.data as SessionPayload;
        setUser(mapSessionToAuthUser(sess));
        return;
      }
      setUser(null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
      setHydrated(true);
    }
  }, []);

  // Initial session hydration on mount.
  useEffect(() => {
    // The effect only *kicks off* the async fetch; all setState calls
    // happen inside the microtask queue after the network response,
    // so this is not synchronous state mutation during render/effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(async (email: string, password: string, otp?: string) => {
    try {
      setLoading(true);
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password, ...(otp ? { otp } : {}) }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        if (json.data.requiresOtp) {
          return {
            success: false,
            requiresOtp: true,
            cooldownSeconds: json.data.cooldownSeconds ?? 60,
          };
        }
        const sess = json.data as SessionPayload;
        const nextUser = mapSessionToAuthUser(sess);
        setUser(nextUser);
        return { success: true, role: sess.role, user: nextUser };
      }
      const message = json?.error?.message ?? "Invalid email or password.";
      return { success: false, error: message };
    } catch (err) {
      return { success: false, error: (err as Error).message || "Login failed." };
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Swallow — cookie will expire on its own
    }
    setUser(null);
    setLoading(false);
    router.push("/login");
    router.refresh();
  }, [router]);

  const signup = useCallback(
    async (data: {
      name: string;
      email: string;
      password: string;
      confirmPassword: string;
      instituteName: string;
      otp: string;
    }) => {
      try {
        setLoading(true);
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(data),
        });
        const json = await res.json();
        if (res.ok && json.success && json.data) {
          const sess = json.data as SessionPayload;
          const nextUser = mapSessionToAuthUser(sess);
          setUser(nextUser);
          return { success: true, user: nextUser };
        }
        const message = json?.error?.message ?? "Could not create account.";
        return { success: false, error: message };
      } catch (err) {
        return { success: false, error: (err as Error).message || "Signup failed." };
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const signInWithGoogle = useCallback((mode?: "student" | "owner") => {
    window.location.href =
      mode === "student" ? "/api/auth/google?mode=student" : "/api/auth/google";
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, hydrated, login, logout, refresh: fetchSession, signup, signInWithGoogle }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
