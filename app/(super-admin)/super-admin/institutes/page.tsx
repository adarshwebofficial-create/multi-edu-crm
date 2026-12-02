"use client";
import React, { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  PiMagnifyingGlass,
  PiSpinner,
  PiCheckCircle,
  PiWarningCircle,
  PiBuildings,
  PiPhone,
  PiEnvelope,
  PiArrowSquareOut,
} from "react-icons/pi";
import { cn } from "@/lib/utils";

export default function SuperAdminInstitutesPage() {
  const [institutes, setInstitutes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchInstitutes = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: "1", limit: "100" });
      if (search) params.set("search", search);
      if (statusFilter !== "all") params.set("status", statusFilter);

      const res = await fetch(`/api/super-admin/institutes?${params}`, { credentials: "include" });
      const json = await res.json();
      if (res.ok && json.success) {
        setInstitutes(json.data?.data || []);
      }
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(fetchInstitutes, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [fetchInstitutes, search]);

  async function toggleStatus(id: string, currentStatus: string) {
    const newStatus = currentStatus === "active" ? "suspended" : "active";
    const confirmText =
      newStatus === "suspended"
        ? "Are you sure you want to suspend this coaching institute? Its users will not be able to log in."
        : "Are you sure you want to activate this coaching institute?";

    if (!window.confirm(confirmText)) return;

    setUpdatingId(id);
    try {
      const res = await fetch(`/api/super-admin/institutes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: newStatus }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        fetchInstitutes();
      } else {
        alert(json.error?.message || "Failed to update status.");
      }
    } catch {
      alert("Network error updating status.");
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="font-heading font-700 text-2xl sm:text-3xl text-[var(--color-ink)]">
          Coaching Institutes Directory
        </h1>
        <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
          Manage all coaching institutes, owners, and active/suspended platform access
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="w-full sm:w-80">
          <Input
            placeholder="Search institute name, slug, email, phone…"
            icon={<PiMagnifyingGlass size={16} />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          {["all", "active", "suspended"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs font-heading font-600 transition-colors uppercase tracking-wider",
                statusFilter === st
                  ? "bg-[#0F172A] text-white"
                  : "bg-[var(--color-surface)] border border-[var(--color-hairline)] text-[var(--color-ink-secondary)] hover:bg-[var(--color-canvas)]"
              )}
            >
              {st}
            </button>
          ))}
        </div>

        <span className="sm:ml-auto text-xs font-mono text-[var(--color-ink-muted)]">
          {institutes.length} Institutes listed
        </span>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <PiSpinner size={28} className="animate-spin text-[var(--color-primary)]" />
        </div>
      ) : institutes.length === 0 ? (
        <div className="text-center py-20 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)]">
          <PiBuildings size={32} className="mx-auto text-[var(--color-ink-muted)] mb-3" />
          <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No institutes found</p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">Try searching with a different term.</p>
        </div>
      ) : (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-hairline)] text-xs text-[var(--color-ink-muted)] font-heading uppercase bg-[var(--color-canvas)]">
                  <th className="py-3 px-4">Institute</th>
                  <th className="py-3 px-4">Owner Info</th>
                  <th className="py-3 px-4">Enrolled Students</th>
                  <th className="py-3 px-4">Batches</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Registered Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-hairline)]">
                {institutes.map((inst) => (
                  <tr key={inst.id} className="hover:bg-[var(--color-canvas)]">
                    <td className="py-3 px-4">
                      <p className="font-heading font-600 text-[var(--color-ink)]">{inst.name}</p>
                      <p className="font-mono text-xs text-[var(--color-ink-muted)]">slug: {inst.slug}</p>
                      {inst.address && <p className="text-[11px] text-[var(--color-ink-muted)]">{inst.address}</p>}
                    </td>
                    <td className="py-3 px-4">
                      {inst.owner ? (
                        <div>
                          <p className="font-medium text-xs text-[var(--color-ink)]">{inst.owner.name}</p>
                          <p className="font-mono text-xs text-[var(--color-ink-muted)]">{inst.owner.email}</p>
                          {inst.owner.phone && (
                            <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">{inst.owner.phone}</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--color-ink-muted)]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-[var(--color-ink)]">
                      {inst.studentCount}
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--color-ink)]">
                      {inst.batchCount}
                    </td>
                    <td className="py-3 px-4">
                      <span className={cn("badge text-xs", inst.status === "active" ? "badge-success" : "badge-danger")}>
                        {inst.status === "active" ? "Active ✓" : "Suspended"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-[var(--color-ink-muted)]">
                      {new Date(inst.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        variant={inst.status === "active" ? "danger" : "primary"}
                        size="sm"
                        disabled={updatingId === inst.id}
                        onClick={() => toggleStatus(inst.id, inst.status)}
                        icon={updatingId === inst.id ? <PiSpinner size={13} className="animate-spin" /> : undefined}
                      >
                        {inst.status === "active" ? "Suspend" : "Activate"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
