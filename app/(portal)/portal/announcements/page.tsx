"use client";
import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface PublicAnnouncement {
  id: string;
  title: string;
  content: string;
  priority: string;
  target: string;
  targetBatchId: string | null;
  targetStudentIds: string[];
  targetUserIds: string[];
  isPinned: boolean;
  expiresAt: string | null;
  createdBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

const PRIORITY_BADGE: Record<string, { label: string; className: string }> = {
  low:    { label: "Low",    className: "bg-[var(--color-canvas)] text-[var(--color-ink-muted)] border border-[var(--color-hairline)]" },
  medium: { label: "Medium", className: "bg-[rgba(0,122,255,0.10)] text-[var(--color-info,#007AFF)]" },
  high:   { label: "High",   className: "bg-[rgba(255,159,10,0.12)] text-[#D97706]" },
  urgent: { label: "Urgent", className: "bg-[rgba(255,59,48,0.10)] text-[var(--color-danger,#FF3B30)]" },
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function SkeletonCard() {
  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 animate-pulse">
      <div className="h-4 w-2/3 bg-[var(--color-canvas)] rounded mb-3" />
      <div className="h-3 w-full bg-[var(--color-canvas)] rounded mb-2" />
      <div className="h-3 w-4/5 bg-[var(--color-canvas)] rounded" />
    </div>
  );
}

export default function PortalAnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<PublicAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/portal/announcements", { credentials: "include" });
        const json = await res.json();
        if (json.success && json.data) {
          setAnnouncements(json.data.announcements ?? []);
        } else {
          setError(json.error?.message ?? "Failed to load announcements.");
        }
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Failed to load announcements.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-heading font-700 text-[22px] text-[var(--color-ink)]">Announcements</h2>
        <p className="text-sm text-[var(--color-ink-secondary)] mt-1">Alerts and messages from your institute</p>
      </div>

      {loading ? (
        <div className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : error ? (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-12 text-center">
          <p className="text-sm text-[var(--color-danger)]">{error}</p>
        </div>
      ) : announcements.length === 0 ? (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-12 text-center">
          <p className="text-sm text-[var(--color-ink-muted)]">No announcements yet.</p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1">Your institute will publish announcements here. Check back soon.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {announcements.map((ann) => {
            const priority = PRIORITY_BADGE[ann.priority] ?? PRIORITY_BADGE.medium;
            return (
              <div
                key={ann.id}
                className={cn(
                  "bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4",
                  ann.isPinned && "border-[var(--color-gold)] border-l-4"
                )}
              >
                {/* Header row */}
                <div className="flex items-start gap-2 flex-wrap mb-2">
                  <h3 className="font-heading font-700 text-sm text-[var(--color-ink)] flex-1 min-w-0">
                    {ann.title}
                  </h3>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {ann.isPinned && (
                      <span className="text-[10px] font-heading font-600 px-2 py-0.5 rounded-full bg-[var(--color-gold-light)] text-[var(--color-gold-text)]">
                        📌 Pinned
                      </span>
                    )}
                    <span className={cn("text-[10px] font-heading font-600 px-2 py-0.5 rounded-full", priority.className)}>
                      {priority.label}
                    </span>
                  </div>
                </div>

                {/* Content */}
                <p className="text-sm text-[var(--color-ink-secondary)] leading-relaxed whitespace-pre-line">
                  {ann.content}
                </p>

                {/* Footer */}
                <p className="text-[11px] text-[var(--color-ink-muted)] mt-3">
                  {formatDate(ann.createdAt)}
                  {ann.createdBy?.name ? ` · ${ann.createdBy.name}` : ""}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
