"use client";
import React, { useState, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";
import {
  PiPlus, PiMegaphone, PiPushPin, PiTrash, PiWarning,
  PiClock, PiMegaphoneSimple, PiStar, PiCalendarBlank,
} from "react-icons/pi";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plans";
import { PlanLockCard } from "@/components/billing/PlanLockCard";

interface Announcement {
  id: string;
  title: string;
  content: string;
  priority: string;
  target: string;
  isPinned: boolean;
  expiresAt: string | null;
  createdBy: { id: string; name: string } | null;
  createdAt: string;
}

const PRIORITY_CONFIG: Record<string, { label: string; variant: string; icon: React.ReactNode }> = {
  urgent: { label: "Urgent", variant: "danger", icon: <PiWarning size={14} /> },
  high: { label: "High", variant: "gold", icon: <PiStar size={14} /> },
  medium: { label: "Medium", variant: "info", icon: <PiMegaphoneSimple size={14} /> },
  low: { label: "Low", variant: "neutral", icon: <PiClock size={14} /> },
};

const TARGET_LABELS: Record<string, string> = {
  all: "Everyone",
  students: "All Students",
  staff: "All Staff",
  specific_batch: "Specific Batch",
  specific_student: "Specific Student",
};

export default function AnnouncementsPage() {
  const { user, hydrated } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    title: "",
    content: "",
    priority: "medium",
    target: "all",
    isPinned: false,
  });
  const [submitting, setSubmitting] = useState(false);

  const fetchAnnouncements = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/announcements");
      const data = await res.json();
      if (data.success) {
        const list = Array.isArray(data.data)
          ? data.data
          : Array.isArray(data.data?.data)
          ? data.data.data
          : [];
        setAnnouncements(list);
      }
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnnouncements();
  }, [fetchAnnouncements]);

  async function handleCreate() {
    if (!form.title || !form.content) return;
    try {
      setSubmitting(true);
      const res = await fetch("/api/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.success) {
        setShowForm(false);
        setForm({ title: "", content: "", priority: "medium", target: "all", isPinned: false });
        fetchAnnouncements();
      }
    } catch {
      // silently fail
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this announcement?")) return;
    try {
      const res = await fetch(`/api/announcements/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) fetchAnnouncements();
    } catch {
      // silently fail
    }
  }

  async function handlePin(id: string, isPinned: boolean) {
    try {
      const res = await fetch(`/api/announcements/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned: !isPinned }),
      });
      const data = await res.json();
      if (data.success) fetchAnnouncements();
    } catch {
      // silently fail
    }
  }

  const list = Array.isArray(announcements) ? announcements : [];

  if (
    hydrated &&
    !hasPlanFeature(
      user?.subscriptionPlan,
      user?.subscriptionStatus,
      user?.subscriptionExpiresAt,
      "announcements"
    )
  ) {
    return (
      <PlanLockCard
        title="Announcements is a Paid Feature"
        description="Broadcast important coaching notices and pinned updates to students & staff starting from the Starter plan (₹50/month)."
        requiredPlanLabel="Starter Plan (₹50/mo) & Above"
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-heading font-700 text-[var(--color-ink)]">Announcements</h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-0.5">
            Broadcast important updates to students and staff
          </p>
        </div>
        <Button onClick={() => setShowForm(true)} icon={<PiPlus size={16} />}>
          New Announcement
        </Button>
      </div>

      {/* Announcements List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-lg bg-[var(--color-surface)] animate-pulse" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Card padding="lg" className="text-center">
          <PiMegaphone size={32} className="mx-auto text-[var(--color-ink-muted)] mb-2" />
          <p className="text-sm font-heading font-600 text-[var(--color-ink)]">No announcements yet</p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1">Create your first announcement to get started.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {list.map((ann) => {
            const priorityConfig = PRIORITY_CONFIG[ann.priority] || PRIORITY_CONFIG.medium;
            const createdDate = new Date(ann.createdAt);
            const dateLabel = createdDate.toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            });
            const timeLabel = createdDate.toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            });

            return (
              <Card
                key={ann.id}
                padding="md"
                className={cn(
                  "border transition-colors",
                  ann.isPinned && "border-[rgba(182,134,60,0.3)] bg-[rgba(182,134,60,0.02)]"
                )}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                    style={{
                      backgroundColor: `color-mix(in srgb, var(--color-${priorityConfig.variant === "danger" ? "danger" : priorityConfig.variant === "gold" ? "gold" : priorityConfig.variant === "info" ? "info" : "ink-muted"}) 12%, transparent)`,
                    }}
                  >
                    {priorityConfig.icon}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-heading font-700 text-sm text-[var(--color-ink)]">{ann.title}</h3>
                      <Badge variant={priorityConfig.variant as any}>{priorityConfig.label}</Badge>
                      {ann.isPinned && (
                        <Badge variant="gold">
                          <PiPushPin size={10} className="mr-1" /> Pinned
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-[var(--color-ink-secondary)] mt-1.5 leading-relaxed whitespace-pre-wrap">
                      {ann.content}
                    </p>
                    <div className="flex items-center gap-4 mt-2.5 text-[11px] text-[var(--color-ink-muted)]">
                      <span className="flex items-center gap-1">
                        <PiCalendarBlank size={12} /> {dateLabel} at {timeLabel}
                      </span>
                      <span>Target: {TARGET_LABELS[ann.target] || ann.target}</span>
                      {ann.createdBy && <span>By {ann.createdBy.name}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      onClick={() => handlePin(ann.id, ann.isPinned)}
                      className={cn(
                        "w-7 h-7 flex items-center justify-center rounded transition-colors",
                        ann.isPinned
                          ? "text-[var(--color-gold-text)] bg-[rgba(182,134,60,0.1)]"
                          : "text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)]"
                      )}
                      title={ann.isPinned ? "Unpin" : "Pin"}
                    >
                      <PiPushPin size={14} />
                    </button>
                    <button
                      onClick={() => handleDelete(ann.id)}
                      className="w-7 h-7 flex items-center justify-center rounded text-[var(--color-danger)] hover:bg-[rgba(179,67,45,0.08)] transition-colors"
                      title="Delete"
                    >
                      <PiTrash size={14} />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/25 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <div className="relative backdrop-blur-2xl saturate-[180%] bg-white/92 rounded-[22px] shadow-[var(--shadow-modal)] border border-black/[0.08] w-full max-w-lg p-6 space-y-4 animate-slide-up">
            <h3 className="font-heading font-700 text-lg text-[var(--color-ink)]">New Announcement</h3>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-heading font-600 text-[var(--color-ink)] mb-1">Title *</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Holiday Notice"
                  className="w-full h-9 px-3 rounded-[var(--radius-sm)] bg-[var(--color-surface)] border border-[var(--color-hairline)] text-sm font-body"
                />
              </div>

              <div>
                <label className="block text-xs font-heading font-600 text-[var(--color-ink)] mb-1">Content *</label>
                <textarea
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  placeholder="Write your announcement here..."
                  rows={5}
                  className="w-full px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--color-surface)] border border-[var(--color-hairline)] text-sm font-body resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-heading font-600 text-[var(--color-ink)] mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full h-9 px-3 rounded-[var(--radius-sm)] bg-[var(--color-surface)] border border-[var(--color-hairline)] text-sm font-body"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-heading font-600 text-[var(--color-ink)] mb-1">Target</label>
                  <select
                    value={form.target}
                    onChange={(e) => setForm({ ...form, target: e.target.value })}
                    className="w-full h-9 px-3 rounded-[var(--radius-sm)] bg-[var(--color-surface)] border border-[var(--color-hairline)] text-sm font-body"
                  >
                    <option value="all">Everyone</option>
                    <option value="students">All Students</option>
                    <option value="staff">All Staff</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isPinned}
                  onChange={(e) => setForm({ ...form, isPinned: e.target.checked })}
                  className="w-4 h-4 rounded border-[var(--color-hairline)] text-[var(--color-primary)] focus:ring-[var(--color-primary)]"
                />
                <span className="text-xs font-heading font-600 text-[var(--color-ink)]">Pin this announcement</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button onClick={handleCreate} loading={submitting} disabled={!form.title || !form.content}>
                Publish
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
