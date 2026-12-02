"use client";
import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { cn, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TimeRangePicker } from "@/components/ui/time-range-picker";
import { useAuth } from "@/lib/auth";
import { getPlanConfig } from "@/lib/plans";
import { UpgradePlanModal } from "@/components/billing/UpgradePlanModal";
import {
  PiPlus, PiUsers, PiChalkboardTeacher,
  PiArrowRight, PiClock, PiX, PiMagnifyingGlass,
  PiCalendarBlank, PiLockKey,
} from "react-icons/pi";

interface ApiBatch {
  id: string;
  name: string;
  code: string | null;
  course: string;
  stream: string | null;
  subject: string | null;
  timing: string | null;
  daysOfWeek: string[];
  roomNumber: string | null;
  maxCapacity: number;
  startDate: string | null;
  endDate: string | null;
  status: string;
  facultyId: string | null;
  facultyName: string | null;
  studentCount: number;
  createdAt: string;
}

const STREAM_COLORS: Record<string, string> = {
  "JEE Target": "#B3432D",
  "JEE Foundation": "#C9A66B",
  "NEET Target": "#1F6F54",
  "Science": "#4C5C77",
  "Commerce": "#4A7C7C",
  "Arts": "#B6863C",
};

export default function BatchesPage() {
  const [batches, setBatches] = useState<ApiBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { user } = useAuth();
  const planConfig = getPlanConfig(user?.subscriptionPlan);

  const [upgradeModal, setUpgradeModal] = useState<{
    open: boolean;
    title?: string;
    message?: string;
    recommendedPlan?: "growth" | "enterprise";
  }>({ open: false });

  const [formData, setFormData] = useState({
    name: "",
    code: "",
    course: "",
    stream: "",
    subject: "",
    timing: "04:00 PM - 06:30 PM",
    daysOfWeek: ["Mon", "Wed", "Fri"],
    roomNumber: "",
    maxCapacity: 40,
    status: "active",
  });

  const fetchBatches = useCallback(async () => {
    setLoading(true);
    try {
      const q = search ? `?search=${encodeURIComponent(search)}` : "";
      const res = await fetch(`/api/batches${q}`);
      const json = await res.json();
      if (json.success) {
        setBatches(json.data.data || []);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(fetchBatches, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [fetchBatches, search]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const res = await fetch("/api/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFormError(json.error?.message || "Failed to create batch.");
        return;
      }
      setShowModal(false);
      setFormData({
        name: "",
        code: "",
        course: "",
        stream: "",
        subject: "",
        timing: "04:00 PM - 06:30 PM",
        daysOfWeek: ["Mon", "Wed", "Fri"],
        roomNumber: "",
        maxCapacity: 40,
        status: "active",
      });
      fetchBatches();
    } catch {
      setFormError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const activeCount = batches.filter((b) => b.status === "active").length;
  const totalEnrolled = batches.reduce((acc, b) => acc + (b.studentCount || 0), 0);

  function handleCreateBatchClick() {
    const nonArchivedCount = batches.filter((b) => b.status !== "archived").length;
    if (nonArchivedCount >= planConfig.maxBatches) {
      setUpgradeModal({
        open: true,
        title: `Batch Limit Reached (${planConfig.maxBatches})`,
        message: `Aapne apni ${planConfig.name} plan ki ${planConfig.maxBatches} batches ki limit poori kar li hai. Aur batches create karne ke liye Growth ya Pro plan mein upgrade karein.`,
        recommendedPlan: planConfig.id === "starter" ? "growth" : "enterprise",
      });
      return;
    }
    setShowModal(true);
    setFormError(null);
  }

  return (
    <div className="max-w-[1200px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 sm:mb-6">
        <div>
          <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">Batches & Courses</h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
            <span className="font-mono font-600">{activeCount}</span> active batches ·{" "}
            <span className="font-mono font-600">{totalEnrolled}</span> total enrolled
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-48 sm:w-60">
            <Input
              placeholder="Search batches..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              icon={<PiMagnifyingGlass size={15} />}
            />
          </div>
          <Button
            variant="primary"
            size="sm"
            icon={<PiPlus size={14} />}
            onClick={handleCreateBatchClick}
          >
            <span className="hidden sm:inline">Create Batch</span>
            <span className="sm:hidden">New</span>
          </Button>
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-20">
          <div className="w-6 h-6 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
        </div>
      )}

      {!loading && batches.length === 0 && (
        <div className="text-center py-20 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8">
          <PiCalendarBlank size={32} className="mx-auto text-[var(--color-ink-muted)] mb-2" />
          <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No batches found</p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1 mb-4">Create your first batch to start organizing students and classes.</p>
          <Button variant="primary" size="sm" onClick={handleCreateBatchClick} icon={<PiPlus size={14} />}>
            Create Batch
          </Button>
        </div>
      )}

      {/* Batch grid */}
      {!loading && batches.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {batches.map((batch) => {
            const cap = batch.maxCapacity || 40;
            const enrolled = batch.studentCount || 0;
            const fillPct = Math.min(100, Math.round((enrolled / cap) * 100));
            const fillColor = fillPct >= 90 ? "var(--color-danger)" : fillPct >= 75 ? "#FF9500" : "var(--color-success)";
            const streamColor = STREAM_COLORS[batch.stream || ""] ?? "#4C5C77";

            return (
              <div
                key={batch.id}
                className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[16px] p-5 flex flex-col justify-between gap-3 hover:scale-[1.02] transition-all duration-150 hover:shadow-[var(--shadow-float)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className="inline-block w-2 h-2 rounded-full flex-shrink-0"
                          style={{ backgroundColor: streamColor }}
                        />
                        <span className="font-heading font-600 text-[11px] uppercase tracking-wide text-[#86868B]">
                          {batch.course} {batch.code ? `• ${batch.code}` : ""}
                        </span>
                      </div>
                      <h3 className="font-heading font-600 text-sm text-[var(--color-ink)] leading-snug">{batch.name}</h3>
                    </div>
                    <span className={cn(
                      "badge flex-shrink-0 text-[10px]",
                      batch.status === "active" ? "badge-success" : "badge-neutral"
                    )}>
                      {batch.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {batch.subject && <span className="badge badge-info text-[10px]">{batch.subject}</span>}
                    {batch.stream && <span className="badge badge-neutral text-[10px]">{batch.stream}</span>}
                    {batch.roomNumber && <span className="badge badge-neutral text-[10px]">Room: {batch.roomNumber}</span>}
                  </div>

                  <div className="space-y-1.5 text-xs text-[var(--color-ink-secondary)]">
                    {batch.timing && (
                      <div className="flex items-center gap-1.5">
                        <PiClock size={16} className="text-[var(--color-ink-muted)] flex-shrink-0" strokeWidth={2} />
                        <span className="font-mono text-[11px]">{batch.timing}</span>
                        {batch.daysOfWeek?.length > 0 && (
                          <span className="text-[10px] text-[var(--color-ink-muted)]">({batch.daysOfWeek.join(", ")})</span>
                        )}
                      </div>
                    )}
                    {batch.facultyName && (
                      <div className="flex items-center gap-1.5">
                        <PiUsers size={16} className="text-[var(--color-ink-muted)] flex-shrink-0" strokeWidth={2} />
                        <span>{batch.facultyName}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--color-hairline)]">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[var(--color-ink-muted)]">Seat Capacity</span>
                    <span className="font-mono font-600 text-[var(--color-ink)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{enrolled} / {cap} ({fillPct}%)</span>
                  </div>
                  <div className="w-full h-2 bg-[var(--color-canvas)] rounded-full overflow-hidden mb-3">
                    <div 
                      className="h-full rounded-full transition-all" 
                      style={{ 
                        width: `${fillPct}%`, 
                        background: fillPct >= 80 ? 'linear-gradient(90deg, #007AFF 0%, #00C7BE 100%)' : fillColor 
                      }} 
                    />
                  </div>

                  <Link href={`/batches/${batch.id}`} className="block">
                    <Button variant="secondary" size="sm" className="w-full flex items-center justify-center gap-1">
                      Manage Batch <PiArrowRight size={12} />
                    </Button>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Batch Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs">
          <div className="fixed inset-0" onClick={() => setShowModal(false)} />
          <div className="relative z-10 bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] w-full max-w-[520px] shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-hairline)]">
              <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">Create New Batch</h3>
              <button onClick={() => setShowModal(false)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
                <PiX size={18} />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-5 space-y-4">
              {formError && (
                <div className="bg-[rgba(179,67,45,0.08)] border border-[var(--color-danger)] rounded-[var(--radius-sm)] p-2.5 text-xs text-[var(--color-danger)]">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                  Batch Name *
                </label>
                <Input
                  required
                  placeholder="e.g. JEE Target 2026 Batch A"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Course / Target *
                  </label>
                  <Input
                    required
                    placeholder="e.g. JEE Main, NEET"
                    value={formData.course}
                    onChange={(e) => setFormData({ ...formData, course: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Batch Code
                  </label>
                  <Input
                    placeholder="e.g. JEE-26-A"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Subject(s)
                  </label>
                  <Input
                    placeholder="e.g. Physics, Chemistry"
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Stream
                  </label>
                  <Input
                    placeholder="e.g. Science, Commerce"
                    value={formData.stream}
                    onChange={(e) => setFormData({ ...formData, stream: e.target.value })}
                  />
                </div>
              </div>

              {/* Interactive Time Range Picker */}
              <div>
                <TimeRangePicker
                  value={formData.timing}
                  onChange={(val) => setFormData({ ...formData, timing: val })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">
                    Max Capacity
                  </label>
                  <Input
                    type="number"
                    min="1"
                    value={formData.maxCapacity}
                    onChange={(e) => setFormData({ ...formData, maxCapacity: parseInt(e.target.value) || 40 })}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">
                    Room Number
                  </label>
                  <Input
                    placeholder="e.g. Room 204"
                    value={formData.roomNumber}
                    onChange={(e) => setFormData({ ...formData, roomNumber: e.target.value })}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[var(--color-hairline)]">
                <Button variant="primary" size="md" className="flex-1" type="submit" disabled={saving}>
                  {saving ? "Creating..." : "Create Batch"}
                </Button>
                <Button variant="ghost" size="md" type="button" onClick={() => setShowModal(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Plan Upgrade Modal */}
      <UpgradePlanModal
        isOpen={upgradeModal.open}
        onClose={() => setUpgradeModal({ open: false })}
        title={upgradeModal.title}
        message={upgradeModal.message}
        recommendedPlan={upgradeModal.recommendedPlan}
      />
    </div>
  );
}
