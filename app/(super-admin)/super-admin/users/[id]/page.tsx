"use client";
import React, { useState, useCallback, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { TableSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  PiArrowLeft, PiWarning, PiCheckCircle, PiKey, PiXCircle,
  PiTrash, PiUsers, PiStudent, PiCreditCard, PiCalendarCheck,
  PiPhone, PiEnvelope, PiClock, PiBuildings, PiIdentificationCard,
} from "react-icons/pi";

interface RecentPayment {
  id: string;
  planId: string;
  billingCycle: string;
  finalAmount: number;
  utrNumber: string;
  status: string;
  rejectionReason: string | null;
  createdAt: string;
}

interface Membership {
  id: string;
  instituteName: string;
  instituteSlug: string;
  role: string;
  status: string;
  joinedAt: string;
  institute: {
    subscriptionPlan: string | null;
    subscriptionStatus: string | null;
    subscriptionExpiresAt: string | null;
    subscriptionBillingCycle: string | null;
  } | null;
  studentCount?: number;
  recentPayments?: RecentPayment[];
  studentProfile?: {
    admissionNumber: string;
    status: string;
    batchId: string | null;
    firstName: string;
    lastName: string;
    guardianName: string | null;
    guardianPhone: string | null;
    admissionDate: string | null;
  } | null;
}

interface UserDetail {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    photoUrl: string | null;
    status: string;
    designation: string | null;
    qualification: string | null;
    experience: string | null;
    createdAt: string;
    lastLoginAt: string | null;
  };
  memberships: Membership[];
}

const PLAN_LABELS: Record<string, string> = {
  free_trial: "Free Trial",
  starter: "Starter",
  growth: "Growth",
  enterprise: "Pro Enterprise",
};

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Generate initials-based avatar color from name (same helper as list page) */
function getAvatarColor(name: string): string {
  const colors = [
    "#4F46E5", "#0891B2", "#059669", "#D97706",
    "#DC2626", "#7C3AED", "#DB2777", "#EA580C",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function UserAvatar({ name, photoUrl, size = 32 }: { name: string; photoUrl?: string | null; size?: number }) {
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        className="inline-block rounded-full shrink-0 object-cover"
        style={{ width: size, height: size }}
        onError={(e) => {
          const target = e.currentTarget;
          const parent = target.parentElement;
          if (!parent) return;
          const bg = getAvatarColor(name);
          const initials = getInitials(name);
          const span = document.createElement("span");
          span.style.cssText = `width:${size}px;height:${size}px;background:${bg};display:inline-flex;align-items:center;justify-content:center;border-radius:9999px;color:white;font-size:${Math.round(size * 0.34)}px;font-weight:700;flex-shrink:0`;
          span.textContent = initials;
          parent.replaceChild(span, target);
        }}
      />
    );
  }
  const bg = getAvatarColor(name);
  const initials = getInitials(name);
  return (
    <span
      className="inline-flex items-center justify-center rounded-full text-white font-heading font-700 shrink-0"
      style={{ width: size, height: size, background: bg, fontSize: Math.round(size * 0.34) }}
    >
      {initials}
    </span>
  );
}

/** Delete confirmation modal (same pattern as list page) */
function DeleteModal({
  name,
  email,
  photoUrl,
  onConfirm,
  onCancel,
  loading,
}: {
  name: string;
  email: string;
  photoUrl: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  loading: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onCancel} />
      <div className="relative z-10 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] shadow-xl w-full max-w-md mx-4 p-6 space-y-4">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center w-10 h-10 rounded-full bg-[rgba(179,67,45,0.1)]">
            <PiTrash size={20} className="text-[var(--color-danger)]" />
          </span>
          <div>
            <h2 className="font-heading font-700 text-base text-[var(--color-ink)]">Delete User Permanently</h2>
            <p className="text-xs text-[var(--color-ink-muted)]">This action cannot be undone.</p>
          </div>
        </div>

        <div className="bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-lg p-3 flex items-center gap-3">
          <UserAvatar name={name} photoUrl={photoUrl} />
          <div>
            <p className="font-heading font-600 text-sm text-[var(--color-ink)]">{name}</p>
            <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">{email}</p>
          </div>
        </div>

        <p className="text-sm text-[var(--color-ink-secondary)]">
          Deleting this user will permanently remove their account and all associated memberships from the database. This cannot be recovered.
        </p>

        <div className="flex gap-2 justify-end pt-1">
          <Button variant="secondary" size="sm" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onConfirm}
            disabled={loading}
            className="bg-[rgba(179,67,45,0.08)] text-[var(--color-danger)] hover:bg-[rgba(179,67,45,0.16)] border border-[rgba(179,67,45,0.2)]"
          >
            {loading ? "Deleting…" : "Delete Permanently"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function DetailRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="text-[var(--color-ink-muted)] shrink-0">{icon}</span>
      <span className="text-xs text-[var(--color-ink-muted)] min-w-[110px]">{label}</span>
      <span className="text-sm text-[var(--color-ink)] font-500">{value}</span>
    </div>
  );
}

function SubscriptionCard({ institute }: { institute: NonNullable<Membership["institute"]> }) {
  const expiresAt = institute.subscriptionExpiresAt ? new Date(institute.subscriptionExpiresAt) : null;
  const now = new Date();
  const sevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const expiringSoon = expiresAt !== null && expiresAt <= sevenDays;

  return (
    <div
      className={cn(
        "border rounded-[var(--radius-md)] p-4 space-y-3",
        expiringSoon
          ? "border-[rgba(179,67,45,0.35)] bg-[rgba(179,67,45,0.04)]"
          : "border-[var(--color-hairline)] bg-[var(--color-canvas)]"
      )}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <PiCreditCard size={16} className="text-[var(--color-ink-muted)]" />
          <h4 className="font-heading font-600 text-sm text-[var(--color-ink)]">Subscription</h4>
        </div>
        <span
          className={cn(
            "badge text-xs",
            institute.subscriptionStatus === "active"
              ? "badge-success"
              : institute.subscriptionStatus === "trial"
                ? "badge-warning"
                : "badge-danger"
          )}
        >
          {institute.subscriptionStatus ?? "none"}
        </span>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        <div>
          <p className="text-[11px] uppercase text-[var(--color-ink-muted)] font-heading">Plan</p>
          <p className="text-sm font-600 text-[var(--color-ink)]">
            {PLAN_LABELS[institute.subscriptionPlan ?? ""] ?? institute.subscriptionPlan ?? "—"}
          </p>
        </div>
        <div>
          <p className="text-[11px] uppercase text-[var(--color-ink-muted)] font-heading">Billing</p>
          <p className="text-sm font-600 text-[var(--color-ink)] capitalize">{institute.subscriptionBillingCycle ?? "—"}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase text-[var(--color-ink-muted)] font-heading">Expires</p>
          <p
            className={cn(
              "text-sm font-600",
              expiringSoon ? "text-[var(--color-danger)]" : "text-[var(--color-ink)]"
            )}
          >
            {formatDate(institute.subscriptionExpiresAt)}
            {expiresAt && expiresAt < now ? " (expired)" : ""}
          </p>
        </div>
      </div>
      {expiringSoon && (
        <p className="text-xs text-[var(--color-danger)] flex items-center gap-1.5">
          <PiWarning size={13} />
          {expiresAt && expiresAt < now
            ? "This subscription has expired."
            : "This subscription expires within 7 days."}
        </p>
      )}
    </div>
  );
}

export default function SuperAdminUserDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const res = await fetch(`/api/super-admin/users/${params.id}`, { credentials: "include" });
      const json = await res.json();
      if (res.ok && json.success) {
        setDetail({ user: json.data.user, memberships: json.data.memberships });
      } else {
        setNotFound(true);
      }
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    if (params.id) load();
  }, [params.id, load]);

  const handleAction = useCallback(
    async (action: string) => {
      if (!detail) return;
      const { id, name } = detail.user;
      if (action === "suspend" && !confirm(`Suspend user "${name}"? They will lose access immediately.`)) return;

      setActionLoading(true);
      setMessage(null);
      try {
        const res = await fetch(`/api/super-admin/users/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ action }),
        });
        const json = await res.json();
        if (res.ok && json.success) {
          setMessage({ type: "success", text: json.message });
          load();
        } else {
          setMessage({ type: "error", text: json.error?.message || "Action failed." });
        }
      } catch {
        setMessage({ type: "error", text: "Network error." });
      } finally {
        setActionLoading(false);
      }
    },
    [detail, load]
  );

  const handleDelete = useCallback(async () => {
    if (!detail) return;
    setActionLoading(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/super-admin/users/${detail.user.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        router.push("/super-admin/users");
        return;
      }
      setMessage({ type: "error", text: json.error?.message || "Delete failed." });
      setShowDelete(false);
    } catch {
      setMessage({ type: "error", text: "Network error." });
      setShowDelete(false);
    } finally {
      setActionLoading(false);
    }
  }, [detail, router]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Button variant="secondary" size="sm" icon={<PiArrowLeft size={14} />} onClick={() => router.push("/super-admin/users")}>
          All Users
        </Button>
        <TableSkeleton rows={6} cols={3} />
      </div>
    );
  }

  if (notFound || !detail) {
    return (
      <div className="space-y-6">
        <Button variant="secondary" size="sm" icon={<PiArrowLeft size={14} />} onClick={() => router.push("/super-admin/users")}>
          All Users
        </Button>
        <div className="text-center py-12 text-[var(--color-ink-muted)]">
          <PiUsers size={40} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">User not found.</p>
        </div>
      </div>
    );
  }

  const { user } = detail;
  const ownerMemberships = detail.memberships.filter((m) => m.role === "institute_owner");
  const studentMemberships = detail.memberships.filter((m) => m.role === "student");

  return (
    <div className="space-y-6">
      {showDelete && (
        <DeleteModal
          name={user.name}
          email={user.email}
          photoUrl={user.photoUrl}
          onConfirm={handleDelete}
          onCancel={() => setShowDelete(false)}
          loading={actionLoading}
        />
      )}

      <Button variant="secondary" size="sm" icon={<PiArrowLeft size={14} />} onClick={() => router.push("/super-admin/users")}>
        All Users
      </Button>

      {message && (
        <div className={cn(
          "px-4 py-3 rounded-lg text-sm flex items-center gap-2",
          message.type === "success" ? "bg-[rgba(34,153,84,0.08)] text-[var(--color-success)]" : "bg-[rgba(179,67,45,0.08)] text-[var(--color-danger)]"
        )}>
          {message.type === "success" ? <PiCheckCircle size={16} /> : <PiWarning size={16} />}
          {message.text}
        </div>
      )}

      {/* Profile header */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <UserAvatar name={user.name} photoUrl={user.photoUrl} size={64} />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading font-700 text-xl text-[var(--color-ink)]">{user.name}</h1>
              <span className={cn("badge text-xs", user.status === "active" ? "badge-success" : "badge-danger")}>
                {user.status}
              </span>
            </div>
            <div className="mt-2 grid sm:grid-cols-2 gap-2">
              <DetailRow icon={<PiEnvelope size={14} />} label="Email" value={<span className="font-mono text-xs">{user.email}</span>} />
              <DetailRow icon={<PiPhone size={14} />} label="Phone" value={user.phone ?? "—"} />
              <DetailRow icon={<PiClock size={14} />} label="Last Login" value={formatDateTime(user.lastLoginAt)} />
              <DetailRow icon={<PiCalendarCheck size={14} />} label="Member Since" value={formatDate(user.createdAt)} />
              {user.designation && <DetailRow icon={<PiIdentificationCard size={14} />} label="Designation" value={user.designation} />}
              {user.qualification && <DetailRow icon={<PiIdentificationCard size={14} />} label="Qualification" value={user.qualification} />}
              {user.experience && <DetailRow icon={<PiIdentificationCard size={14} />} label="Experience" value={user.experience} />}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2 pt-4 mt-4 border-t border-[var(--color-hairline)]">
          {user.status === "active" ? (
            <Button
              variant="ghost" size="sm"
              onClick={() => handleAction("suspend")}
              disabled={actionLoading}
              className="text-[var(--color-danger)] hover:bg-[rgba(179,67,45,0.08)] border border-[rgba(179,67,45,0.2)]"
              icon={<PiXCircle size={14} />}
            >
              Suspend
            </Button>
          ) : (
            <Button
              variant="ghost" size="sm"
              onClick={() => handleAction("activate")}
              disabled={actionLoading}
              className="text-[var(--color-success)] hover:bg-[rgba(34,153,84,0.08)] border border-[rgba(34,153,84,0.2)]"
              icon={<PiCheckCircle size={14} />}
            >
              Activate
            </Button>
          )}
          <Button
            variant="ghost" size="sm"
            onClick={() => handleAction("force-reset-password")}
            disabled={actionLoading}
            className="text-[var(--color-gold-text)] hover:bg-[rgba(182,134,60,0.08)] border border-[rgba(182,134,60,0.2)]"
            icon={<PiKey size={14} />}
          >
            Force Reset Password
          </Button>
          <Button
            variant="ghost" size="sm"
            onClick={() => setShowDelete(true)}
            disabled={actionLoading}
            className="text-[var(--color-danger)] hover:bg-[rgba(179,67,45,0.08)] border border-[rgba(179,67,45,0.2)]"
            icon={<PiTrash size={14} />}
          >
            Delete Permanently
          </Button>
        </div>
      </div>

      {/* Memberships */}
      <section className="space-y-3">
        <h2 className="font-heading font-700 text-lg text-[var(--color-ink)] flex items-center gap-2">
          <PiBuildings size={18} className="text-[var(--color-ink-muted)]" />
          Memberships ({detail.memberships.length})
        </h2>
        {detail.memberships.length === 0 ? (
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-6 text-center text-sm text-[var(--color-ink-muted)]">
            No memberships found for this user.
          </div>
        ) : (
          <div className="space-y-4">
            {detail.memberships.map((m) => (
              <div key={m.id} className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-heading font-600 text-sm text-[var(--color-ink)]">{m.instituteName}</p>
                    <p className="text-xs text-[var(--color-ink-muted)] font-mono">{m.instituteSlug || "—"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="badge text-[10px]">{m.role.replace(/_/g, " ")}</span>
                    <span className={cn("badge text-[10px]", m.status === "active" ? "badge-success" : "badge-danger")}>
                      {m.status}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[var(--color-ink-muted)]">Joined {formatDate(m.joinedAt)}</p>

                {/* Owner: Institute details */}
                {m.role === "institute_owner" && m.institute && (
                  <div className="space-y-3 pt-3 border-t border-[var(--color-hairline)]">
                    <h3 className="font-heading font-600 text-sm text-[var(--color-ink)]">Institute Details</h3>
                    <SubscriptionCard institute={m.institute} />
                    <div className="flex items-center gap-2 text-sm text-[var(--color-ink-secondary)]">
                      <PiStudent size={16} />
                      <span>
                        <strong className="font-600 text-[var(--color-ink)]">{m.studentCount ?? 0}</strong> students enrolled
                      </span>
                    </div>
                    {m.recentPayments && m.recentPayments.length > 0 && (
                      <div>
                        <h4 className="font-heading font-600 text-sm text-[var(--color-ink)] mb-2">Recent Payments</h4>
                        <div className="overflow-x-auto border border-[var(--color-hairline)] rounded-lg">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-[var(--color-hairline)] text-[10px] uppercase font-heading text-[var(--color-ink-muted)]">
                                <th className="p-2.5">Plan</th>
                                <th className="p-2.5">Amount</th>
                                <th className="p-2.5">UTR</th>
                                <th className="p-2.5">Status</th>
                                <th className="p-2.5">Date</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--color-hairline)]">
                              {m.recentPayments.map((p) => (
                                <tr key={p.id} className="hover:bg-[var(--color-canvas)]">
                                  <td className="p-2.5 font-600 text-[var(--color-ink)]">
                                    {PLAN_LABELS[p.planId] ?? p.planId} ({p.billingCycle})
                                  </td>
                                  <td className="p-2.5">₹{p.finalAmount.toLocaleString("en-IN")}</td>
                                  <td className="p-2.5 font-mono">{p.utrNumber}</td>
                                  <td className="p-2.5">
                                    <span className={cn(
                                      "badge text-[10px]",
                                      p.status === "approved" ? "badge-success" : p.status === "pending" ? "badge-warning" : "badge-danger"
                                    )}>
                                      {p.status}
                                    </span>
                                  </td>
                                  <td className="p-2.5 text-[var(--color-ink-muted)]">{formatDate(p.createdAt)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Student: student card */}
                {m.role === "student" && (
                  <div className="pt-3 border-t border-[var(--color-hairline)]">
                    <h3 className="font-heading font-600 text-sm text-[var(--color-ink)] mb-2">Student Details</h3>
                    {m.studentProfile ? (
                      <div className="grid sm:grid-cols-2 gap-2 bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-lg p-3">
                        <DetailRow icon={<PiIdentificationCard size={14} />} label="Admission No" value={m.studentProfile.admissionNumber} />
                        <DetailRow
                          icon={<PiCheckCircle size={14} />}
                          label="Status"
                          value={<span className={cn("badge text-[10px]", m.studentProfile.status === "active" || m.studentProfile.status === "enrolled" ? "badge-success" : "badge-warning")}>{m.studentProfile.status}</span>}
                        />
                        <DetailRow icon={<PiUsers size={14} />} label="Guardian" value={m.studentProfile.guardianName ?? "—"} />
                        <DetailRow icon={<PiPhone size={14} />} label="Guardian Phone" value={m.studentProfile.guardianPhone ?? "—"} />
                        <DetailRow icon={<PiCalendarCheck size={14} />} label="Admission Date" value={formatDate(m.studentProfile.admissionDate)} />
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--color-ink-muted)]">No student profile found for this institute.</p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {ownerMemberships.length === 0 && studentMemberships.length === 0 && detail.memberships.length > 0 && (
        <p className="text-xs text-[var(--color-ink-muted)]">
          This user holds staff/other memberships — details shown above.
        </p>
      )}
    </div>
  );
}
