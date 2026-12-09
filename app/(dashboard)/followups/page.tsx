"use client";
import React, { useState, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";
import {
  PiPlus, PiMagnifyingGlass, PiClockCountdown, PiPhone,
  PiWhatsappLogo, PiEnvelopeSimple, PiNotepad, PiCalendar,
  PiCheckCircle, PiXCircle, PiArrowRight, PiTrash, PiFunnel,
  PiCalendarCheck, PiWarning,
} from "react-icons/pi";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

interface FollowUp {
  id: string;
  leadId: string | null;
  studentId: string | null;
  type: string;
  subject: string;
  description: string | null;
  scheduledAt: string;
  completedAt: string | null;
  status: string;
  outcome: string | null;
  assignedTo: { id: string; name: string } | null;
  createdBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

const TYPE_CONFIG: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  call: { label: "Call", icon: <PiPhone size={14} />, color: "text-[var(--color-info)]" },
  whatsapp: { label: "WhatsApp", icon: <PiWhatsappLogo size={14} />, color: "text-[var(--color-success)]" },
  email: { label: "Email", icon: <PiEnvelopeSimple size={14} />, color: "text-[var(--color-primary)]" },
  visit: { label: "Visit", icon: <PiCalendar size={14} />, color: "text-[var(--color-gold-text)]" },
  meeting: { label: "Meeting", icon: <PiCalendarCheck size={14} />, color: "text-[var(--color-accent)]" },
  note: { label: "Note", icon: <PiNotepad size={14} />, color: "text-[var(--color-ink-muted)]" },
};

const STATUS_CONFIG: Record<string, { label: string; variant: string }> = {
  pending: { label: "Pending", variant: "gold" },
  completed: { label: "Completed", variant: "success" },
  cancelled: { label: "Cancelled", variant: "neutral" },
};

const TABS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "overdue", label: "Overdue" },
  { key: "completed", label: "Completed" },
];

export default function FollowUpsPage() {
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("all");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    type: "call",
    subject: "",
    description: "",
    scheduledAt: "",
    leadId: "",
    studentId: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [overdueCount, setOverdueCount] = useState(0);

  const fetchOverdueCount = useCallback(async () => {
    try {
      const countRes = await fetch("/api/followups?overdue=true&limit=1");
      const countData = await countRes.json();
      setOverdueCount(countData.data?.pagination?.total ?? 0);
    } catch {
      // silently fail
    }
  }, []);

  const fetchFollowUps = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (activeTab === "pending") params.set("status", "pending");
      if (activeTab === "completed") params.set("status", "completed");
      if (activeTab === "overdue") params.set("overdue", "true");

      const res = await fetch(`/api/followups?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        const list = Array.isArray(data.data)
          ? data.data
          : Array.isArray(data.data?.data)
          ? data.data.data
          : [];
        setFollowUps(list);
      }
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, [activeTab, search]);

  useEffect(() => {
    fetchFollowUps();
    fetchOverdueCount();
  }, [fetchFollowUps, fetchOverdueCount]);

  async function handleCreate() {
    if (!form.subject || !form.scheduledAt) return;
    try {
      setSubmitting(true);
      setCreateError(null);
      const res = await fetch("/api/followups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: form.type,
          subject: form.subject,
          description: form.description || undefined,
          scheduledAt: new Date(form.scheduledAt).toISOString(),
          leadId: form.leadId || undefined,
          studentId: form.studentId || undefined,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setCreateError(data.error?.message || "Failed to create follow-up. Please try again.");
        return;
      }
      setShowForm(false);
      setCreateError(null);
      setForm({ type: "call", subject: "", description: "", scheduledAt: "", leadId: "", studentId: "" });
      fetchFollowUps();
      fetchOverdueCount();
    } catch {
      setCreateError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(id: string, status: string, outcome?: string) {
    try {
      const res = await fetch(`/api/followups/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, outcome }),
      });
      const data = await res.json();
      if (data.success) { fetchFollowUps(); fetchOverdueCount(); }
    } catch {
      // silently fail
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this follow-up?")) return;
    try {
      const res = await fetch(`/api/followups/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) { fetchFollowUps(); fetchOverdueCount(); }
    } catch {
      // silently fail
    }
  }

  const list = Array.isArray(followUps) ? followUps : [];
  const now = new Date();
  const filteredFollowUps = list.filter((f) => {
    if (activeTab === "overdue") {
      // Server already returned only overdue items; just apply search if present
      if (search) {
        const q = search.toLowerCase();
        return f.subject.toLowerCase().includes(q) || (f.description || "").toLowerCase().includes(q);
      }
      return true;
    }
    if (search) {
      const q = search.toLowerCase();
      return f.subject.toLowerCase().includes(q) || (f.description || "").toLowerCase().includes(q);
    }
    return true;
  });

  const pendingCount = list.filter((f) => f.status === "pending").length;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-heading font-700 tracking-[-0.025em] text-[var(--color-ink)]">
            Follow-ups
          </h1>
          <p className="text-[13.5px] text-[var(--color-ink-muted)] mt-0.5">
            Track and manage all your follow-up activities
          </p>
        </div>
        <Button onClick={() => setShowForm(true)} icon={<PiPlus size={16} />}>
          New Follow-up
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
        <Card padding="sm" className="flex items-center gap-3.5 hover:-translate-y-0.5">
          <div className="w-10 h-10 rounded-[12px] bg-[#FF9500]/12 flex items-center justify-center text-[#FF9500] flex-shrink-0">
            <PiClockCountdown size={20} />
          </div>
          <div>
            <p className="text-xl font-heading font-700 text-[var(--color-ink)] tabular-nums leading-tight">{pendingCount}</p>
            <p className="text-[11.5px] text-[var(--color-ink-muted)] font-heading font-500">Pending</p>
          </div>
        </Card>
        <Card padding="sm" className="flex items-center gap-3.5 hover:-translate-y-0.5">
          <div className="w-10 h-10 rounded-[12px] bg-[#FF3B30]/12 flex items-center justify-center text-[#FF3B30] flex-shrink-0">
            <PiWarning size={20} />
          </div>
          <div>
            <p className="text-xl font-heading font-700 text-[var(--color-ink)] tabular-nums leading-tight">{overdueCount}</p>
            <p className="text-[11.5px] text-[var(--color-ink-muted)] font-heading font-500">Overdue</p>
          </div>
        </Card>
        <Card padding="sm" className="flex items-center gap-3.5 hover:-translate-y-0.5">
          <div className="w-10 h-10 rounded-[12px] bg-[#34C759]/12 flex items-center justify-center text-[#34C759] flex-shrink-0">
            <PiCheckCircle size={20} />
          </div>
          <div>
            <p className="text-xl font-heading font-700 text-[var(--color-ink)] tabular-nums leading-tight">
              {list.filter((f) => f.status === "completed").length}
            </p>
            <p className="text-[11.5px] text-[var(--color-ink-muted)] font-heading font-500">Completed</p>
          </div>
        </Card>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="apple-segmented">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "apple-segmented-item cursor-pointer",
                activeTab === tab.key && "apple-segmented-item-active"
              )}
            >
              {tab.label}
              {tab.key === "overdue" && overdueCount > 0 && (
                <span className="ml-1.5 text-[10px] bg-[#FF3B30] text-white px-1.5 py-0.5 rounded-full font-600">
                  {overdueCount}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="relative flex-1 max-w-xs">
          <PiMagnifyingGlass size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)] pointer-events-none" />
          <input
            type="text"
            placeholder="Search follow-ups..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-9.5 !pl-9.5 pr-3 rounded-[11px] bg-white/85 backdrop-blur-sm border border-black/[0.06] text-[13px] font-body text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:outline-none focus:bg-white focus:border-[#007AFF] focus:ring-4 focus:ring-[#007AFF]/12 transition-all"
          />
        </div>
      </div>

      {/* Follow-up List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-[18px] bg-white/70 animate-pulse" />
          ))}
        </div>
      ) : filteredFollowUps.length === 0 ? (
        <Card padding="lg" className="text-center py-12">
          <div className="w-14 h-14 rounded-[16px] bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center mx-auto mb-3.5">
            <PiClockCountdown size={28} />
          </div>
          <p className="text-[15px] font-heading font-600 text-[var(--color-ink)]">No follow-ups found</p>
          <p className="text-[13px] text-[var(--color-ink-muted)] mt-1 max-w-xs mx-auto">
            {activeTab === "all" ? "Create your first follow-up to stay on top of student & lead calls." : "No follow-ups match this filter."}
          </p>
        </Card>
      ) : (
        <div className="space-y-2">
          {filteredFollowUps.map((fu) => {
            const typeConfig = TYPE_CONFIG[fu.type] || TYPE_CONFIG.note;
            const isOverdue = fu.status === "pending" && new Date(fu.scheduledAt) < now;
            const scheduledDate = new Date(fu.scheduledAt);
            const isToday = scheduledDate.toDateString() === now.toDateString();
            const isTomorrow = scheduledDate.toDateString() === new Date(now.getTime() + 86400000).toDateString();

            let dateLabel = scheduledDate.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
            if (isToday) dateLabel = "Today";
            if (isTomorrow) dateLabel = "Tomorrow";
            const timeLabel = scheduledDate.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

            return (
              <div
                key={fu.id}
                className={cn(
                  "flex items-center gap-3 p-3 rounded-[var(--radius-sm)] border transition-colors",
                  isOverdue
                    ? "bg-[rgba(179,67,45,0.03)] border-[rgba(179,67,45,0.15)]"
                    : "bg-[var(--color-canvas)] border-[var(--color-hairline)] hover:border-[var(--color-hairline-strong)]"
                )}
              >
                <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0", typeConfig.color)}
                  style={{ backgroundColor: "currentColor", color: "white" }}>
                  <span className="[&_svg]:text-white">{typeConfig.icon}</span>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-heading font-600 text-sm text-[var(--color-ink)] truncate">{fu.subject}</p>
                    <Badge variant={STATUS_CONFIG[fu.status]?.variant as any || "neutral"}>
                      {STATUS_CONFIG[fu.status]?.label || fu.status}
                    </Badge>
                    {isOverdue && (
                      <Badge variant="danger">Overdue</Badge>
                    )}
                  </div>
                  {fu.description && (
                    <p className="text-xs text-[var(--color-ink-secondary)] mt-0.5 truncate">{fu.description}</p>
                  )}
                  <div className="flex items-center gap-3 mt-1 text-[11px] text-[var(--color-ink-muted)]">
                    <span className="flex items-center gap-1">
                      {typeConfig.icon} {typeConfig.label}
                    </span>
                    <span>{dateLabel} at {timeLabel}</span>
                    {fu.assignedTo && <span>→ {fu.assignedTo.name}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  {fu.status === "pending" && (
                    <>
                      <button
                        onClick={() => handleStatusChange(fu.id, "completed", "Completed successfully")}
                        className="w-7 h-7 flex items-center justify-center rounded text-[var(--color-success)] hover:bg-[rgba(34,153,84,0.1)] transition-colors"
                        title="Mark Complete"
                      >
                        <PiCheckCircle size={15} />
                      </button>
                      <button
                        onClick={() => handleStatusChange(fu.id, "cancelled")}
                        className="w-7 h-7 flex items-center justify-center rounded text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)] transition-colors"
                        title="Cancel"
                      >
                        <PiXCircle size={15} />
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => handleDelete(fu.id)}
                    className="w-7 h-7 flex items-center justify-center rounded text-[var(--color-danger)] hover:bg-[rgba(179,67,45,0.08)] transition-colors"
                    title="Delete"
                  >
                    <PiTrash size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/30" onClick={() => { setShowForm(false); setCreateError(null); }} />
          <div className="relative bg-[var(--color-canvas)] rounded-[var(--radius-md)] shadow-modal border border-[var(--color-hairline)] w-full max-w-md p-6 space-y-4">
            <h3 className="font-heading font-700 text-lg text-[var(--color-ink)]">New Follow-up</h3>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-heading font-600 text-[var(--color-ink)] mb-1">Type</label>
                <select
                  value={form.type}
                  onChange={(e) => { setForm({ ...form, type: e.target.value }); setCreateError(null); }}
                  className="w-full h-9 px-3 rounded-[var(--radius-sm)] bg-[var(--color-surface)] border border-[var(--color-hairline)] text-sm font-body"
                >
                  <option value="call">Call</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                  <option value="visit">Visit</option>
                  <option value="meeting">Meeting</option>
                  <option value="note">Note</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-heading font-600 text-[var(--color-ink)] mb-1">Subject *</label>
                <input
                  type="text"
                  value={form.subject}
                  onChange={(e) => { setForm({ ...form, subject: e.target.value }); setCreateError(null); }}
                  placeholder="e.g. Follow up on fee payment"
                  className="w-full h-9 px-3 rounded-[var(--radius-sm)] bg-[var(--color-surface)] border border-[var(--color-hairline)] text-sm font-body"
                />
              </div>

              <div>
                <label className="block text-xs font-heading font-600 text-[var(--color-ink)] mb-1">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => { setForm({ ...form, description: e.target.value }); setCreateError(null); }}
                  placeholder="Optional notes..."
                  rows={3}
                  className="w-full px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--color-surface)] border border-[var(--color-hairline)] text-sm font-body resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-heading font-600 text-[var(--color-ink)] mb-1">Scheduled At *</label>
                <input
                  type="datetime-local"
                  value={form.scheduledAt}
                  onChange={(e) => { setForm({ ...form, scheduledAt: e.target.value }); setCreateError(null); }}
                  className="w-full h-9 px-3 rounded-[var(--radius-sm)] bg-[var(--color-surface)] border border-[var(--color-hairline)] text-sm font-body"
                />
              </div>
            </div>

            {createError && (
              <p className="text-xs text-[var(--color-danger)] bg-[rgba(179,67,45,0.08)] p-2 rounded">{createError}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => { setShowForm(false); setCreateError(null); }}>Cancel</Button>
              <Button onClick={handleCreate} loading={submitting} disabled={!form.subject || !form.scheduledAt}>
                Create Follow-up
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
