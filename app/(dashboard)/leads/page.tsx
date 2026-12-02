"use client";
import React, { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn, getRelativeTime } from "@/lib/utils";
import { LeadScoreBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CustomSelect } from "@/components/ui/custom-select";
import {
  PiPlus, PiKanban, PiTable, PiWhatsappLogo,
  PiPhone, PiFunnelSimple, PiArrowRight, PiMagnifyingGlass,
  PiTrash, PiPencil, PiX, PiGraduationCap
} from "react-icons/pi";

// ── Types (aligned with API response) ────────────────────────────────────────

interface ApiLead {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  course: string | null;
  source: string;
  status: string;
  score: string;
  notes: string | null;
  assignedTo: { id: string; name: string; role: string } | null;
  nextFollowUpAt: string | null;
  createdAt: string;
  updatedAt: string;
}

type LeadStatus =
  | "new_enquiry"
  | "contacted"
  | "demo_scheduled"
  | "trial_class"
  | "negotiation"
  | "enrolled"
  | "lost";

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

const COLUMNS: { id: LeadStatus; label: string; color: string }[] = [
  { id: "new_enquiry", label: "New Enquiry", color: "#4C5C77" },
  { id: "contacted", label: "Contacted", color: "#B6863C" },
  { id: "demo_scheduled", label: "Demo Scheduled", color: "#C9A66B" },
  { id: "trial_class", label: "Trial Class", color: "#4A7C7C" },
  { id: "negotiation", label: "Negotiation", color: "#1F6F54" },
  { id: "enrolled", label: "Enrolled ✓", color: "#1F6F54" },
  { id: "lost", label: "Lost", color: "#B3432D" },
];

const sourceLabel: Record<string, string> = {
  walk_in: "Walk-in", whatsapp: "WhatsApp", meta_ads: "Meta Ads",
  google_ads: "Google Ads", referral: "Referral", website: "Website", other: "Other",
};

const sourceOptions = [
  { value: "walk_in", label: "Walk-in" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "meta_ads", label: "Meta Ads" },
  { value: "google_ads", label: "Google Ads" },
  { value: "referral", label: "Referral" },
  { value: "website", label: "Website" },
  { value: "other", label: "Other" },
];

// ── Component ────────────────────────────────────────────────────────────────

export default function LeadsPage() {
  const [view, setView] = useState<"kanban" | "table">("kanban");
  const [leadData, setLeadData] = useState<ApiLead[]>([]);
  const [search, setSearch] = useState("");
  const [selectedLead, setSelectedLead] = useState<ApiLead | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const dragRef = useRef<{ id: string } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  // API state
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);

  // Create/Edit form
  const [showForm, setShowForm] = useState(false);
  const [editingLead, setEditingLead] = useState<ApiLead | null>(null);
  const [formData, setFormData] = useState({
    name: "", phone: "", email: "", course: "", source: "other",
    status: "new_enquiry", score: "warm", notes: "", assignedTo: "",
    nextFollowUpAt: "",
  });
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirmation
  const [deleteConfirm, setDeleteConfirm] = useState<ApiLead | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Lead → Student conversion
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [convertLead, setConvertLead] = useState<ApiLead | null>(null);
  const [convertForm, setConvertForm] = useState({
    firstName: "", lastName: "", phone: "", email: "",
    stream: "", board: "", guardianName: "", guardianPhone: "",
    guardianRelation: "", admissionDate: "", notes: "",
  });
  const [convertSaving, setConvertSaving] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);
  const [convertSuccess, setConvertSuccess] = useState<string | null>(null);

  // ── API Functions ──────────────────────────────────────────────────────────

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: "1", limit: "100" });
      if (search) params.set("search", search);
      const res = await fetch(`/api/leads?${params}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message || "Failed to load leads.");
        setLeadData([]);
        return;
      }
      setLeadData(json.data.data || []);
      setPagination(json.data.pagination || null);
    } catch {
      setError("Network error. Please try again.");
      setLeadData([]);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const timeout = setTimeout(fetchLeads, search ? 300 : 0);
    return () => clearTimeout(timeout);
  }, [fetchLeads, search]);

  async function handleStatusChange(leadId: string, newStatus: string) {
    try {
      const res = await fetch(`/api/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        setLeadData((prev) =>
          prev.map((l) => l.id === leadId ? { ...l, status: newStatus } : l)
        );
      }
    } catch {
      // Silent fail for drag — UI will be stale but not broken
    }
  }

  function handleDragStart(id: string) {
    dragRef.current = { id };
    setDragging(id);
  }

  function handleDragEnd() {
    dragRef.current = null;
    setDragging(null);
    setDragOverCol(null);
  }

  function handleDrop(status: string) {
    const id = dragRef.current?.id;
    if (!id) return;
    handleStatusChange(id, status);
    handleDragEnd();
  }

  function openCreateForm() {
    setEditingLead(null);
    setFormData({
      name: "", phone: "", email: "", course: "", source: "other",
      status: "new_enquiry", score: "warm", notes: "", assignedTo: "",
      nextFollowUpAt: "",
    });
    setFormError(null);
    setShowForm(true);
  }

  function openEditForm(lead: ApiLead) {
    setEditingLead(lead);
    setFormData({
      name: lead.name, phone: lead.phone, email: lead.email || "",
      course: lead.course || "", source: lead.source, status: lead.status,
      score: lead.score, notes: lead.notes || "",
      assignedTo: lead.assignedTo?.id || "",
      nextFollowUpAt: lead.nextFollowUpAt ? lead.nextFollowUpAt.slice(0, 16) : "",
    });
    setFormError(null);
    setShowForm(true);
    setSelectedLead(null);
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormSaving(true);
    setFormError(null);

    const payload: Record<string, unknown> = { ...formData };
    if (!payload.email) delete payload.email;
    if (!payload.course) delete payload.course;
    if (!payload.notes) delete payload.notes;
    if (!payload.assignedTo) delete payload.assignedTo;
    if (!payload.nextFollowUpAt) delete payload.nextFollowUpAt;

    try {
      const url = editingLead ? `/api/leads/${editingLead.id}` : "/api/leads";
      const method = editingLead ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFormError(json.error?.message || "Failed to save lead.");
        return;
      }
      setShowForm(false);
      setEditingLead(null);
      fetchLeads();
    } catch {
      setFormError("Network error. Please try again.");
    } finally {
      setFormSaving(false);
    }
  }

  async function handleDelete(lead: ApiLead) {
    setDeleting(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, { method: "DELETE" });
      if (res.ok) {
        setDeleteConfirm(null);
        setSelectedLead(null);
        fetchLeads();
      }
    } catch {
      // Silent fail
    } finally {
      setDeleting(false);
    }
  }

  function openConvertModal(lead: ApiLead) {
    setConvertLead(lead);
    const nameParts = lead.name.trim().split(" ");
    const firstName = nameParts[0] || "";
    const lastName = nameParts.slice(1).join(" ") || "";
    setConvertForm({
      firstName, lastName, phone: lead.phone,
      email: lead.email || "", stream: lead.course || "",
      board: "", guardianName: "", guardianPhone: "",
      guardianRelation: "", admissionDate: "", notes: lead.notes || "",
    });
    setConvertError(null);
    setConvertSuccess(null);
    setShowConvertModal(true);
    setSelectedLead(null);
  }

  async function handleConvert(e: React.FormEvent) {
    e.preventDefault();
    if (!convertLead) return;
    setConvertSaving(true);
    setConvertError(null);
    const payload: Record<string, unknown> = { ...convertForm };
    (["email","stream","board","guardianName","guardianPhone","guardianRelation","admissionDate","notes"] as const)
      .forEach(k => { if (!payload[k]) delete payload[k]; });
    try {
      const res = await fetch(`/api/leads/${convertLead.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setConvertError(json.error?.message || "Conversion failed. Please try again.");
        return;
      }
      const student = json.data;
      setConvertSuccess(`Successfully enrolled as ${student.firstName} ${student.lastName} (${student.admissionNumber}).`);
      fetchLeads();
    } catch {
      setConvertError("Network error. Please try again.");
    } finally {
      setConvertSaving(false);
    }
  }

  const filtered = leadData;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 sm:mb-6">
        <div>
          <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">Leads & Enquiries</h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
            <span className="font-mono">{filtered.filter(l => l.status !== "enrolled" && l.status !== "lost").length}</span> active leads in pipeline
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] p-0.5">
            {(["kanban", "table"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] font-heading font-600 text-xs transition-all duration-150",
                  view === v
                    ? "bg-[var(--color-ink)] text-white"
                    : "text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]"
                )}
              >
                {v === "kanban" ? <PiKanban size={13} /> : <PiTable size={13} />}
                {v === "kanban" ? "Kanban" : "Table"}
              </button>
            ))}
          </div>
          <Button variant="primary" size="sm" icon={<PiPlus size={14} />} onClick={openCreateForm}>
            <span className="hidden sm:inline">Add Lead</span>
            <span className="sm:hidden">Add</span>
          </Button>
        </div>
      </div>

      {/* Search + filters */}
      <div className="flex items-center gap-2 sm:gap-3 mb-4">
        <div className="flex-1 sm:w-72 sm:flex-none">
          <Input
            placeholder="Search by name, phone, course…"
            icon={<PiMagnifyingGlass size={15} />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button variant="ghost" size="sm" icon={<PiFunnelSimple size={14} />}>
          <span className="hidden sm:inline">Filters</span>
        </Button>
        <div className="ml-auto hidden md:flex items-center gap-2 flex-wrap">
          {COLUMNS.filter(c => c.id !== "enrolled" && c.id !== "lost").map(col => {
            const count = filtered.filter(l => l.status === col.id).length;
            return count > 0 ? (
              <span key={col.id} className="font-mono text-xs text-[var(--color-ink-muted)]">
                <span style={{ color: col.color }}>{count}</span> {col.label.toLowerCase()}
              </span>
            ) : null;
          })}
        </div>
      </div>

      {/* Loading / Error / Empty states */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <div className="w-6 h-6 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
        </div>
      )}

      {error && !loading && (
        <div className="text-center py-20">
          <p className="text-sm text-[var(--color-danger)] mb-2">{error}</p>
          <Button variant="secondary" size="sm" onClick={fetchLeads}>Retry</Button>
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div className="text-center py-20">
          <p className="text-lg font-heading font-600 text-[var(--color-ink-secondary)] mb-2">No leads yet</p>
          <p className="text-sm text-[var(--color-ink-muted)] mb-4">
            {search ? "No leads match your search." : "Add your first lead to get started."}
          </p>
          {!search && (
            <Button variant="primary" size="sm" icon={<PiPlus size={14} />} onClick={openCreateForm}>
              Add Lead
            </Button>
          )}
        </div>
      )}

      {/* KANBAN VIEW */}
      {!loading && !error && filtered.length > 0 && view === "kanban" && (
        <>
          {/* Pipeline Flow Bar */}
          <div className="mb-4 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-lg)] p-3 overflow-x-auto">
            <div className="flex items-stretch min-w-max sm:min-w-0 gap-0">
              {COLUMNS.filter(c => c.id !== "lost").map((col, idx, arr) => {
                const count = filtered.filter(l => l.status === col.id).length;
                const isLast = idx === arr.length - 1;
                const isEnrolled = col.id === "enrolled";
                return (
                  <React.Fragment key={col.id}>
                    <div className={cn(
                      "flex flex-col items-center justify-center px-3 py-2 rounded-[var(--radius-md)] min-w-[80px] transition-all duration-150",
                      count > 0 ? "bg-[var(--color-canvas)]" : "opacity-50"
                    )}>
                      <div className="flex items-center gap-1.5 mb-1">
                        <div
                          className="w-5 h-5 rounded-full flex items-center justify-center font-mono font-700 text-[9px] text-white flex-shrink-0"
                          style={{ backgroundColor: col.color }}
                        >
                          {isEnrolled ? "✓" : idx + 1}
                        </div>
                        <span
                          className="font-heading font-700 text-lg leading-none"
                          style={{ color: count > 0 ? col.color : "var(--color-ink-muted)" }}
                        >
                          {count}
                        </span>
                      </div>
                      <span className="font-heading font-600 text-[9px] uppercase tracking-wide text-[var(--color-ink-muted)] text-center whitespace-nowrap">
                        {col.label.replace(" ✓", "")}
                      </span>
                    </div>
                    {!isLast && (
                      <div className="flex items-center flex-shrink-0 px-0.5">
                        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                          <path d="M4 10h10M10 5l5 5-5 5" stroke="var(--color-hairline-strong)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
              <div className="flex items-center ml-2 pl-2 border-l border-[var(--color-hairline)] flex-shrink-0">
                <div className="flex flex-col items-center px-2">
                  <span className="font-heading font-700 text-lg leading-none text-[var(--color-danger)]">
                    {filtered.filter(l => l.status === "lost").length}
                  </span>
                  <span className="font-heading font-600 text-[9px] uppercase tracking-wide text-[var(--color-danger)] mt-1">Lost</span>
                </div>
              </div>
            </div>
          </div>

          {/* Mobile: 2-column grid */}
          <div className="sm:hidden">
            <div className="grid grid-cols-2 gap-3">
              {COLUMNS.map((col, colIdx) => {
                const colLeads = filtered.filter((l) => l.status === col.id);
                const stepNum = col.id === "lost" ? null : col.id === "enrolled" ? "✓" : String(colIdx + 1);
                return (
                  <div key={col.id} className="rounded-[var(--radius-md)] border border-[var(--color-hairline)] bg-[var(--color-canvas)] overflow-hidden">
                    <div className="h-1" style={{ backgroundColor: col.color }} />
                    <div className="flex items-center justify-between px-2.5 py-2 border-b border-[var(--color-hairline)]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {stepNum && (
                          <div className="w-4 h-4 rounded-full flex items-center justify-center font-mono font-700 text-[8px] text-white flex-shrink-0" style={{ backgroundColor: col.color }}>{stepNum}</div>
                        )}
                        <span className="font-heading font-600 text-[10px] text-[var(--color-ink)] truncate">{col.label}</span>
                      </div>
                      <span className="font-mono text-[10px] font-700 px-1 py-0.5 rounded-full text-white flex-shrink-0" style={{ backgroundColor: colLeads.length > 0 ? col.color : "var(--color-ink-muted)", fontSize: "9px" }}>{colLeads.length}</span>
                    </div>
                    <div className="p-1.5 space-y-1.5">
                      {colLeads.map((lead) => (
                        <button key={lead.id} onClick={() => setSelectedLead(lead)} className="w-full text-left bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] p-2">
                          <div className="flex items-start justify-between gap-1 mb-1">
                            <p className="font-body font-500 text-xs text-[var(--color-ink)] leading-tight">{lead.name}</p>
                            <LeadScoreBadge score={lead.score as "hot" | "warm" | "cold"} />
                          </div>
                          <p className="text-[9px] font-heading font-600 uppercase text-[var(--color-ink-secondary)] mb-1.5 truncate">{lead.course || "—"}</p>
                          <div className="flex items-center justify-between">
                            <span className="badge badge-neutral text-[8px]">{sourceLabel[lead.source] || lead.source}</span>
                            <a href={`https://wa.me/91${lead.phone}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="w-5 h-5 flex items-center justify-center rounded bg-[#25D366] text-white">
                              <PiWhatsappLogo size={10} />
                            </a>
                          </div>
                        </button>
                      ))}
                      {colLeads.length === 0 && (
                        <div className="h-10 flex items-center justify-center rounded border border-dashed border-[var(--color-hairline)]">
                          <p className="text-[10px] text-[var(--color-ink-muted)]">Empty</p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Desktop: horizontal scroll kanban */}
          <div className="hidden sm:flex gap-3 overflow-x-auto pb-4" style={{ minHeight: "calc(100vh - 280px)" }}>
            {COLUMNS.map((col, colIdx) => {
              const colLeads = filtered.filter((l) => l.status === col.id);
              const isOver = dragOverCol === col.id;
              const stepNum = col.id === "lost" ? null : col.id === "enrolled" ? "✓" : String(colIdx + 1);
              return (
                <div
                  key={col.id}
                  className={cn(
                    "flex-shrink-0 w-64 flex flex-col rounded-[var(--radius-md)] transition-all duration-150",
                    isOver ? "bg-[rgba(182,134,60,0.06)] scale-[1.01]" : "bg-[var(--color-canvas)]",
                    "border border-[var(--color-hairline)]"
                  )}
                  onDragOver={(e) => { e.preventDefault(); setDragOverCol(col.id); }}
                  onDragLeave={() => setDragOverCol(null)}
                  onDrop={() => handleDrop(col.id)}
                >
                  <div className="h-1 rounded-t-[calc(var(--radius-md)-1px)]" style={{ backgroundColor: col.color }} />
                  <div className="flex items-center justify-between px-3 py-2.5 border-b border-[var(--color-hairline)]">
                    <div className="flex items-center gap-2">
                      {stepNum && (
                        <div className="w-5 h-5 rounded-full flex items-center justify-center font-mono font-700 text-[9px] text-white flex-shrink-0" style={{ backgroundColor: col.color }}>{stepNum}</div>
                      )}
                      <span className="font-heading font-600 text-xs text-[var(--color-ink)]">{col.label}</span>
                    </div>
                    <span className="font-mono text-xs font-500 px-1.5 py-0.5 rounded-full text-white text-[10px]" style={{ backgroundColor: colLeads.length > 0 ? col.color : "var(--color-ink-muted)" }}>{colLeads.length}</span>
                  </div>
                  <div className="flex-1 p-2 space-y-2 overflow-y-auto">
                    <AnimatePresence>
                      {colLeads.map((lead) => (
                        <motion.div
                          key={lead.id}
                          layout
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95 }}
                          transition={{ duration: 0.18, ease: "easeOut" }}
                          draggable
                          onDragStart={() => handleDragStart(lead.id)}
                          onDragEnd={handleDragEnd}
                          onClick={() => setSelectedLead(lead)}
                          className={cn(
                            "bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)]",
                            "p-3 cursor-grab active:cursor-grabbing",
                            "hover:border-[var(--color-hairline-strong)] hover:translate-y-[-1px]",
                            "transition-all duration-150",
                            dragging === lead.id && "opacity-50 rotate-1 shadow-drag"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <p className="font-body font-500 text-sm text-[var(--color-ink)] leading-tight">{lead.name}</p>
                            <LeadScoreBadge score={lead.score as "hot" | "warm" | "cold"} />
                          </div>
                          <p className="font-heading font-600 text-[10px] uppercase tracking-wide text-[var(--color-ink-secondary)] mb-2">{lead.course || "—"}</p>
                          <div className="flex items-center justify-between">
                            <span className="badge badge-neutral text-[9px]">{sourceLabel[lead.source] || lead.source}</span>
                          </div>
                          <div className="flex items-center gap-1 mt-2 pt-2 border-t border-[var(--color-hairline)]">
                            <a href={`https://wa.me/91${lead.phone}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="w-6 h-6 flex items-center justify-center rounded bg-[#25D366] text-white hover:bg-[#1da851] transition-colors">
                              <PiWhatsappLogo size={12} />
                            </a>
                            <a href={`tel:${lead.phone}`} onClick={(e) => e.stopPropagation()} className="w-6 h-6 flex items-center justify-center rounded bg-[var(--color-canvas)] border border-[var(--color-hairline)] text-[var(--color-ink-secondary)] hover:border-[var(--color-hairline-strong)] transition-colors">
                              <PiPhone size={12} />
                            </a>
                            <span className="ml-auto font-mono text-[10px] text-[var(--color-ink-muted)]">{getRelativeTime(lead.updatedAt)}</span>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                    {colLeads.length === 0 && (
                      <div className="h-20 flex items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--color-hairline)]">
                        <p className="text-xs text-[var(--color-ink-muted)]">Drop here</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* TABLE VIEW */}
      {!loading && !error && filtered.length > 0 && view === "table" && (
        <>
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden hidden sm:block">
            <table>
              <thead>
                <tr><th>Name</th><th>Course</th><th>Source</th><th>Score</th><th>Status</th><th>Assigned</th><th>Last Update</th><th></th></tr>
              </thead>
              <tbody>
                {filtered.map((lead) => {
                  const statusCol = COLUMNS.find(c => c.id === lead.status);
                  return (
                    <tr key={lead.id} className="cursor-pointer" onClick={() => setSelectedLead(lead)}>
                      <td>
                        <div>
                          <p className="font-body font-500 text-sm text-[var(--color-ink)]">{lead.name}</p>
                          <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">{lead.phone}</p>
                        </div>
                      </td>
                      <td><span className="text-sm text-[var(--color-ink-secondary)]">{lead.course || "—"}</span></td>
                      <td><span className="badge badge-neutral">{sourceLabel[lead.source] || lead.source}</span></td>
                      <td><LeadScoreBadge score={lead.score as "hot" | "warm" | "cold"} /></td>
                      <td>
                        <span className="flex items-center gap-1.5 text-xs font-heading font-600">
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: statusCol?.color }} />
                          {statusCol?.label}
                        </span>
                      </td>
                      <td className="text-sm text-[var(--color-ink-secondary)]">{lead.assignedTo?.name || "—"}</td>
                      <td className="font-mono text-xs text-[var(--color-ink-muted)]">{getRelativeTime(lead.updatedAt)}</td>
                      <td>
                        <div className="flex items-center gap-1">
                          <a href={`https://wa.me/91${lead.phone}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="w-7 h-7 flex items-center justify-center rounded bg-[#25D366] text-white"><PiWhatsappLogo size={13} /></a>
                          <button className="w-7 h-7 flex items-center justify-center rounded border border-[var(--color-hairline)] text-[var(--color-ink-secondary)]" onClick={() => setSelectedLead(lead)}><PiArrowRight size={13} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="sm:hidden space-y-2">
            {filtered.map((lead) => {
              const statusCol = COLUMNS.find(c => c.id === lead.status);
              return (
                <button key={lead.id} onClick={() => setSelectedLead(lead)} className="w-full text-left bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-3">
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <p className="font-body font-500 text-sm text-[var(--color-ink)]">{lead.name}</p>
                        <LeadScoreBadge score={lead.score as "hot" | "warm" | "cold"} />
                      </div>
                      <p className="text-xs font-heading font-600 uppercase text-[var(--color-ink-secondary)] truncate">{lead.course || "—"}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-2 pt-2 border-t border-[var(--color-hairline)] flex-wrap">
                    <span className="flex items-center gap-1 text-xs font-heading font-600">
                      <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: statusCol?.color }} />
                      {statusCol?.label}
                    </span>
                    <span className="badge badge-neutral">{sourceLabel[lead.source] || lead.source}</span>
                    <span className="font-mono text-[10px] text-[var(--color-ink-muted)] ml-auto">{getRelativeTime(lead.updatedAt)}</span>
                    <a href={`https://wa.me/91${lead.phone}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="w-6 h-6 flex items-center justify-center rounded bg-[#25D366] text-white"><PiWhatsappLogo size={11} /></a>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-4">
              <Button variant="ghost" size="sm" disabled={!pagination.hasPreviousPage} onClick={() => fetchLeads()}>Previous</Button>
              <span className="font-mono text-xs text-[var(--color-ink-muted)]">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <Button variant="ghost" size="sm" disabled={!pagination.hasNextPage} onClick={() => fetchLeads()}>Next</Button>
            </div>
          )}
        </>
      )}

      {/* Lead Detail Drawer */}
      <AnimatePresence>
        {selectedLead && (
          <div className="fixed inset-0 z-[100] flex justify-end bg-black/60 backdrop-blur-xs">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0" onClick={() => setSelectedLead(null)} />
            <motion.div
              initial={{ x: "100%", opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className={cn("relative z-10 h-full w-full sm:w-[440px] sm:max-w-[calc(100vw-48px)] bg-white border-l border-[var(--color-hairline)] flex flex-col shadow-2xl")}
            >
              <div className="flex items-center justify-between px-4 sm:px-5 py-4 border-b border-[var(--color-hairline)]">
                <div>
                  <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">{selectedLead.name}</h3>
                  <p className="font-mono text-xs text-[var(--color-ink-muted)]">{selectedLead.phone}</p>
                </div>
                <div className="flex items-center gap-2">
                  <LeadScoreBadge score={selectedLead.score as "hot" | "warm" | "cold"} />
                  <button onClick={() => setSelectedLead(null)} className="w-7 h-7 flex items-center justify-center rounded-[var(--radius-sm)] hover:bg-[var(--color-canvas)] text-[var(--color-ink-secondary)]">✕</button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  {[
                    ["Course", selectedLead.course || "—"],
                    ["Source", sourceLabel[selectedLead.source] || selectedLead.source],
                    ["Status", COLUMNS.find(c => c.id === selectedLead.status)?.label || selectedLead.status],
                    ["Email", selectedLead.email || "—"],
                    ["Assigned To", selectedLead.assignedTo?.name || "Unassigned"],
                    ["Follow-up", selectedLead.nextFollowUpAt ? new Date(selectedLead.nextFollowUpAt).toLocaleDateString() : "—"],
                  ].map(([label, val]) => (
                    <div key={label} className="bg-[var(--color-canvas)] rounded-[var(--radius-sm)] px-3 py-2 border border-[var(--color-hairline)]">
                      <p className="text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)]">{label}</p>
                      <p className="font-mono text-xs font-500 text-[var(--color-ink)] mt-0.5">{val}</p>
                    </div>
                  ))}
                </div>

                {selectedLead.notes && (
                  <div className="bg-[var(--color-canvas)] rounded-[var(--radius-sm)] px-3 py-2 border border-[var(--color-hairline)]">
                    <p className="text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Notes</p>
                    <p className="text-sm text-[var(--color-ink-secondary)] leading-relaxed">{selectedLead.notes}</p>
                  </div>
                )}

                {/* Actions — WhatsApp + Call */}
                <div className="grid grid-cols-2 gap-2">
                  <a href={`https://wa.me/91${selectedLead.phone}`} target="_blank" rel="noreferrer">
                    <Button variant="secondary" size="sm" className="w-full" icon={<PiWhatsappLogo size={14} />}>WhatsApp</Button>
                  </a>
                  <a href={`tel:${selectedLead.phone}`}>
                    <Button variant="ghost" size="sm" className="w-full" icon={<PiPhone size={14} />}>Call</Button>
                  </a>
                </div>

                {/* Convert to Student */}
                {selectedLead.status !== "enrolled" && (
                  <div className="pt-2 border-t border-[var(--color-hairline)]">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      icon={<PiGraduationCap size={14} />}
                      onClick={() => openConvertModal(selectedLead)}
                    >
                      Convert to Student
                    </Button>
                  </div>
                )}
                {selectedLead.status === "enrolled" && (
                  <div className="bg-[var(--color-canvas)] rounded-[var(--radius-sm)] px-3 py-2 border border-[var(--color-hairline)] text-center">
                    <p className="text-[11px] font-heading font-600 text-[var(--color-success)]">✓ Enrolled as Student</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--color-hairline)]">
                  <Button variant="secondary" size="sm" className="w-full" icon={<PiPencil size={14} />} onClick={() => openEditForm(selectedLead)}>
                    Edit Lead
                  </Button>
                  <Button variant="ghost" size="sm" className="w-full text-[var(--color-danger)]" icon={<PiTrash size={14} />} onClick={() => setDeleteConfirm(selectedLead)}>
                    Delete
                  </Button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Create / Edit Lead Modal */}
      <AnimatePresence>
        {showForm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0" onClick={() => setShowForm(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="relative z-10 w-full sm:w-[500px] bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] shadow-2xl max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-hairline)]">
                <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">{editingLead ? "Edit Lead" : "Add New Lead"}</h3>
                <button onClick={() => setShowForm(false)} className="w-7 h-7 flex items-center justify-center rounded-[var(--radius-sm)] hover:bg-[var(--color-canvas)] text-[var(--color-ink-secondary)]"><PiX size={16} /></button>
              </div>

              <form onSubmit={handleFormSubmit} className="p-5 space-y-4">
                {formError && (
                  <div className="bg-[rgba(179,67,45,0.08)] border border-[var(--color-danger)] rounded-[var(--radius-sm)] px-3 py-2">
                    <p className="text-xs text-[var(--color-danger)]">{formError}</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Name *</label>
                    <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required />
                  </div>
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Phone *</label>
                    <Input value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} required />
                  </div>
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Email</label>
                    <Input type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Course / Stream</label>
                    <Input value={formData.course} onChange={(e) => setFormData({ ...formData, course: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Source</label>
                    <select value={formData.source} onChange={(e) => setFormData({ ...formData, source: e.target.value })} className="w-full h-9 px-3 rounded-[var(--radius-sm)] border border-[var(--color-hairline)] bg-[var(--color-canvas)] text-sm font-body text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-hairline-strong)]">
                      {sourceOptions.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Score</label>
                    <select value={formData.score} onChange={(e) => setFormData({ ...formData, score: e.target.value })} className="w-full h-9 px-3 rounded-[var(--radius-sm)] border border-[var(--color-hairline)] bg-[var(--color-canvas)] text-sm font-body text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-hairline-strong)]">
                      <option value="hot">Hot</option>
                      <option value="warm">Warm</option>
                      <option value="cold">Cold</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Status</label>
                    <select value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value })} className="w-full h-9 px-3 rounded-[var(--radius-sm)] border border-[var(--color-hairline)] bg-[var(--color-canvas)] text-sm font-body text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-hairline-strong)]">
                      {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Next Follow-up</label>
                    <Input type="datetime-local" value={formData.nextFollowUpAt} onChange={(e) => setFormData({ ...formData, nextFollowUpAt: e.target.value })} />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Notes</label>
                    <textarea value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} rows={3} className="w-full px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--color-hairline)] bg-[var(--color-canvas)] text-sm font-body text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-hairline-strong)] resize-none" />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <Button variant="primary" size="md" className="flex-1" type="submit" disabled={formSaving}>
                    {formSaving ? "Saving…" : editingLead ? "Update Lead" : "Create Lead"}
                  </Button>
                  <Button variant="ghost" size="md" type="button" onClick={() => setShowForm(false)}>Cancel</Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation */}
      <AnimatePresence>
        {deleteConfirm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0" onClick={() => setDeleteConfirm(null)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full sm:w-[400px] bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] p-5 shadow-2xl"
            >
              <h3 className="font-heading font-700 text-base text-[var(--color-ink)] mb-2">Delete Lead?</h3>
              <p className="text-sm text-[var(--color-ink-secondary)] mb-4">
                Are you sure you want to delete <strong>{deleteConfirm.name}</strong>? This action cannot be undone.
              </p>
              <div className="flex items-center gap-2">
                <Button variant="primary" size="sm" className="flex-1 bg-[var(--color-danger)]" onClick={() => handleDelete(deleteConfirm)} disabled={deleting}>
                  {deleting ? "Deleting…" : "Delete"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleteConfirm(null)}>Cancel</Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Convert Lead to Student Modal */}
      <AnimatePresence>
        {showConvertModal && convertLead && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0"
              onClick={() => { if (!convertSaving) setShowConvertModal(false); }} />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="relative z-10 w-full sm:w-[520px] bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-hairline)]">
                <div>
                  <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">Convert to Student</h3>
                  <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">Enrolling lead: {convertLead.name}</p>
                </div>
                <button onClick={() => setShowConvertModal(false)} disabled={convertSaving}
                  className="w-7 h-7 flex items-center justify-center rounded-[var(--radius-sm)] hover:bg-[var(--color-canvas)] text-[var(--color-ink-secondary)] disabled:opacity-50">
                  <PiX size={16} />
                </button>
              </div>

              {convertSuccess ? (
                <div className="p-6 text-center">
                  <div className="w-12 h-12 rounded-full bg-[rgba(31,111,84,0.12)] flex items-center justify-center mx-auto mb-3">
                    <PiGraduationCap size={24} className="text-[var(--color-success)]" />
                  </div>
                  <p className="font-heading font-700 text-[var(--color-ink)] mb-1">Conversion Successful!</p>
                  <p className="text-sm text-[var(--color-ink-secondary)] mb-4">{convertSuccess}</p>
                  <Button variant="primary" size="sm" onClick={() => setShowConvertModal(false)}>Close</Button>
                </div>
              ) : (
                <form onSubmit={handleConvert} className="p-5 space-y-4">
                  {convertError && (
                    <div className="bg-[rgba(179,67,45,0.08)] border border-[var(--color-danger)] rounded-[var(--radius-sm)] px-3 py-2">
                      <p className="text-xs text-[var(--color-danger)]">{convertError}</p>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">First Name *</label>
                      <Input value={convertForm.firstName} onChange={(e) => setConvertForm({ ...convertForm, firstName: e.target.value })} required />
                    </div>
                    <div>
                      <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Last Name *</label>
                      <Input value={convertForm.lastName} onChange={(e) => setConvertForm({ ...convertForm, lastName: e.target.value })} required />
                    </div>
                    <div>
                      <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Phone *</label>
                      <Input type="tel" value={convertForm.phone} onChange={(e) => setConvertForm({ ...convertForm, phone: e.target.value })} required />
                    </div>
                    <div>
                      <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Email</label>
                      <Input type="email" value={convertForm.email} onChange={(e) => setConvertForm({ ...convertForm, email: e.target.value })} />
                    </div>
                    <div>
                      <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Stream / Course</label>
                      <Input value={convertForm.stream} onChange={(e) => setConvertForm({ ...convertForm, stream: e.target.value })} />
                    </div>
                    <div>
                      <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Board</label>
                      <Input value={convertForm.board} onChange={(e) => setConvertForm({ ...convertForm, board: e.target.value })} placeholder="e.g. CBSE" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Admission Date</label>
                      <Input type="date" value={convertForm.admissionDate} onChange={(e) => setConvertForm({ ...convertForm, admissionDate: e.target.value })} />
                    </div>
                    <div>
                      <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Guardian Name</label>
                      <Input value={convertForm.guardianName} onChange={(e) => setConvertForm({ ...convertForm, guardianName: e.target.value })} />
                    </div>
                    <div>
                      <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Guardian Phone</label>
                      <Input type="tel" value={convertForm.guardianPhone} onChange={(e) => setConvertForm({ ...convertForm, guardianPhone: e.target.value })} />
                    </div>
                    <div>
                      <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Guardian Relation</label>
                      <Input value={convertForm.guardianRelation} onChange={(e) => setConvertForm({ ...convertForm, guardianRelation: e.target.value })} placeholder="e.g. Father" />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-1">Notes</label>
                      <textarea value={convertForm.notes} onChange={(e) => setConvertForm({ ...convertForm, notes: e.target.value })} rows={2}
                        className="w-full px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--color-hairline)] bg-[var(--color-canvas)] text-sm font-body text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-hairline-strong)] resize-none" />
                    </div>
                  </div>
                  <div className="bg-[var(--color-canvas)] rounded-[var(--radius-sm)] px-3 py-2 border border-[var(--color-hairline)]">
                    <p className="text-[11px] text-[var(--color-ink-muted)]">This will create a Student record and mark this lead as <strong>Enrolled</strong>. This operation is atomic and cannot be partially undone.</p>
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    <Button variant="primary" size="md" className="flex-1" type="submit" disabled={convertSaving}>
                      {convertSaving ? "Converting…" : "Convert to Student"}
                    </Button>
                    <Button variant="ghost" size="md" type="button" onClick={() => setShowConvertModal(false)} disabled={convertSaving}>Cancel</Button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
