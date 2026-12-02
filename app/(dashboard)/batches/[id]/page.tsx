"use client";
import React, { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { cn, getAvatarUrl } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  PiArrowLeft, PiUsers, PiChalkboardTeacher, PiClock,
  PiCalendarBlank, PiPencilSimple, PiFloppyDisk,
  PiX, PiCheck, PiPlus, PiTrash, PiMagnifyingGlass,
} from "react-icons/pi";

interface EnrolledStudent {
  id: string;
  name: string;
  phone: string;
  admissionNumber: string;
  photoUrl?: string | null;
}

interface BatchDetail {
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
  students: EnrolledStudent[];
  createdAt: string;
}

interface AvailableStudent {
  id: string;
  fullName: string;
  phone: string;
  admissionNumber: string;
  stream: string | null;
}

const TABS = ["Roster", "Schedule & Details", "Faculty & Room"];

export default function BatchDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [batch, setBatch] = useState<BatchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("Roster");
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  // Edit form state
  const [form, setForm] = useState<Partial<BatchDetail>>({});

  // Add student modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [allStudents, setAllStudents] = useState<AvailableStudent[]>([]);
  const [searchingStudents, setSearchingStudents] = useState(false);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);

  const fetchBatch = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/batches/${id}`);
      const json = await res.json();
      if (json.success) {
        setBatch(json.data);
        setForm(json.data);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchBatch();
  }, [fetchBatch]);

  // Search students to add
  useEffect(() => {
    if (!showAddModal) return;
    const t = setTimeout(async () => {
      setSearchingStudents(true);
      try {
        const q = studentSearch ? `?search=${encodeURIComponent(studentSearch)}&limit=20` : "?limit=20";
        const res = await fetch(`/api/students${q}`);
        const json = await res.json();
        if (json.success) {
          setAllStudents(json.data.data || []);
        }
      } catch {
        // silent
      } finally {
        setSearchingStudents(false);
      }
    }, studentSearch ? 300 : 0);
    return () => clearTimeout(t);
  }, [showAddModal, studentSearch]);

  async function handleSave() {
    if (!id) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/batches/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (json.success) {
        setBatch(json.data);
        setEditing(false);
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }
    } catch {
      // silent
    } finally {
      setSaving(false);
    }
  }

  async function handleEnroll(studentId: string) {
    if (!id) return;
    setEnrollingId(studentId);
    try {
      const res = await fetch(`/api/batches/${id}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentIds: [studentId] }),
      });
      const json = await res.json();
      if (json.success) {
        fetchBatch();
      }
    } catch {
      // silent
    } finally {
      setEnrollingId(null);
    }
  }

  async function handleRemoveStudent(studentId: string) {
    if (!id) return;
    if (!confirm("Are you sure you want to remove this student from this batch?")) return;
    try {
      const res = await fetch(`/api/batches/${id}/students?studentId=${studentId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.success) {
        fetchBatch();
      }
    } catch {
      // silent
    }
  }

  async function handleDeleteBatch() {
    if (!id) return;
    if (!confirm("Are you sure you want to delete this batch? This action cannot be undone.")) return;
    try {
      const res = await fetch(`/api/batches/${id}`, { method: "DELETE" });
      if (res.ok) {
        router.push("/batches");
      }
    } catch {
      // silent
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
      </div>
    );
  }

  if (!batch) {
    return (
      <div className="text-center py-20">
        <p className="text-sm text-[var(--color-danger)] mb-3">Batch not found.</p>
        <Link href="/batches">
          <Button variant="secondary" size="sm">Back to Batches</Button>
        </Link>
      </div>
    );
  }

  const enrolledCount = batch.students?.length || 0;
  const capacity = batch.maxCapacity || 40;
  const fillPct = Math.min(100, Math.round((enrolledCount / capacity) * 100));
  const fillColor = fillPct >= 90 ? "var(--color-danger)" : fillPct >= 75 ? "var(--color-gold)" : "var(--color-success)";

  const enrolledIds = new Set((batch.students || []).map(s => s.id));

  return (
    <div className="max-w-[1200px] mx-auto">
      {/* Back */}
      <Link
        href="/batches"
        className="inline-flex items-center gap-1.5 text-sm text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] mb-4 transition-colors font-heading font-500"
      >
        <PiArrowLeft size={14} /> Back to Batches
      </Link>

      {/* Save feedback */}
      {saved && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-sm)] bg-[var(--color-success)] text-white font-heading font-600 text-sm shadow-float">
          <PiCheck size={15} /> Batch updated successfully
        </div>
      )}

      {/* Batch Header */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 sm:p-5 mb-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="badge badge-neutral text-xs font-mono">{batch.code || batch.course}</span>
              <span className={cn(
                "badge text-xs",
                batch.status === "active" ? "badge-success" : "badge-neutral"
              )}>
                {batch.status}
              </span>
            </div>

            {editing ? (
              <div className="space-y-2 max-w-md my-2">
                <Input
                  value={form.name || ""}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Batch Name"
                />
                <Input
                  value={form.timing || ""}
                  onChange={(e) => setForm({ ...form, timing: e.target.value })}
                  placeholder="Timing e.g. 04:00 PM - 06:30 PM"
                />
              </div>
            ) : (
              <div>
                <h2 className="font-heading font-700 text-xl text-[var(--color-ink)]">{batch.name}</h2>
                <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                  {batch.course} {batch.stream ? `• ${batch.stream}` : ""} {batch.subject ? `• ${batch.subject}` : ""}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 mt-3 text-xs text-[var(--color-ink-secondary)]">
              {batch.timing && (
                <span className="flex items-center gap-1 font-mono">
                  <PiClock size={13} className="text-[var(--color-ink-muted)]" /> {batch.timing}
                </span>
              )}
              {batch.roomNumber && (
                <span className="flex items-center gap-1 font-mono">
                  Room: {batch.roomNumber}
                </span>
              )}
              {batch.facultyName && (
                <span className="flex items-center gap-1">
                  <PiChalkboardTeacher size={13} className="text-[var(--color-ink-muted)]" /> {batch.facultyName}
                </span>
              )}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {!editing ? (
              <>
                <Button variant="secondary" size="sm" icon={<PiPencilSimple size={14} />} onClick={() => setEditing(true)}>
                  Edit
                </Button>
                <Button variant="ghost" size="sm" className="text-[var(--color-danger)]" icon={<PiTrash size={14} />} onClick={handleDeleteBatch}>
                  Delete
                </Button>
              </>
            ) : (
              <>
                <Button variant="primary" size="sm" icon={<PiFloppyDisk size={14} />} onClick={handleSave} disabled={saving}>
                  {saving ? "Saving..." : "Save"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => { setForm(batch); setEditing(false); }}>
                  Cancel
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Capacity Bar */}
        <div className="mt-4 pt-4 border-t border-[var(--color-hairline)]">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-[var(--color-ink-muted)]">Enrolled Capacity</span>
            <span className="font-mono font-600 text-[var(--color-ink)]">{enrolledCount} / {capacity} ({fillPct}%)</span>
          </div>
          <div className="w-full h-2 bg-[var(--color-canvas)] rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all" style={{ width: `${fillPct}%`, backgroundColor: fillColor }} />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 mb-4 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-1">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              "px-3 py-1.5 rounded-[var(--radius-sm)] font-heading font-600 text-xs transition-all duration-150",
              activeTab === tab ? "bg-[var(--color-ink)] text-white" : "text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]"
            )}
          >
            {tab} {tab === "Roster" && `(${enrolledCount})`}
          </button>
        ))}
      </div>

      {/* Roster Tab */}
      {activeTab === "Roster" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden p-4">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-heading font-700 text-sm text-[var(--color-ink)]">Enrolled Students</h3>
              <p className="text-xs text-[var(--color-ink-muted)]">Students assigned to this batch</p>
            </div>
            <Button
              variant="primary"
              size="sm"
              icon={<PiPlus size={14} />}
              onClick={() => { setShowAddModal(true); setStudentSearch(""); }}
            >
              Add Student
            </Button>
          </div>

          {enrolledCount === 0 ? (
            <div className="text-center py-12 text-[var(--color-ink-muted)] text-sm">
              No students enrolled in this batch yet. Click &quot;Add Student&quot; to enroll.
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-hairline)]">
              {(batch.students || []).map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={s.photoUrl || getAvatarUrl(s.name)}
                      alt={s.name}
                      className="w-8 h-8 rounded-full object-cover bg-[var(--color-canvas)]"
                    />
                    <div>
                      <Link href={`/students/${s.id}`} className="font-body font-500 text-sm text-[var(--color-ink)] hover:underline">
                        {s.name}
                      </Link>
                      <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">
                        {s.admissionNumber} {s.phone ? `• ${s.phone}` : ""}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-[var(--color-danger)] hover:bg-[rgba(179,67,45,0.08)]"
                    onClick={() => handleRemoveStudent(s.id)}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Schedule & Details Tab */}
      {activeTab === "Schedule & Details" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5 space-y-3">
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <span className="font-heading font-600 text-[var(--color-ink-muted)] uppercase tracking-wider block mb-1">Batch Code</span>
              <span className="font-mono text-sm text-[var(--color-ink)]">{batch.code || "—"}</span>
            </div>
            <div>
              <span className="font-heading font-600 text-[var(--color-ink-muted)] uppercase tracking-wider block mb-1">Target Course</span>
              <span className="text-sm text-[var(--color-ink)]">{batch.course}</span>
            </div>
            <div>
              <span className="font-heading font-600 text-[var(--color-ink-muted)] uppercase tracking-wider block mb-1">Class Schedule Timing</span>
              <span className="font-mono text-sm text-[var(--color-ink)]">{batch.timing || "—"}</span>
            </div>
            <div>
              <span className="font-heading font-600 text-[var(--color-ink-muted)] uppercase tracking-wider block mb-1">Active Days</span>
              <span className="text-sm text-[var(--color-ink)]">{batch.daysOfWeek?.join(", ") || "—"}</span>
            </div>
            <div>
              <span className="font-heading font-600 text-[var(--color-ink-muted)] uppercase tracking-wider block mb-1">Max Seat Capacity</span>
              <span className="font-mono text-sm text-[var(--color-ink)]">{batch.maxCapacity} seats</span>
            </div>
            <div>
              <span className="font-heading font-600 text-[var(--color-ink-muted)] uppercase tracking-wider block mb-1">Room Assignment</span>
              <span className="text-sm text-[var(--color-ink)]">{batch.roomNumber || "Not assigned"}</span>
            </div>
          </div>
        </div>
      )}

      {/* Faculty & Room Tab */}
      {activeTab === "Faculty & Room" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5">
          <h4 className="font-heading font-600 text-sm text-[var(--color-ink)] mb-2">Assigned Faculty</h4>
          {batch.facultyName ? (
            <div className="flex items-center gap-3 p-3 bg-[var(--color-canvas)] rounded-[var(--radius-sm)] border border-[var(--color-hairline)]">
              <div className="w-9 h-9 rounded-full bg-[var(--color-gold-light)] flex items-center justify-center text-[var(--color-gold-text)] font-heading font-700">
                {batch.facultyName[0]}
              </div>
              <div>
                <p className="font-heading font-600 text-sm text-[var(--color-ink)]">{batch.facultyName}</p>
                <p className="text-xs text-[var(--color-ink-muted)]">Head Faculty • {batch.subject || "All Subjects"}</p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--color-ink-muted)]">No faculty assigned yet. You can assign faculty in Edit mode.</p>
          )}
        </div>
      )}

      {/* Add Student Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs">
          <div className="fixed inset-0" onClick={() => setShowAddModal(false)} />
          <div className="relative z-10 bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] w-full max-w-[520px] shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-hairline)]">
              <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">Enroll Student in Batch</h3>
              <button onClick={() => setShowAddModal(false)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
                <PiX size={18} />
              </button>
            </div>

            <div className="p-4 border-b border-[var(--color-hairline)]">
              <Input
                placeholder="Search students by name, phone or roll no..."
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                icon={<PiMagnifyingGlass size={15} />}
              />
            </div>

            <div className="flex-1 overflow-y-auto p-4 divide-y divide-[var(--color-hairline)]">
              {searchingStudents && (
                <div className="py-6 text-center text-xs text-[var(--color-ink-muted)]">Searching...</div>
              )}
              {!searchingStudents && allStudents.length === 0 && (
                <div className="py-6 text-center text-xs text-[var(--color-ink-muted)]">No students found.</div>
              )}
              {!searchingStudents && allStudents.map((s) => {
                const isAlreadyEnrolled = enrolledIds.has(s.id);
                return (
                  <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-heading font-600 text-xs text-[var(--color-ink)]">{s.fullName}</p>
                      <p className="font-mono text-[10px] text-[var(--color-ink-muted)]">
                        {s.admissionNumber} {s.phone ? `• ${s.phone}` : ""}
                      </p>
                    </div>
                    {isAlreadyEnrolled ? (
                      <span className="text-[10px] font-mono text-[var(--color-success)] bg-[rgba(31,111,84,0.1)] px-2 py-0.5 rounded">
                        Enrolled
                      </span>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={enrollingId === s.id}
                        onClick={() => handleEnroll(s.id)}
                      >
                        {enrollingId === s.id ? "Adding..." : "Enroll"}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="p-4 border-t border-[var(--color-hairline)] flex justify-end">
              <Button variant="ghost" size="sm" onClick={() => setShowAddModal(false)}>
                Done
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
