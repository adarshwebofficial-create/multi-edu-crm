"use client";
import React, { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { useApi } from "@/hooks/use-api";
import { TableSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  PiMagnifyingGlass, PiSpinner, PiWarning, PiCheckCircle,
  PiUserCirclePlus, PiKey, PiXCircle, PiArrowLeft, PiUsers,
  PiShield, PiBuildings,
} from "react-icons/pi";

interface SuperUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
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

export default function SuperAdminUsersPage() {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const params = new URLSearchParams({ page: String(page), limit: "20" });
  if (search) params.set("search", search);
  if (roleFilter) params.set("role", roleFilter);
  if (statusFilter) params.set("status", statusFilter);

  const { data, isLoading, mutate } = useApi(`/api/super-admin/users?${params}`);

  const users: SuperUser[] = data?.data?.data || [];
  const pagination = data?.data?.pagination;

  const handleAction = useCallback(async (userId: string, action: string, userName: string) => {
    if (action === "delete" && !confirm(`Permanently delete user "${userName}"?`)) return;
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

  const roles = ["institute_owner", "admin", "counselor", "teacher", "accountant", "student", "parent"];

  return (
    <div className="space-y-6">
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
                  <tr key={user.id} className="hover:bg-[var(--color-canvas)]">
                    <td className="p-4">
                      <p className="font-heading font-600 text-[var(--color-ink)]">{user.name}</p>
                      <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">{user.email}</p>
                      {user.phone && <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">{user.phone}</p>}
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
                        {user.status === "active" ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleAction(user.id, "suspend", user.name)}
                            disabled={actionLoading === user.id}
                            className="text-[var(--color-danger)] hover:bg-[rgba(179,67,45,0.08)]"
                          >
                            <PiXCircle size={14} />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleAction(user.id, "activate", user.name)}
                            disabled={actionLoading === user.id}
                            className="text-[var(--color-success)] hover:bg-[rgba(34,153,84,0.08)]"
                          >
                            <PiCheckCircle size={14} />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleAction(user.id, "force-reset-password", user.name)}
                          disabled={actionLoading === user.id}
                          className="text-[var(--color-gold-text)] hover:bg-[rgba(182,134,60,0.08)]"
                          title="Force password reset"
                        >
                          <PiKey size={14} />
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
                    onClick={() => { /* update page */ }}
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
