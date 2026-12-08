"use client";
import React, { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useApi } from "@/hooks/use-api";
import { TableSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  PiMagnifyingGlass, PiWarning, PiCheckCircle,
  PiKey, PiXCircle, PiArrowLeft, PiUsers,
  PiTrash,
} from "react-icons/pi";

interface SuperUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  photoUrl: string | null;
  status: string;
  createdAt: string;
  lastLoginAt: string | null;
  memberships: Array<{
    id: string;
    instituteName: string;
    instituteSlug: string;
    role: string;
    status: string;
  }>;
}

/** Generate initials-based avatar color from name */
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

function UserAvatar({ name, photoUrl }: { name: string; photoUrl?: string | null }) {
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        className="inline-block rounded-full shrink-0 object-cover"
        style={{ width: 32, height: 32 }}
        onError={(e) => {
          // If the Google photo fails to load, swap in the initials avatar
          const target = e.currentTarget;
          const parent = target.parentElement;
          if (!parent) return;
          const bg = getAvatarColor(name);
          const initials = getInitials(name);
          const span = document.createElement("span");
          span.style.cssText = `width:32px;height:32px;background:${bg};display:inline-flex;align-items:center;justify-content:center;border-radius:9999px;color:white;font-size:11px;font-weight:700;flex-shrink:0`;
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
      className="inline-flex items-center justify-center rounded-full text-white text-[11px] font-heading font-700 shrink-0"
      style={{ width: 32, height: 32, background: bg }}
    >
      {initials}
    </span>
  );
}

/** Delete confirmation modal */
function DeleteModal({
  user,
  onConfirm,
  onCancel,
  loading,
}: {
  user: SuperUser;
  onConfirm: () => void;
  onCancel: () => void;
  loading: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40" onClick={onCancel} />
      {/* Dialog */}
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
          <UserAvatar name={user.name} photoUrl={user.photoUrl} />
          <div>
            <p className="font-heading font-600 text-sm text-[var(--color-ink)]">{user.name}</p>
            <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">{user.email}</p>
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

export default function SuperAdminUsersPage() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SuperUser | null>(null);

  const params = new URLSearchParams({ page: String(page), limit: "20" });
  if (search) params.set("search", search);
  if (roleFilter) params.set("role", roleFilter);
  if (statusFilter) params.set("status", statusFilter);

  const { data, isLoading, mutate } = useApi(`/api/super-admin/users?${params}`);

  const users: SuperUser[] = data?.data?.data || [];
  const pagination = data?.data?.pagination;

  const handleAction = useCallback(async (userId: string, action: string, userName: string) => {
    if (action === "suspend" && !confirm(`Suspend user "${userName}"? They will lose access immediately.`)) return;

    setActionLoading(userId);
    setMessage(null);
    try {
      const res = await fetch(`/api/super-admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setMessage({ type: "success", text: json.message });
        mutate();
      } else {
        setMessage({ type: "error", text: json.error?.message || "Action failed." });
      }
    } catch {
      setMessage({ type: "error", text: "Network error." });
    } finally {
      setActionLoading(null);
    }
  }, [mutate]);

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setActionLoading(deleteTarget.id);
    setMessage(null);
    try {
      const res = await fetch(`/api/super-admin/users/${deleteTarget.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setMessage({ type: "success", text: json.message });
        setDeleteTarget(null);
        mutate();
      } else {
        setMessage({ type: "error", text: json.error?.message || "Delete failed." });
        setDeleteTarget(null);
      }
    } catch {
      setMessage({ type: "error", text: "Network error." });
      setDeleteTarget(null);
    } finally {
      setActionLoading(null);
    }
  }, [deleteTarget, mutate]);

  const roles = ["institute_owner", "admin", "counselor", "teacher", "accountant", "student", "parent"];

  return (
    <div className="space-y-6">
      {/* Delete confirmation modal */}
      {deleteTarget && (
        <DeleteModal
          user={deleteTarget}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
          loading={actionLoading === deleteTarget.id}
        />
      )}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading font-700 text-2xl text-[var(--color-ink)]">User Management</h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-1">Manage all users across the platform</p>
        </div>
        <Button variant="secondary" size="sm" icon={<PiArrowLeft size={14} />} onClick={() => window.history.back()}>
          Back
        </Button>
      </div>

      {message && (
        <div className={cn(
          "px-4 py-3 rounded-lg text-sm flex items-center gap-2",
          message.type === "success" ? "bg-[rgba(34,153,84,0.08)] text-[var(--color-success)]" : "bg-[rgba(179,67,45,0.08)] text-[var(--color-danger)]"
        )}>
          {message.type === "success" ? <PiCheckCircle size={16} /> : <PiWarning size={16} />}
          {message.text}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <PiMagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, phone..."
            className="w-full h-10 pl-9 pr-4 text-sm bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg focus:outline-none focus:border-[var(--color-primary)]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 px-3 text-sm bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg focus:outline-none"
        >
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-10 px-3 text-sm bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg focus:outline-none"
        >
          <option value="">All Roles</option>
          {roles.map((r) => (
            <option key={r} value={r}>{r.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <TableSkeleton rows={8} cols={5} />
      ) : users.length === 0 ? (
        <div className="text-center py-12 text-[var(--color-ink-muted)]">
          <PiUsers size={40} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">No users found.</p>
        </div>
      ) : (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-hairline)] text-xs text-[var(--color-ink-muted)] font-heading uppercase">
                  <th className="p-4">User</th>
                  <th className="p-4">Role(s)</th>
                  <th className="p-4">Institute</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Last Login</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-hairline)]">
                {users.map((user) => (
                  <tr
                    key={user.id}
                    className="cursor-pointer hover:bg-[var(--color-canvas)]"
                    onClick={() => router.push(`/super-admin/users/${user.id}`)}
                  >
                    <td className="p-4">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar name={user.name} photoUrl={user.photoUrl} />
                        <div>
                          <p className="font-heading font-600 text-[var(--color-ink)]">{user.name}</p>
                          <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">{user.email}</p>
                          {user.phone && <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">{user.phone}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                      {user.memberships.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {user.memberships.map((m) => (
                            <span key={m.id} className={cn("badge text-[10px]", m.status === "active" ? "badge-success" : "badge-danger")}>
                              {m.role.replace(/_/g, " ")}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--color-ink-muted)]">No membership</span>
                      )}
                    </td>
                    <td className="p-4">
                      {user.memberships.length > 0 ? (
                        <div className="space-y-0.5">
                          {user.memberships.map((m) => (
                            <p key={m.id} className="text-xs text-[var(--color-ink-secondary)]">{m.instituteName}</p>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--color-ink-muted)]">—</span>
                      )}
                    </td>
                    <td className="p-4">
                      <span className={cn("badge text-xs", user.status === "active" ? "badge-success" : "badge-danger")}>
                        {user.status}
                      </span>
                    </td>
                    <td className="p-4 text-xs text-[var(--color-ink-muted)]">
                      {user.lastLoginAt
                        ? new Date(user.lastLoginAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
                        : "Never"}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center justify-end gap-1">
                        {/* Suspend / Activate */}
                        {user.status === "active" ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAction(user.id, "suspend", user.name);
                            }}
                            disabled={actionLoading === user.id}
                            className="text-[var(--color-danger)] hover:bg-[rgba(179,67,45,0.08)]"
                            title="Suspend user"
                          >
                            <PiXCircle size={14} />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAction(user.id, "activate", user.name);
                            }}
                            disabled={actionLoading === user.id}
                            className="text-[var(--color-success)] hover:bg-[rgba(34,153,84,0.08)]"
                            title="Activate user"
                          >
                            <PiCheckCircle size={14} />
                          </Button>
                        )}
                        {/* Force password reset */}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAction(user.id, "force-reset-password", user.name);
                          }}
                          disabled={actionLoading === user.id}
                          className="text-[var(--color-gold-text)] hover:bg-[rgba(182,134,60,0.08)]"
                          title="Force password reset"
                        >
                          <PiKey size={14} />
                        </Button>
                        {/* Delete permanently */}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(user);
                          }}
                          disabled={actionLoading === user.id}
                          className="text-[var(--color-danger)] hover:bg-[rgba(179,67,45,0.08)] opacity-70 hover:opacity-100"
                          title="Delete permanently"
                        >
                          <PiTrash size={14} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between p-4 border-t border-[var(--color-hairline)]">
              <p className="text-xs text-[var(--color-ink-muted)]">
                Showing {((pagination.page - 1) * pagination.limit) + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
              </p>
              <div className="flex gap-1">
                {Array.from({ length: Math.min(pagination.totalPages, 5) }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    className={cn(
                      "w-8 h-8 rounded text-xs font-heading",
                      p === pagination.page ? "bg-[var(--color-primary)] text-white" : "hover:bg-[var(--color-canvas)]"
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
