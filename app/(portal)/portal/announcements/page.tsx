"use client";
import React from "react";

export default function PortalAnnouncementsPage() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-heading font-700 text-[22px] text-[var(--color-ink)]">Announcements</h2>
        <p className="text-sm text-[var(--color-ink-secondary)] mt-1">Alerts and messages from your institute</p>
      </div>
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-12 text-center">
        <p className="text-sm text-[var(--color-ink-muted)]">No announcements yet.</p>
        <p className="text-xs text-[var(--color-ink-muted)] mt-1">Your institute will publish announcements here. Check back soon.</p>
      </div>
    </div>
  );
}
