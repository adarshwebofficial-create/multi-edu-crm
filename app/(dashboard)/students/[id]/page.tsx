"use client";
import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { cn, getAvatarUrl } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ContributionCalendar, type AttendanceCalendarEntry, type AttendanceDayStatus } from "@/components/attendance/ContributionCalendar";
import {
  PiArrowLeft, PiWhatsappLogo, PiPencilSimple, PiTrash, PiX, PiCheck,
  PiFloppyDisk, PiCamera, PiUploadSimple, PiFilePdf, PiFileText,
  PiEye, PiDownloadSimple, PiKey, PiLock, PiCheckCircle, PiPlus,
  PiArrowsClockwise, PiWarning, PiIdentificationCard,
} from "react-icons/pi";

// ── Types ─────────────────────────────────────────────────────────────────────
export interface StudentDoc {
  id: string;
  name: string;
  type: string;
  fileUrl: string;
  fileSize?: string;
  uploadedAt: string;
}

interface ApiStudent {
  id: string;
  admissionNumber: string;
  photoUrl: string | null;
  avatar?: string | null;
  avatarUrl?: string | null;
  profileImage?: string | null;
  profilePictureUrl?: string | null;
  documents?: StudentDoc[];
  portalAccess?: boolean;
  userId?: string | null;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string;
  email: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  address: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  guardianRelation: string | null;
  stream: string | null;
  board: string | null;
  status: string;
  source: string | null;
  admissionDate: string | null;
  leadId: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

function getStudentPhoto(s: ApiStudent): string | null {
  return s.photoUrl || s.avatar || s.avatarUrl || s.profileImage || s.profilePictureUrl || null;
}
function getDocumentUrl(doc: StudentDoc & Record<string, unknown>): string {
  return (doc as { url?: string }).url || doc.fileUrl || (doc as { fileUrl?: string }).fileUrl || "";
}
function getDocumentTitle(doc: StudentDoc & Record<string, unknown>): string {
  return (doc as { title?: string }).title || doc.name || "Document";
}

const STATUSES = ["active", "inactive", "dropped", "alumni"] as const;
const SOURCE_LABEL: Record<string, string> = {
  walk_in: "Walk-in", whatsapp: "WhatsApp", meta_ads: "Meta Ads",
  google_ads: "Google Ads", referral: "Referral", website: "Website", other: "Other",
};
const STATUS_COLOR: Record<string, string> = {
  active: "var(--color-success)", inactive: "var(--color-ink-muted)",
  dropped: "var(--color-danger)", alumni: "var(--color-gold-text)",
};

function attendanceCalendarEntries(history: any[], month: string): AttendanceCalendarEntry[] {
  const days = new Map<string, any[]>();
  history.filter((item) => item.date?.slice(0, 7) === month).forEach((item) => {
    if (!days.has(item.date)) days.set(item.date, []);
    days.get(item.date)!.push(item);
  });
  return Array.from(days.entries()).map(([date, items]) => {
    if (items.every((item) => item.status === "holiday")) return { date, status: "holiday", summary: `${items.length} holiday` };
    const statuses = new Set(items.filter((item) => item.status !== "holiday").map((item) => item.status));
    const status = statuses.size === 1 ? [...statuses][0] as AttendanceDayStatus : "mixed";
    return { date, status, summary: `${items.length} ${items.length === 1 ? "class" : "classes"}` };
  });
}

// ── File & Image Converter Helper ───────────────────────────────────────────
function fileToDataUrl(file: File, maxDim = 600, quality = 0.85): Promise<string> {
  return new Promise((resolve) => {
    if (file.type === "application/pdf" || !file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string) || "");
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(url);
          const reader = new FileReader();
          reader.onload = () => resolve((reader.result as string) || "");
          reader.onerror = () => resolve("");
          reader.readAsDataURL(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/jpeg", quality));
      } catch {
        URL.revokeObjectURL(url);
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string) || "");
        reader.onerror = () => resolve("");
        reader.readAsDataURL(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string) || "");
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    };
    img.src = url;
  });
}

// ── Reusable inline field components (preserved from original) ─────────────────
function InlineText({ editing, value, onChange, mono = false }: {
  editing: boolean; value: string; onChange: (v: string) => void; mono?: boolean;
}) {
  if (!editing) return <span className={cn(mono ? "font-mono text-xs" : "text-xs", "text-[var(--color-ink)] break-all")}>{value || "—"}</span>;
  return (
    <input value={value} onChange={(e) => onChange(e.target.value)}
      className={cn("w-full px-2 py-1 text-xs rounded-[4px] bg-[var(--color-canvas)] border border-[var(--color-gold)] focus:outline-none transition-all", mono && "font-mono")} />
  );
}

function InlineSelect({ editing, value, onChange, options }: {
  editing: boolean; value: string; onChange: (v: string) => void; options: readonly string[];
}) {
  if (!editing) return <span className="font-mono text-xs text-[var(--color-ink)]">{value || "—"}</span>;
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}
      className="px-2 py-1 text-xs rounded-[4px] bg-[var(--color-canvas)] border border-[var(--color-gold)] focus:outline-none font-mono">
      {options.map(o => <option key={o}>{o}</option>)}
    </select>
  );
}

function InlineTextarea({ editing, value, onChange }: {
  editing: boolean; value: string; onChange: (v: string) => void;
}) {
  if (!editing) return <span className="font-mono text-xs text-[var(--color-ink)]">{value || "—"}</span>;
  return (
    <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={2}
      className="w-full px-2 py-1 text-xs rounded-[4px] bg-[var(--color-canvas)] border border-[var(--color-gold)] focus:outline-none resize-none font-mono" />
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 py-2 border-b border-[var(--color-hairline)] last:border-0">
      <span className="text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] w-28 flex-shrink-0 pt-1">{label}</span>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

function PlaceholderTab({ feature }: { feature: string }) {
  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8 text-center">
      <p className="font-heading font-600 text-[var(--color-ink-secondary)] mb-1">{feature}</p>
      <p className="text-xs text-[var(--color-ink-muted)]">Coming in a future phase.</p>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────
const TABS = ["Overview", "Academics", "Attendance", "Fees", "Documents"];

export default function StudentProfilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [student, setStudent] = useState<ApiStudent | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("Overview");
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Document management state
  const [showUploadDocModal, setShowUploadDocModal] = useState(false);
  const [docUploadSaving, setDocUploadSaving] = useState(false);
  const [uploadDocTitle, setUploadDocTitle] = useState("");
  const [uploadDocType, setUploadDocType] = useState("marksheet");
  const [uploadDocFile, setUploadDocFile] = useState<File | null>(null);
  const [previewDoc, setPreviewDoc] = useState<StudentDoc | null>(null);

  // Student Portal account modal
  const [showPortalModal, setShowPortalModal] = useState(false);
  const [portalEmail, setPortalEmail] = useState("");
  const [portalPassword, setPortalPassword] = useState("");
  const [portalSaving, setPortalSaving] = useState(false);

  // Reset portal password (owner only)
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetPassword, setResetPassword] = useState("");
  const [resetSaving, setResetSaving] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [showResetPass, setShowResetPass] = useState(false);

  // Real Fee and Attendance Tab Data
  const [studentFee, setStudentFee] = useState<any>(null);
  const [feeLoading, setFeeLoading] = useState(false);
  const [attendanceData, setAttendanceData] = useState<any>(null);
  const [attLoading, setAttLoading] = useState(false);
  const [attendanceMonth, setAttendanceMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [attendanceSelectedDate, setAttendanceSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Batch Transfer state
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferBatchId, setTransferBatchId] = useState("");
  const [transferReason, setTransferReason] = useState("");
  const [transferSaving, setTransferSaving] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [availableBatches, setAvailableBatches] = useState<any[]>([]);

  // Dropout state
  const [showDropoutModal, setShowDropoutModal] = useState(false);
  const [dropoutReason, setDropoutReason] = useState("");
  const [dropoutNotes, setDropoutNotes] = useState("");
  const [dropoutSaving, setDropoutSaving] = useState(false);

  // Rejoin state
  const [showRejoinModal, setShowRejoinModal] = useState(false);
  const [rejoinBatchId, setRejoinBatchId] = useState("");
  const [rejoinNotes, setRejoinNotes] = useState("");
  const [rejoinSaving, setRejoinSaving] = useState(false);

  // ID Card state
  const [showIdCard, setShowIdCard] = useState(false);
  const [idCardData, setIdCardData] = useState<any>(null);
  const [idCardLoading, setIdCardLoading] = useState(false);

  // Edit form state — mirrors ApiStudent writable fields
  const [form, setForm] = useState<Partial<ApiStudent>>({});
  const attendanceHistory: any[] = attendanceData?.history || [];
  const attendanceCalendar = attendanceCalendarEntries(attendanceHistory, attendanceMonth);
  const selectedAttendance = attendanceHistory.filter((item) => item.date === attendanceSelectedDate);

  // ── Fetch student ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!id) return;
    void (async () => {
      setLoading(true);
      setFetchError(null);
      try {
        const r = await fetch(`/api/students/${id}`);
        const json = await r.json();
        if (!json.success) {
          setFetchError(json.error?.message || "Student not found.");
          return;
        }
        setStudent(json.data);
        setForm(json.data);
      } catch {
        setFetchError("Network error. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  useEffect(() => {
    if (!id) return;
    if (activeTab === "Fees" && !studentFee) {
      setFeeLoading(true);
      fetch(`/api/fees/${id}`)
        .then((r) => r.json())
        .then((json) => {
          if (json.success) setStudentFee(json.data);
        })
        .finally(() => setFeeLoading(false));
    } else if (activeTab === "Attendance" && !attendanceData) {
      setAttLoading(true);
      fetch(`/api/attendance/student/${id}`)
        .then((r) => r.json())
        .then((json) => {
          if (json.success) setAttendanceData(json.data);
        })
        .finally(() => setAttLoading(false));
    }
  }, [id, activeTab, studentFee, attendanceData]);

  // ── Save (PATCH) ───────────────────────────────────────────────────────────
  async function handleSave() {
    if (!student) return;
    setSaving(true);
    setSaveError(null);
    const payload: Record<string, unknown> = {};
    const fields: (keyof ApiStudent)[] = [
      "firstName","lastName","phone","email","dateOfBirth","gender","address",
      "guardianName","guardianPhone","guardianRelation","stream","board",
      "status","source","admissionDate","notes",
    ];
    fields.forEach(k => {
      const v = form[k];
      if (v !== student[k]) payload[k as string] = v || null;
    });
    try {
      const res = await fetch(`/api/students/${student.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) { setSaveError(json.error?.message || "Failed to save."); return; }
      setStudent(json.data);
      setForm(json.data);
      setEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      setSaveError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function handleDiscard() {
    setForm(student ?? {});
    setSaveError(null);
    setEditing(false);
  }

  // ── Delete ─────────────────────────────────────────────────────────────────
  async function handleDelete() {
    if (!student) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/students/${student.id}`, { method: "DELETE" });
      if (res.ok) { setDeleteOpen(false); router.push("/students"); }
    } catch {
      // noop — keep dialog open
    } finally {
      setDeleting(false);
    }
  }

  // ── Batch Transfer ─────────────────────────────────────────────────────────
  async function openTransferModal() {
    setShowTransferModal(true);
    setTransferError(null);
    try {
      const res = await fetch("/api/batches?limit=100");
      const data = await res.json();
      if (data.success) setAvailableBatches(data.data?.data || data.data || []);
    } catch { /* noop */ }
  }

  async function handleTransfer() {
    if (!student || !transferBatchId) return;
    setTransferSaving(true);
    setTransferError(null);
    try {
      const res = await fetch("/api/batch-transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: student.id, toBatchId: transferBatchId, reason: transferReason || undefined }),
      });
      const data = await res.json();
      if (data.success) {
        setShowTransferModal(false);
        // Refresh student data
        const r2 = await fetch(`/api/students/${id}`);
        const d2 = await r2.json();
        if (d2.success && d2.data) { setStudent(d2.data); setForm(d2.data); }
      } else {
        setTransferError(data.error?.message || "Transfer failed.");
      }
    } catch {
      setTransferError("Network error. Please try again.");
    } finally {
      setTransferSaving(false);
    }
  }

  // ── Dropout ────────────────────────────────────────────────────────────────
  async function handleDropout() {
    if (!student || !dropoutReason) return;
    setDropoutSaving(true);
    try {
      const res = await fetch(`/api/dropout?studentId=${student.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: dropoutReason, notes: dropoutNotes || undefined }),
      });
      const data = await res.json();
      if (data.success) {
        setShowDropoutModal(false);
        const r2 = await fetch(`/api/students/${id}`);
        const d2 = await r2.json();
        if (d2.success && d2.data) { setStudent(d2.data); setForm(d2.data); }
      }
    } catch { /* noop */ } finally { setDropoutSaving(false); }
  }

  // ── Rejoin ─────────────────────────────────────────────────────────────────
  async function handleRejoin() {
    if (!student) return;
    setRejoinSaving(true);
    try {
      const res = await fetch(`/api/rejoin?studentId=${student.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId: rejoinBatchId || undefined, notes: rejoinNotes || undefined }),
      });
      const data = await res.json();
      if (data.success) {
        setShowRejoinModal(false);
        const r2 = await fetch(`/api/students/${id}`);
        const d2 = await r2.json();
        if (d2.success && d2.data) { setStudent(d2.data); setForm(d2.data); }
      }
    } catch { /* noop */ } finally { setRejoinSaving(false); }
  }

  // ── ID Card ────────────────────────────────────────────────────────────────
  async function handleGenerateIdCard() {
    if (!student) return;
    setIdCardLoading(true);
    setShowIdCard(true);
    try {
      const res = await fetch(`/api/students/${student.id}/id-card`);
      const data = await res.json();
      if (data.success) setIdCardData(data.data);
    } catch { /* noop */ } finally { setIdCardLoading(false); }
  }

  // ── Loading / Error / 404 states ──────────────────────────────────────────
  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-6 h-6 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
    </div>
  );

  if (fetchError || !student) return (
    <div className="flex flex-col items-center justify-center h-64 gap-3">
      <p className="text-sm text-[var(--color-danger)]">{fetchError || "Student not found."}</p>
      <Link href="/students" className="text-sm text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]">← Back to Students</Link>
    </div>
  );

  function set(field: keyof ApiStudent, value: string) {
    setForm(prev => ({ ...prev, [field]: value }));
  }

  return (
    <div className="max-w-[1100px] mx-auto">
      {/* Back */}
      <Link href="/students" className="inline-flex items-center gap-1.5 text-sm text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] mb-4 transition-colors font-heading font-500">
        <PiArrowLeft size={14} /> Back to Students
      </Link>

      {/* Save toast */}
      <AnimatePresence>
        {saved && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            className="fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-sm)] bg-[var(--color-success)] text-white font-heading font-600 text-sm shadow-float">
            <PiCheck size={15} /> Saved successfully
          </motion.div>
        )}
      </AnimatePresence>

      {/* Profile header */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 sm:p-5 mb-4">
        <div className="flex items-start gap-3 sm:gap-4">
          <div className="relative group flex-shrink-0">
            <img
              src={getStudentPhoto(student) || getAvatarUrl(student.fullName)}
              alt={student.fullName}
              className="w-16 h-16 rounded-full object-cover bg-[var(--color-canvas)] border-2 border-[var(--color-hairline)] shadow-xs"
            />
            <label
              className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[var(--color-gold)] text-white flex items-center justify-center cursor-pointer shadow-sm hover:opacity-90 transition-opacity"
              title="Click to upload or change student photo"
            >
              <PiCamera size={12} />
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const dataUrl = await fileToDataUrl(file, 400, 0.85);
                    const res = await fetch(`/api/students/${student.id}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ photoUrl: dataUrl, avatar: dataUrl }),
                    });
                    const json = await res.json();
                    if (json.success) {
                      setStudent(json.data);
                      setSaved(true);
                      setTimeout(() => setSaved(false), 2500);
                    }
                  } catch {
                    // silent
                  }
                }}
              />
            </label>
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="font-heading font-700 text-xl text-[var(--color-ink)]">
              {editing ? (
                <span className="flex gap-2">
                  <input value={form.firstName || ""} onChange={e => set("firstName", e.target.value)}
                    className="w-28 px-2 py-1 text-base rounded-[4px] bg-[var(--color-canvas)] border border-[var(--color-gold)] focus:outline-none" placeholder="First" />
                  <input value={form.lastName || ""} onChange={e => set("lastName", e.target.value)}
                    className="w-28 px-2 py-1 text-base rounded-[4px] bg-[var(--color-canvas)] border border-[var(--color-gold)] focus:outline-none" placeholder="Last" />
                </span>
              ) : student.fullName}
            </h2>
            <p className="font-mono text-xs text-[var(--color-ink-muted)] mt-0.5">{student.admissionNumber}</p>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className="inline-flex items-center gap-1 font-mono text-xs font-500" style={{ color: STATUS_COLOR[student.status] || "var(--color-ink-muted)" }}>
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: STATUS_COLOR[student.status] }} />
                {student.status}
              </span>
              {student.stream && <span className="badge badge-neutral text-[10px]">{student.stream}</span>}
              {student.board && <span className="badge badge-neutral text-[10px]">{student.board}</span>}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {!editing ? (
              <>
                <a href={`https://wa.me/91${student.phone}`} target="_blank" rel="noreferrer">
                  <Button variant="ghost" size="sm" icon={<PiWhatsappLogo size={14} />}>WhatsApp</Button>
                </a>
                {student.status !== "dropped" && (
                  <Button variant="secondary" size="sm" icon={<PiArrowsClockwise size={14} />} onClick={openTransferModal}>Transfer</Button>
                )}
                {student.status !== "dropped" ? (
                  <Button variant="ghost" size="sm" className="text-[var(--color-danger)]" icon={<PiWarning size={14} />} onClick={() => setShowDropoutModal(true)}>Dropout</Button>
                ) : (
                  <Button variant="secondary" size="sm" icon={<PiCheckCircle size={14} />} onClick={() => setShowRejoinModal(true)}>Rejoin</Button>
                )}
                <Button variant="ghost" size="sm" icon={<PiIdentificationCard size={14} />} onClick={handleGenerateIdCard}>ID Card</Button>
                <Button variant="secondary" size="sm" icon={<PiPencilSimple size={14} />} onClick={() => { setEditing(true); setSaveError(null); }}>Edit</Button>
                <Button variant="ghost" size="sm" className="text-[var(--color-danger)]" icon={<PiTrash size={14} />} onClick={() => setDeleteOpen(true)}>Delete</Button>
              </>
            ) : (
              <>
                {saveError && <p className="text-xs text-[var(--color-danger)]">{saveError}</p>}
                <Button variant="primary" size="sm" icon={<PiFloppyDisk size={14} />} onClick={handleSave} disabled={saving}>
                  {saving ? "Saving…" : "Save"}
                </Button>
                <Button variant="ghost" size="sm" icon={<PiX size={14} />} onClick={handleDiscard}>Discard</Button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 mb-4 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-1 overflow-x-auto">
        {TABS.map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={cn(
              "flex-shrink-0 px-3 py-1.5 rounded-[var(--radius-sm)] font-heading font-600 text-xs transition-all duration-150",
              activeTab === tab ? "bg-[var(--color-ink)] text-white" : "text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]"
            )}>
            {tab}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === "Overview" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Student Info */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
            <h3 className="font-heading font-700 text-sm text-[var(--color-ink)] mb-3">Student Information</h3>
            <Row label="First Name"><InlineText editing={editing} value={form.firstName || ""} onChange={v => set("firstName", v)} /></Row>
            <Row label="Last Name"><InlineText editing={editing} value={form.lastName || ""} onChange={v => set("lastName", v)} /></Row>
            <Row label="Phone"><InlineText editing={editing} value={form.phone || ""} onChange={v => set("phone", v)} mono /></Row>
            <Row label="Email"><InlineText editing={editing} value={form.email || ""} onChange={v => set("email", v)} mono /></Row>
            <Row label="Date of Birth"><InlineText editing={editing} value={form.dateOfBirth ? form.dateOfBirth.slice(0,10) : ""} onChange={v => set("dateOfBirth", v)} mono /></Row>
            <Row label="Gender"><InlineSelect editing={editing} value={form.gender || ""} onChange={v => set("gender", v)} options={["", "male", "female", "other", "prefer_not_to_say"]} /></Row>
            <Row label="Address"><InlineTextarea editing={editing} value={form.address || ""} onChange={v => set("address", v)} /></Row>
          </div>

          {/* Guardian Info */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
            <h3 className="font-heading font-700 text-sm text-[var(--color-ink)] mb-3">Guardian Information</h3>
            <Row label="Name"><InlineText editing={editing} value={form.guardianName || ""} onChange={v => set("guardianName", v)} /></Row>
            <Row label="Phone"><InlineText editing={editing} value={form.guardianPhone || ""} onChange={v => set("guardianPhone", v)} mono /></Row>
            <Row label="Relation"><InlineText editing={editing} value={form.guardianRelation || ""} onChange={v => set("guardianRelation", v)} /></Row>
          </div>

          {/* Admission Info */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
            <h3 className="font-heading font-700 text-sm text-[var(--color-ink)] mb-3">Admission Information</h3>
            <Row label="Admission No."><span className="font-mono text-xs text-[var(--color-ink)]">{student.admissionNumber}</span></Row>
            <Row label="Admission Date">
              <InlineText editing={editing} value={form.admissionDate ? form.admissionDate.slice(0,10) : ""} onChange={v => set("admissionDate", v)} mono />
            </Row>
            <Row label="Stream"><InlineText editing={editing} value={form.stream || ""} onChange={v => set("stream", v)} /></Row>
            <Row label="Board"><InlineText editing={editing} value={form.board || ""} onChange={v => set("board", v)} /></Row>
            <Row label="Enrolled On">
              <span className="font-mono text-xs text-[var(--color-ink)]">
                {new Date(student.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
              </span>
            </Row>
          </div>

          {/* Status & Source */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
            <h3 className="font-heading font-700 text-sm text-[var(--color-ink)] mb-3">Status & Source</h3>
            <Row label="Status"><InlineSelect editing={editing} value={form.status || "active"} onChange={v => set("status", v)} options={STATUSES} /></Row>
            <Row label="Source">
              {editing ? (
                <select value={form.source || ""} onChange={e => set("source", e.target.value)}
                  className="px-2 py-1 text-xs rounded-[4px] bg-[var(--color-canvas)] border border-[var(--color-gold)] focus:outline-none font-mono">
                  <option value="">—</option>
                  {["walk_in","whatsapp","meta_ads","google_ads","referral","website","other"].map(s =>
                    <option key={s} value={s}>{SOURCE_LABEL[s]}</option>
                  )}
                </select>
              ) : <span className="font-mono text-xs text-[var(--color-ink)]">{SOURCE_LABEL[student.source || ""] || student.source || "—"}</span>}
            </Row>
            {student.leadId && (
              <Row label="Converted From">
                <span className="font-mono text-xs text-[var(--color-ink-muted)]">Lead #{student.leadId.slice(-6)}</span>
              </Row>
            )}
            <Row label="Notes"><InlineTextarea editing={editing} value={form.notes || ""} onChange={v => set("notes", v)} /></Row>
          </div>

          {/* Portal Account - Reset Password (owner/admin) */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
            <div className="flex items-center gap-2 mb-3">
              <PiKey size={15} className="text-[var(--color-gold-text)]" />
              <h3 className="font-heading font-700 text-sm text-[var(--color-ink)]">Portal Login</h3>
              {student.userId ? <span className="badge badge-success text-[10px]">Active</span> : <span className="badge badge-neutral text-[10px]">No portal</span>}
            </div>
            {student.userId ? (
              <>
                <p className="text-xs text-[var(--color-ink-secondary)] mb-3">
                  Student/Parent can login at <span className="font-mono font-600">/login</span> using portal email. Owner can reset password here.
                </p>
                <Button variant="secondary" size="sm" icon={<PiLock size={13} />} onClick={() => { setResetPassword(""); setResetError(null); setShowResetModal(true); }}>
                  Reset Portal Password
                </Button>
              </>
            ) : (
              <p className="text-xs text-[var(--color-ink-muted)]">No portal account yet. Create via Enroll form with &quot;Create Student Login&quot;.</p>
            )}
          </div>
        </div>
      )}

      {activeTab === "Academics" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8 text-center">
          <p className="font-heading font-600 text-sm text-[var(--color-ink)] mb-1">Academic Evaluations & Tests</p>
          <p className="text-xs text-[var(--color-ink-muted)] mb-3">View and schedule periodic tests from the Tests & Results section.</p>
          <Link href="/exams">
            <Button variant="secondary" size="sm">Go to Tests & Results</Button>
          </Link>
        </div>
      )}

      {activeTab === "Attendance" && (
        <div className="space-y-4">
          {attLoading ? (
            <div className="animate-pulse rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-surface)] py-16 text-center text-sm text-[var(--color-ink-muted)]">Loading attendance history...</div>
          ) : attendanceData ? (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {[
                  { label: "Attendance", value: `${attendanceData.percentage}%`, color: "#1E40AF" },
                  { label: "Classes", value: attendanceData.totalDays, color: "var(--color-ink)" },
                  { label: "Present", value: attendanceData.presentDays + (attendanceData.lateDays || 0), color: "#168A55" },
                  { label: "Absent", value: attendanceData.absentDays, color: "#75808D" },
                  { label: "Leave", value: attendanceData.leaveDays || 0, color: "#D9762D" },
                ].map((stat) => <div key={stat.label} className="rounded-xl border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-2.5 shadow-sm"><span className="block text-[9px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">{stat.label}</span><span className="mt-1 block font-mono text-lg font-bold" style={{ color: stat.color }}>{stat.value}</span></div>)}
              </div>
              <ContributionCalendar month={attendanceMonth} entries={attendanceCalendar} selectedDate={attendanceSelectedDate} onSelectDate={setAttendanceSelectedDate} onMonthChange={(nextMonth) => { setAttendanceMonth(nextMonth); setAttendanceSelectedDate(`${nextMonth}-01`); }} />
              <section aria-live="polite" className="overflow-hidden rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-surface)] shadow-sm">
                <div className="border-b border-[var(--color-hairline)] px-4 py-3"><h4 className="text-sm font-semibold text-[var(--color-ink)]">{new Date(`${attendanceSelectedDate}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h4><p className="text-xs text-[var(--color-ink-muted)]">{selectedAttendance.length ? `${selectedAttendance.length} class record${selectedAttendance.length === 1 ? "" : "s"}` : "No class recorded on this day"}</p></div>
                {!selectedAttendance.length ? <p className="px-4 py-5 text-sm text-[var(--color-ink-muted)]">No attendance record for this date.</p> : <div className="divide-y divide-[var(--color-hairline)]">{selectedAttendance.map((item, index) => {
                  const tone = item.status === "holiday" ? "#5868CF" : item.status === "present" ? "#168A55" : item.status === "absent" ? "#75808D" : item.status === "late" || item.status === "excused" ? "#D9762D" : "#1685A8";
                  return <div key={`${item.batchId || item.date}-${index}`} className="flex items-start justify-between gap-3 px-4 py-3"><div><p className="text-sm font-semibold text-[var(--color-ink)]">{item.batchName || "Class"}</p><p className="text-xs text-[var(--color-ink-muted)]">{[item.course, item.subject].filter(Boolean).join(" · ")}</p>{(item.remarks || item.holidayName) && <p className="mt-1 text-xs text-[var(--color-ink-secondary)]">{item.holidayName || item.remarks}</p>}</div><span className="shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase" style={{ color: tone, borderColor: `${tone}40`, backgroundColor: `${tone}12` }}>{item.status === "excused" ? "Leave" : item.status}</span></div>;
                })}</div>}
              </section>
            </>
          ) : (
            <div className="rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-surface)] py-8 text-center text-sm text-[var(--color-ink-muted)]">
              No attendance records logged yet for this student.
            </div>
          )}
        </div>
      )}

      {activeTab === "Fees" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5">
          {feeLoading ? (
            <div className="py-12 text-center text-xs text-[var(--color-ink-muted)]">Loading fee ledger...</div>
          ) : studentFee ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 bg-[var(--color-canvas)] rounded-[var(--radius-sm)] border border-[var(--color-hairline)]">
                  <span className="text-[10px] font-heading font-600 uppercase text-[var(--color-ink-muted)] block">Net Fee</span>
                  <span className="font-mono font-700 text-lg text-[var(--color-ink)]">₹{studentFee.netPayable?.toLocaleString("en-IN")}</span>
                </div>
                <div className="p-3 bg-[var(--color-canvas)] rounded-[var(--radius-sm)] border border-[var(--color-hairline)]">
                  <span className="text-[10px] font-heading font-600 uppercase text-[var(--color-ink-muted)] block">Total Paid</span>
                  <span className="font-mono font-700 text-lg text-[var(--color-success)]">₹{studentFee.paidAmount?.toLocaleString("en-IN")}</span>
                </div>
                <div className="p-3 bg-[var(--color-canvas)] rounded-[var(--radius-sm)] border border-[var(--color-hairline)]">
                  <span className="text-[10px] font-heading font-600 uppercase text-[var(--color-ink-muted)] block">Outstanding Due</span>
                  <span className="font-mono font-700 text-lg text-[var(--color-danger)]">₹{studentFee.dueAmount?.toLocaleString("en-IN")}</span>
                </div>
              </div>

              <div>
                <h4 className="font-heading font-600 text-xs uppercase tracking-wider text-[var(--color-ink-muted)] mb-2">Payment Receipts</h4>
                {studentFee.payments?.length === 0 ? (
                  <p className="text-xs text-[var(--color-ink-muted)] py-4 text-center">No payments recorded yet.</p>
                ) : (
                  <div className="divide-y divide-[var(--color-hairline)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] overflow-hidden text-xs">
                    {studentFee.payments.map((p: any) => (
                      <div key={p.id || p.receiptNumber} className="flex justify-between items-center p-3 bg-[var(--color-surface)]">
                        <div>
                          <p className="font-mono font-600 text-[var(--color-gold-text)]">{p.receiptNumber}</p>
                          <p className="text-[10px] text-[var(--color-ink-muted)]">{new Date(p.paidDate).toLocaleDateString("en-IN")} • Mode: {p.paymentMode?.toUpperCase()}</p>
                        </div>
                        <span className="font-mono font-700 text-sm text-[var(--color-success)]">
                          ₹{p.amount?.toLocaleString("en-IN")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="py-8 text-center">
              <p className="text-xs text-[var(--color-ink-muted)] mb-3">No fee plan has been assigned to this student yet.</p>
              <Link href="/fees">
                <Button variant="primary" size="sm">Go to Fees to Assign Plan</Button>
              </Link>
            </div>
          )}
        </div>
      )}

      {activeTab === "Documents" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5 space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-[var(--color-hairline)]">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-heading font-700 text-sm text-[var(--color-ink)]">Student Documents Repository</h3>
                <span className="badge badge-gold text-[10px] font-mono">
                  {student.documents?.length || 0} Files
                </span>
              </div>
              <p className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">
                Aadhaar card, national identity, marksheets, and official certificates
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              icon={<PiPlus size={14} />}
              onClick={() => {
                setUploadDocTitle("");
                setUploadDocType("marksheet");
                setUploadDocFile(null);
                setShowUploadDocModal(true);
              }}
            >
              Upload Document
            </Button>
          </div>

          {/* Document list */}
          {(!student.documents || student.documents.length === 0) ? (
            <div className="py-12 text-center">
              <div className="w-12 h-12 rounded-full bg-[rgba(182,134,60,0.08)] border border-[rgba(182,134,60,0.2)] flex items-center justify-center mx-auto mb-3 text-[var(--color-gold-text)]">
                <PiFileText size={24} />
              </div>
              <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No documents uploaded yet</p>
              <p className="text-xs text-[var(--color-ink-muted)] mt-1 mb-4 max-w-sm mx-auto">
                Upload student identity proofs, marksheet copies, or guardian documents for records.
              </p>
              <Button
                variant="primary"
                size="sm"
                icon={<PiUploadSimple size={14} />}
                onClick={() => {
                  setUploadDocTitle("");
                  setUploadDocType("marksheet");
                  setUploadDocFile(null);
                  setShowUploadDocModal(true);
                }}
              >
                Upload First Document
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {student.documents.map((doc) => {
                const docUrl = getDocumentUrl(doc as StudentDoc & Record<string, unknown>);
                const docTitle = getDocumentTitle(doc as StudentDoc & Record<string, unknown>);
                const isPdf = docUrl.toLowerCase().includes(".pdf") || docUrl.startsWith("data:application/pdf") || docTitle.toLowerCase().endsWith(".pdf");
                const docTypeStr = ((doc as any).fileType || doc.type || "other").replace("_", " ");
                return (
                  <div
                    key={doc.id}
                    className="p-3.5 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-canvas)] hover:border-[var(--color-gold)] transition-all flex flex-col justify-between group"
                  >
                    <div>
                      {/* Document thumbnail / preview */}
                      <div className="w-full h-32 rounded-lg bg-[var(--color-surface)] border border-[var(--color-hairline)] mb-3 overflow-hidden flex items-center justify-center relative">
                        {!isPdf && docUrl ? (
                          <img
                            src={docUrl}
                            alt={docTitle}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-1.5 text-[var(--color-danger)]">
                            <PiFilePdf size={36} />
                            <span className="text-[10px] font-mono uppercase font-600">PDF Document</span>
                          </div>
                        )}
                        <span className="absolute top-2 right-2 badge text-[9px] uppercase font-mono bg-white/90 backdrop-blur-xs">
                          {docTypeStr}
                        </span>
                      </div>

                      <h4 className="font-heading font-700 text-xs text-[var(--color-ink)] truncate" title={docTitle}>
                        {docTitle}
                      </h4>
                      <p className="text-[10px] text-[var(--color-ink-muted)] mt-0.5 font-mono">
                        {new Date(doc.uploadedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                        {doc.fileSize ? ` • ${doc.fileSize}` : ""}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 pt-3 mt-3 border-t border-[var(--color-hairline)]">
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(doc)}
                        className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] hover:bg-[var(--color-canvas)] text-xs font-heading font-600 text-[var(--color-ink)] transition-colors"
                      >
                        <PiEye size={13} /> View
                      </button>
                      <a
                        href={docUrl}
                        download={docTitle}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] hover:bg-[var(--color-canvas)] text-[var(--color-ink-secondary)] transition-colors"
                        title="Download"
                      >
                        <PiDownloadSimple size={14} />
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirm(`Delete ${doc.name}?`)) return;
                          const nextDocs = (student.documents || []).filter((d) => d.id !== doc.id);
                          try {
                            const res = await fetch(`/api/students/${student.id}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ documents: nextDocs }),
                            });
                            if (res.ok) {
                              setStudent((prev) => (prev ? { ...prev, documents: nextDocs } : null));
                              setSaved(true);
                              setTimeout(() => setSaved(false), 2500);
                            }
                          } catch {
                            // silent
                          }
                        }}
                        className="p-1.5 rounded-lg border border-[rgba(179,67,45,0.2)] bg-[rgba(179,67,45,0.05)] text-[var(--color-danger)] hover:bg-[rgba(179,67,45,0.12)] transition-colors"
                        title="Delete document"
                      >
                        <PiTrash size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Document Upload Modal ── */}
      <AnimatePresence>
        {showUploadDocModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0" onClick={() => setShowUploadDocModal(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full sm:w-[460px] bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-hairline)]">
                <h3 className="font-heading font-700 text-sm text-[var(--color-ink)]">Upload Student Document</h3>
                <button onClick={() => setShowUploadDocModal(false)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
                  <PiX size={18} />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">
                    Document Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Class 10th Marksheet, Aadhaar Card"
                    value={uploadDocTitle}
                    onChange={(e) => setUploadDocTitle(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-gold)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">
                    Category *
                  </label>
                  <select
                    value={uploadDocType}
                    onChange={(e) => setUploadDocType(e.target.value)}
                    className="w-full h-9 px-3 text-xs rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink)] focus:outline-none"
                  >
                    <option value="marksheet">Marksheet / Academic</option>
                    <option value="aadhaar_student">Student Aadhaar / National ID</option>
                    <option value="aadhaar_guardian">Parent / Guardian ID</option>
                    <option value="certificate">Transfer / School Certificate</option>
                    <option value="other">Other Document</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">
                    Select File (JPG, PNG or PDF) *
                  </label>
                  <div className="p-4 rounded-xl border-2 border-dashed border-[var(--color-hairline-strong)] text-center bg-[var(--color-canvas)]">
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      id="file-input-doc"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setUploadDocFile(f);
                          if (!uploadDocTitle) {
                            setUploadDocTitle(f.name.replace(/\.[^/.]+$/, ""));
                          }
                        }
                      }}
                    />
                    <label htmlFor="file-input-doc" className="cursor-pointer">
                      <PiUploadSimple size={24} className="mx-auto text-[var(--color-gold-text)] mb-1" />
                      {uploadDocFile ? (
                        <p className="text-xs font-mono font-600 text-[var(--color-success)] truncate max-w-xs mx-auto">
                          {uploadDocFile.name} ({Math.round(uploadDocFile.size / 1024)} KB)
                        </p>
                      ) : (
                        <>
                          <p className="text-xs font-heading font-600 text-[var(--color-ink)]">Click to choose document</p>
                          <p className="text-[10px] text-[var(--color-ink-muted)] mt-0.5">Images or PDF up to 10MB</p>
                        </>
                      )}
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[var(--color-hairline)]">
                <Button
                  variant="primary"
                  size="sm"
                  className="flex-1"
                  disabled={!uploadDocFile || !uploadDocTitle.trim() || docUploadSaving}
                  onClick={async () => {
                    if (!uploadDocFile || !uploadDocTitle.trim()) return;
                    setDocUploadSaving(true);
                    try {
                      const dataUrl = await fileToDataUrl(uploadDocFile, 1200, 0.85);
                      const sizeKb = Math.round(uploadDocFile.size / 1024) + " KB";
                      const newDoc: StudentDoc = {
                        id: "doc_" + Date.now(),
                        name: uploadDocTitle.trim(),
                        type: uploadDocType,
                        fileUrl: dataUrl,
                        fileSize: sizeKb,
                        uploadedAt: new Date().toISOString(),
                      };
                      const nextDocs = [...(student.documents || []), newDoc];
                      const res = await fetch(`/api/students/${student.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ documents: nextDocs }),
                      });
                      if (res.ok) {
                        setStudent((prev) => (prev ? { ...prev, documents: nextDocs } : null));
                        setShowUploadDocModal(false);
                        setSaved(true);
                        setTimeout(() => setSaved(false), 2500);
                      }
                    } catch {
                      // silent
                    } finally {
                      setDocUploadSaving(false);
                    }
                  }}
                >
                  {docUploadSaving ? "Uploading..." : "Save Document"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setShowUploadDocModal(false)}>
                  Cancel
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Document Full Preview Lightbox ── */}
      <AnimatePresence>
        {previewDoc && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0" onClick={() => setPreviewDoc(null)} />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 max-w-3xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col">
              {(() => {
                const previewUrl = getDocumentUrl(previewDoc as StudentDoc & Record<string, unknown>);
                const previewTitle = getDocumentTitle(previewDoc as StudentDoc & Record<string, unknown>);
                const isPreviewPdf =
                  previewUrl.toLowerCase().includes(".pdf") ||
                  previewUrl.startsWith("data:application/pdf") ||
                  previewTitle.toLowerCase().endsWith(".pdf");
                return (
                  <>
                    <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--color-hairline)] bg-[var(--color-canvas)]">
                      <div>
                        <h3 className="font-heading font-700 text-sm text-[var(--color-ink)]">{previewTitle}</h3>
                        <p className="text-[10px] font-mono text-[var(--color-ink-muted)]">
                          {(previewDoc.type || "Document").replace("_", " ").toUpperCase()} • {previewDoc.fileSize || ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={previewUrl}
                          download={previewTitle}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 rounded-lg bg-white border border-[var(--color-hairline)] text-xs font-heading font-600 text-[var(--color-ink)] hover:bg-[var(--color-canvas)] flex items-center gap-1"
                        >
                          <PiDownloadSimple size={14} /> Download
                        </a>
                        <button onClick={() => setPreviewDoc(null)} className="p-2 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
                          <PiX size={18} />
                        </button>
                      </div>
                    </div>
                    <div className="p-4 overflow-y-auto flex-1 flex items-center justify-center bg-black/5">
                      {isPreviewPdf ? (
                        <iframe src={previewUrl} className="w-full h-[65vh] rounded-lg border" title={previewTitle} />
                      ) : (
                        <img src={previewUrl} alt={previewTitle} className="max-h-[65vh] object-contain rounded-lg shadow-md" />
                      )}
                    </div>
                  </>
                );
              })()}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Reset Password Modal - Owner */}
      <AnimatePresence>
        {showResetModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0" onClick={() => setShowResetModal(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="relative z-10 w-full sm:w-[420px] bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-hairline)]">
                <h3 className="font-heading font-700 text-sm text-[var(--color-ink)] flex items-center gap-2"><PiKey size={15} className="text-[var(--color-gold-text)]" /> Reset Portal Password</h3>
                <button onClick={() => setShowResetModal(false)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"><PiX size={16} /></button>
              </div>
              <p className="text-xs text-[var(--color-ink-secondary)]">Student will login with this new password at <span className="font-mono font-600">/login</span>.</p>
              {resetError && <div className="bg-[rgba(179,67,45,0.08)] border border-[rgba(179,67,45,0.25)] rounded-lg px-3 py-2 text-xs text-[var(--color-danger)]">{resetError}</div>}
              {resetSuccess && <div className="bg-[rgba(31,111,84,0.08)] border border-[rgba(31,111,84,0.25)] rounded-lg px-3 py-2 text-xs text-[var(--color-success)] flex items-center gap-2"><PiCheckCircle size={14} /> Password reset successfully!</div>}
              <div>
                <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">New Password *</label>
                <div className="relative">
                  <input type={showResetPass ? "text" : "password"} value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} placeholder="Min 8 characters" className="w-full h-10 px-3 pr-10 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-lg focus:outline-none focus:border-[var(--color-gold)]" />
                  <button type="button" onClick={() => setShowResetPass(!showResetPass)} className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">{showResetPass ? <PiEye size={16} /> : <PiEye size={16} />}</button>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <Button variant="primary" size="sm" className="flex-1" disabled={resetSaving || resetPassword.length < 8} onClick={async () => {
                  setResetError(null);
                  if (resetPassword.length < 8) { setResetError("Password must be at least 8 characters."); return; }
                  setResetSaving(true);
                  try {
                    const res = await fetch(`/api/students/${student.id}/reset-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ newPassword: resetPassword }) });
                    const json = await res.json();
                    if (!res.ok || !json.success) { setResetError(json.error?.message || "Failed to reset."); return; }
                    setResetSuccess(true);
                    setTimeout(() => { setShowResetModal(false); setResetSuccess(false); }, 1200);
                  } catch { setResetError("Network error."); } finally { setResetSaving(false); }
                }}>{resetSaving ? "Resetting..." : "Reset Password"}</Button>
                <Button variant="ghost" size="sm" onClick={() => setShowResetModal(false)}>Cancel</Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete confirmation */}
      <AnimatePresence>
        {deleteOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0" onClick={() => setDeleteOpen(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full sm:w-[400px] bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] p-5 shadow-2xl">
              <h3 className="font-heading font-700 text-base text-[var(--color-ink)] mb-2">Delete Student?</h3>
              <p className="text-sm text-[var(--color-ink-secondary)] mb-4">
                Are you sure you want to delete <strong>{student.fullName}</strong>? This action cannot be undone.
              </p>
              <div className="flex items-center gap-2">
                <Button variant="primary" size="sm" className="flex-1 bg-[var(--color-danger)]" onClick={handleDelete} disabled={deleting}>
                  {deleting ? "Deleting…" : "Delete"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleteOpen(false)}>Cancel</Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Batch Transfer Modal */}
      <AnimatePresence>
        {showTransferModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0" onClick={() => setShowTransferModal(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full sm:w-[440px] bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-hairline)]">
                <h3 className="font-heading font-700 text-sm text-[var(--color-ink)] flex items-center gap-2">
                  <PiArrowsClockwise size={15} className="text-[var(--color-primary)]" /> Transfer to Another Batch
                </h3>
                <button onClick={() => setShowTransferModal(false)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"><PiX size={16} /></button>
              </div>
              {transferError && <div className="bg-[rgba(179,67,45,0.08)] border border-[rgba(179,67,45,0.25)] rounded-lg px-3 py-2 text-xs text-[var(--color-danger)]">{transferError}</div>}
              <div>
                <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">Select Target Batch *</label>
                <select value={transferBatchId} onChange={(e) => setTransferBatchId(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-lg focus:outline-none focus:border-[var(--color-gold)]">
                  <option value="">Choose a batch...</option>
                  {availableBatches.map((b: any) => (
                    <option key={b.id} value={b.id}>{b.name} — {b.course} ({b.studentCount || 0}/{b.maxCapacity})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">Reason (optional)</label>
                <input type="text" value={transferReason} onChange={(e) => setTransferReason(e.target.value)} placeholder="e.g. Schedule conflict"
                  className="w-full h-10 px-3 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-lg focus:outline-none focus:border-[var(--color-gold)]" />
              </div>
              <div className="flex items-center gap-2 pt-2">
                <Button variant="primary" size="sm" className="flex-1" disabled={transferSaving || !transferBatchId} onClick={handleTransfer}>
                  {transferSaving ? "Transferring..." : "Transfer Student"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setShowTransferModal(false)}>Cancel</Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Dropout Modal */}
      <AnimatePresence>
        {showDropoutModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0" onClick={() => setShowDropoutModal(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full sm:w-[440px] bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-hairline)]">
                <h3 className="font-heading font-700 text-sm text-[var(--color-ink)] flex items-center gap-2">
                  <PiWarning size={15} className="text-[var(--color-danger)]" /> Mark as Dropout
                </h3>
                <button onClick={() => setShowDropoutModal(false)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"><PiX size={16} /></button>
              </div>
              <p className="text-xs text-[var(--color-ink-secondary)]">
                This will remove <strong>{student.fullName}</strong> from all enrolled batches and mark them as dropped.
              </p>
              <div>
                <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">Reason *</label>
                <select value={dropoutReason} onChange={(e) => setDropoutReason(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-lg focus:outline-none focus:border-[var(--color-gold)]">
                  <option value="">Select reason...</option>
                  <option value="financial">Financial issues</option>
                  <option value="relocation">Relocation</option>
                  <option value="health">Health issues</option>
                  <option value="dissatisfaction">Dissatisfaction</option>
                  <option value=" schedule">Schedule conflict</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">Notes (optional)</label>
                <textarea value={dropoutNotes} onChange={(e) => setDropoutNotes(e.target.value)} rows={3} placeholder="Additional details..."
                  className="w-full px-3 py-2 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-lg focus:outline-none focus:border-[var(--color-gold)] resize-none" />
              </div>
              <div className="flex items-center gap-2 pt-2">
                <Button variant="primary" size="sm" className="flex-1 bg-[var(--color-danger)]" disabled={dropoutSaving || !dropoutReason} onClick={handleDropout}>
                  {dropoutSaving ? "Processing..." : "Mark as Dropout"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setShowDropoutModal(false)}>Cancel</Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Rejoin Modal */}
      <AnimatePresence>
        {showRejoinModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0" onClick={() => setShowRejoinModal(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full sm:w-[440px] bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-hairline)]">
                <h3 className="font-heading font-700 text-sm text-[var(--color-ink)] flex items-center gap-2">
                  <PiCheckCircle size={15} className="text-[var(--color-success)]" /> Reactivate Student
                </h3>
                <button onClick={() => setShowRejoinModal(false)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"><PiX size={16} /></button>
              </div>
              <p className="text-xs text-[var(--color-ink-secondary)]">
                Reactivate <strong>{student.fullName}</strong>. Optionally assign them to a batch.
              </p>
              <div>
                <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">Assign to Batch (optional)</label>
                <select value={rejoinBatchId} onChange={(e) => setRejoinBatchId(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-lg focus:outline-none focus:border-[var(--color-gold)]">
                  <option value="">No batch (reactivate only)</option>
                  {availableBatches.map((b: any) => (
                    <option key={b.id} value={b.id}>{b.name} — {b.course} ({b.studentCount || 0}/{b.maxCapacity})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">Notes (optional)</label>
                <input type="text" value={rejoinNotes} onChange={(e) => setRejoinNotes(e.target.value)} placeholder="e.g. Re-enrolled after discussion"
                  className="w-full h-10 px-3 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-lg focus:outline-none focus:border-[var(--color-gold)]" />
              </div>
              <div className="flex items-center gap-2 pt-2">
                <Button variant="primary" size="sm" className="flex-1 bg-[var(--color-success)]" disabled={rejoinSaving} onClick={handleRejoin}>
                  {rejoinSaving ? "Processing..." : "Reactivate Student"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setShowRejoinModal(false)}>Cancel</Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ID Card Modal */}
      <AnimatePresence>
        {showIdCard && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0" onClick={() => setShowIdCard(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full sm:w-[380px] bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] shadow-2xl overflow-hidden">
              {idCardLoading ? (
                <div className="flex items-center justify-center h-64">
                  <div className="w-6 h-6 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
                </div>
              ) : idCardData ? (
                <div id="id-card-content" className="p-6">
                  <div className="border-2 border-[var(--color-primary)] rounded-xl overflow-hidden">
                    {/* Header */}
                    <div className="bg-[var(--color-primary)] text-white text-center py-3 px-4">
                      {idCardData.institute?.logoUrl && (
                        <img src={idCardData.institute.logoUrl} alt="Logo" className="h-10 mx-auto mb-1" />
                      )}
                      <h3 className="font-heading font-700 text-sm">{idCardData.institute?.name}</h3>
                      <p className="text-[10px] opacity-80">{idCardData.institute?.address}</p>
                    </div>
                    {/* Photo + Info */}
                    <div className="p-4 text-center">
                      {idCardData.student?.photoUrl && (
                        <img src={idCardData.student.photoUrl} alt="Photo"
                          className="w-20 h-20 rounded-full mx-auto border-2 border-[var(--color-primary)] object-cover" />
                      )}
                      <h4 className="font-heading font-700 text-base mt-2 text-[var(--color-ink)]">
                        {idCardData.student?.firstName} {idCardData.student?.lastName}
                      </h4>
                      <p className="font-mono text-xs text-[var(--color-primary)] font-600">{idCardData.student?.admissionNumber}</p>
                      <div className="mt-3 space-y-1 text-left text-xs text-[var(--color-ink-secondary)]">
                        <p><span className="font-600 text-[var(--color-ink)]">Phone:</span> {idCardData.student?.phone}</p>
                        {idCardData.student?.dateOfBirth && <p><span className="font-600 text-[var(--color-ink)]">DOB:</span> {new Date(idCardData.student.dateOfBirth).toLocaleDateString("en-IN")}</p>}
                        {idCardData.batches?.length > 0 && (
                          <p><span className="font-600 text-[var(--color-ink)]">Batch:</span> {idCardData.batches.map((b: any) => b.name).join(", ")}</p>
                        )}
                      </div>
                    </div>
                    {/* Footer */}
                    <div className="bg-[var(--color-surface)] border-t border-[var(--color-hairline)] px-4 py-2 flex justify-between text-[10px] text-[var(--color-ink-muted)]">
                      <span>Emergency: {idCardData.student?.guardianPhone || "N/A"}</span>
                      <span>{idCardData.institute?.phone}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-4">
                    <Button variant="primary" size="sm" className="flex-1" onClick={() => window.print()}>Print ID Card</Button>
                    <Button variant="ghost" size="sm" onClick={() => setShowIdCard(false)}>Close</Button>
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center text-sm text-[var(--color-ink-muted)]">No data available.</div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
