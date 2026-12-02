"use client";
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { useApi } from "@/hooks/use-api";
import { TableSkeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { PiMagnifyingGlass, PiArrowLeft, PiClock, PiShield } from "react-icons/pi";

const MODULE_LABELS: Record<string, string> = {
  lead: "Leads", student: "Students", batch: "Batches", fee: "Fees",
  attendance: "Attendance", exam: "Exams", material: "Materials",
  faculty: "Faculty", followup: "Follow-ups", announcement: "Announcements",
  institute: "Institute", auth: "Auth", system: "System",
};

const ACTION_COLORS: Record<string, string> = {
  create: "badge-success", update: "badge-info", delete: "badge-danger",
  bulk_action: "badge-gold", status_change: "badge-neutral",
};

export default function SuperAdminAuditPage() {
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ page: String(page), limit: "50" });
  if (search) params.set("search", search);
  if (moduleFilter) params.set("module", moduleFilter);
  if (actionFilter) params.set("action", actionFilter);

  const { data, isLoading } = useApi(`/api/super-admin/audit?${params}`);

  const logs = data?.data?.data || [];
  const pagination = data?.data?.pagination;
  const filters = data?.data?.filters;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading font-700 text-2xl text-[var(--color-ink)]">Audit Logs</h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-1">Cross-institute activity trail</p>
        </div>
        <Button variant="secondary" size="sm" icon={<PiArrowLeft size={14} />} onClick={() => window.history.back()}>
          Back
        </Button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <PiMagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)]" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search description, entity, user..." className="w-full h-10 pl-9 pr-4 text-sm bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg focus:outline-none focus:border-[var(--color-primary)]" />
        </div>
        <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="h-10 px-3 text-sm bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg focus:outline-none">
          <option value="">All Modules</option>
          {filters?.modules?.map((m: string) => (
            <option key={m} value={m}>{MODULE_LABELS[m] || m}</option>
          ))}
        </select>
        <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="h-10 px-3 text-sm bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-lg focus:outline-none">
          <option value="">All Actions</option>
          {filters?.actions?.map((a: string) => (
            <option key={a} value={a}>{a.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <TableSkeleton rows={10} cols={5} />
      ) : logs.length === 0 ? (
        <div className="text-center py-12 text-[var(--color-ink-muted)]">
          <PiShield size={40} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">No audit logs found.</p>
        </div>
      ) : (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-hairline)] text-xs text-[var(--color-ink-muted)] font-heading uppercase">
                  <th className="p-4">Time</th>
                  <th className="p-4">User</th>
                  <th className="p-4">Action</th>
                  <th className="p-4">Module</th>
                  <th className="p-4">Description</th>
                  <th className="p-4">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-hairline)]">
                {logs.map((log: any) => (
                  <tr key={log.id} className="hover:bg-[var(--color-canvas)]">
                    <td className="p-4 text-xs text-[var(--color-ink-muted)] whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <PiClock size={12} />
                        {new Date(log.createdAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </div>
                    </td>
                    <td className="p-4">
                      <p className="text-xs font-heading font-600">{log.userName}</p>
                      <p className="text-[10px] text-[var(--color-ink-muted)]">{log.userRole}</p>
                    </td>
                    <td className="p-4">
                      <span className={cn("badge text-[10px]", ACTION_COLORS[log.action] || "badge-neutral")}>
                        {log.action.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="p-4 text-xs text-[var(--color-ink-secondary)]">{MODULE_LABELS[log.module] || log.module}</td>
                    <td className="p-4 text-xs text-[var(--color-ink-secondary)] max-w-[300px] truncate">{log.description}</td>
                    <td className="p-4 text-[10px] font-mono text-[var(--color-ink-muted)]">{log.ipAddress || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between p-4 border-t border-[var(--color-hairline)]">
              <p className="text-xs text-[var(--color-ink-muted)]">Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)</p>
              <div className="flex gap-1">
                {Array.from({ length: Math.min(pagination.totalPages, 5) }, (_, i) => i + 1).map((p) => (
                  <button key={p} onClick={() => setPage(p)} className={cn("w-8 h-8 rounded text-xs font-heading", p === pagination.page ? "bg-[var(--color-primary)] text-white" : "hover:bg-[var(--color-canvas)]")}>{p}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
