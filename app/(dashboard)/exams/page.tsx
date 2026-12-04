"use client";
import React, { useState, useEffect, useCallback } from "react";
import { cn, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CustomSelect } from "@/components/ui/custom-select";
import { useAuth } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plans";
import { PlanLockCard } from "@/components/billing/PlanLockCard";
import {
  PiPlus, PiTrophy, PiArrowLeft, PiPencilSimple,
  PiFloppyDisk, PiTrash, PiX, PiCheck, PiCalendarBlank,
} from "react-icons/pi";

interface ExamResultItem {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  marksObtained: number;
  isAbsent: boolean;
  remarks?: string;
}

interface ApiExam {
  id: string;
  batchId: string;
  batchName?: string;
  title: string;
  subject: string;
  examDate: string;
  totalMarks: number;
  passingMarks: number;
  averageMarks: number;
  highestMarks: number;
  passPercentage: number;
  totalAppeared: number;
  results: ExamResultItem[];
}

interface BatchOption {
  id: string;
  name: string;
  course: string;
}

export default function ExamsPage() {
  const { user, hydrated } = useAuth();
  const [exams, setExams] = useState<ApiExam[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [showDetail, setShowDetail] = useState(false);

  // Batches for creating exams
  const [batches, setBatches] = useState<BatchOption[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createSaving, setCreateSaving] = useState(false);
  const [createForm, setCreateForm] = useState({
    batchId: "",
    title: "",
    subject: "",
    totalMarks: 100,
    passingMarks: 35,
    examDate: new Date().toISOString().slice(0, 10),
  });

  // Marks editing state
  const [editingMarks, setEditingMarks] = useState(false);
  const [marksState, setMarksState] = useState<Record<string, { marks: number; isAbsent: boolean }>>({});
  const [marksSaving, setMarksSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  // Load batches
  useEffect(() => {
    async function loadBatches() {
      try {
        const res = await fetch("/api/batches?limit=100");
        const json = await res.json();
        if (json.success && json.data.data?.length > 0) {
          setBatches(json.data.data);
          setCreateForm((prev) => ({ ...prev, batchId: json.data.data[0].id }));
        }
      } catch {
        // silent
      }
    }
    loadBatches();
  }, []);

  // Load exams
  const fetchExams = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/exams");
      const json = await res.json();
      if (json.success) {
        setExams(json.data || []);
        if (json.data?.length > 0 && !selectedExamId) {
          setSelectedExamId(json.data[0].id);
        }
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [selectedExamId]);

  useEffect(() => {
    fetchExams();
  }, [fetchExams]);

  const currentExam = exams.find((e) => e.id === selectedExamId);

  // Initialize editable marks state when exam changes
  useEffect(() => {
    if (currentExam) {
      const initial: Record<string, { marks: number; isAbsent: boolean }> = {};
      (currentExam.results || []).forEach((r) => {
        initial[r.studentId] = {
          marks: r.marksObtained,
          isAbsent: r.isAbsent,
        };
      });
      setMarksState(initial);
      setEditingMarks(false);
    }
  }, [currentExam]);

  async function handleCreateExam(e: React.FormEvent) {
    e.preventDefault();
    setCreateSaving(true);
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });
      const json = await res.json();
      if (json.success) {
        setShowCreateModal(false);
        setSelectedExamId(json.data.id);
        fetchExams();
      }
    } catch {
      // silent
    } finally {
      setCreateSaving(false);
    }
  }

  async function handleSaveMarks() {
    if (!currentExam) return;
    setMarksSaving(true);
    try {
      const payload = {
        results: (currentExam.results || []).map((r) => ({
          studentId: r.studentId,
          marksObtained: marksState[r.studentId]?.marks ?? 0,
          isAbsent: marksState[r.studentId]?.isAbsent ?? false,
        })),
      };

      const res = await fetch(`/api/exams/${currentExam.id}/marks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (json.success) {
        setEditingMarks(false);
        setSavedToast(true);
        setTimeout(() => setSavedToast(false), 2500);
        fetchExams();
      }
    } catch {
      // silent
    } finally {
      setMarksSaving(false);
    }
  }

  async function handleDeleteExam() {
    if (!currentExam) return;
    if (!confirm("Are you sure you want to delete this test?")) return;
    try {
      const res = await fetch(`/api/exams/${currentExam.id}`, { method: "DELETE" });
      if (res.ok) {
        setSelectedExamId("");
        fetchExams();
      }
    } catch {
      // silent
    }
  }

  if (
    hydrated &&
    !hasPlanFeature(
      user?.subscriptionPlan,
      user?.subscriptionStatus,
      user?.subscriptionExpiresAt,
      "examsAndResults"
    )
  ) {
    return (
      <PlanLockCard
        title="Tests & Results is a Paid Feature"
        description="Schedule tests, enter student marks, and track batch performance starting from the Starter plan (₹50/month)."
        requiredPlanLabel="Starter Plan (₹50/mo) & Above"
      />
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto">
      {/* Toast */}
      {savedToast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-sm)] bg-[var(--color-success)] text-white font-heading font-600 text-sm shadow-float">
          <PiCheck size={15} /> Test marks updated successfully
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between mb-4 sm:mb-6">
        <div>
          <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">Tests & Results</h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
            Schedule tests, record student marks and track class performance
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          icon={<PiPlus size={14} />}
          onClick={() => setShowCreateModal(true)}
        >
          <span className="hidden sm:inline">Schedule Test</span>
          <span className="sm:hidden">New</span>
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-6 h-6 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
        </div>
      ) : exams.length === 0 ? (
        <div className="text-center py-20 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8">
          <PiCalendarBlank size={32} className="mx-auto text-[var(--color-ink-muted)] mb-2" />
          <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No tests scheduled yet</p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1 mb-4">Create your first test to enter student marks and track results.</p>
          <Button variant="primary" size="sm" onClick={() => setShowCreateModal(true)} icon={<PiPlus size={14} />}>
            Schedule Test
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Exam List */}
          <div className={cn("md:col-span-4 space-y-2", showDetail ? "hidden md:block" : "block")}>
            <h3 className="font-heading font-600 text-xs uppercase tracking-wider text-[var(--color-ink-muted)] mb-3">
              Scheduled Tests ({exams.length})
            </h3>
            {exams.map((e) => (
              <button
                key={e.id}
                onClick={() => {
                  setSelectedExamId(e.id);
                  setShowDetail(true);
                }}
                className={cn(
                  "w-full text-left p-3.5 rounded-[var(--radius-sm)] border transition-all select-none",
                  selectedExamId === e.id
                    ? "bg-[var(--color-gold-light)] border-[rgba(182,134,60,0.4)]"
                    : "bg-[var(--color-surface)] border-[var(--color-hairline)] hover:border-[var(--color-hairline-strong)]"
                )}
              >
                <div className="flex items-start justify-between gap-1">
                  <p className="font-heading font-600 text-sm text-[var(--color-ink)] leading-snug">{e.title}</p>
                  <span className="font-mono text-[10px] text-[var(--color-ink-muted)] flex-shrink-0">
                    {e.totalMarks}M
                  </span>
                </div>
                <p className="text-xs text-[var(--color-ink-secondary)] mt-0.5">
                  {e.batchName || "Batch"} • {e.subject}
                </p>
                <div className="flex items-center justify-between text-[10px] text-[var(--color-ink-muted)] mt-2 font-mono">
                  <span>{new Date(e.examDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                  <span className="text-[var(--color-gold-text)] font-600">Pass: {e.passPercentage}%</span>
                </div>
              </button>
            ))}
          </div>

          {/* Results Details Panel */}
          <div className={cn("md:col-span-8", showDetail ? "block" : "hidden md:block")}>
            {showDetail && (
              <button
                onClick={() => setShowDetail(false)}
                className="md:hidden flex items-center gap-1.5 text-sm font-heading font-600 text-[var(--color-ink-secondary)] mb-3"
              >
                <PiArrowLeft size={16} /> Back to Tests
              </button>
            )}

            {currentExam && (
              <div className="space-y-4">
                {/* Summary Card */}
                <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">{currentExam.title}</h3>
                      <p className="text-xs text-[var(--color-ink-secondary)]">
                        {currentExam.batchName} • Subject: {currentExam.subject} • Max Marks: {currentExam.totalMarks}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {!editingMarks ? (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            icon={<PiPencilSimple size={13} />}
                            onClick={() => setEditingMarks(true)}
                          >
                            Enter / Edit Marks
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-[var(--color-danger)]"
                            icon={<PiTrash size={13} />}
                            onClick={handleDeleteExam}
                          >
                            Delete
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            icon={<PiFloppyDisk size={13} />}
                            onClick={handleSaveMarks}
                            disabled={marksSaving}
                          >
                            {marksSaving ? "Saving..." : "Save Marks"}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setEditingMarks(false)}>
                            Cancel
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Metrics */}
                  <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[var(--color-hairline)] text-center">
                    <div>
                      <span className="text-[10px] font-heading font-600 uppercase text-[var(--color-ink-muted)] block">Class Average</span>
                      <span className="font-mono font-700 text-base text-[var(--color-ink)]">{currentExam.averageMarks} / {currentExam.totalMarks}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-heading font-600 uppercase text-[var(--color-ink-muted)] block">Highest Score</span>
                      <span className="font-mono font-700 text-base text-[var(--color-gold-text)]">{currentExam.highestMarks} / {currentExam.totalMarks}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-heading font-600 uppercase text-[var(--color-ink-muted)] block">Pass Rate</span>
                      <span className="font-mono font-700 text-base text-[var(--color-success)]">{currentExam.passPercentage}%</span>
                    </div>
                  </div>
                </div>

                {/* Student Marks Table */}
                <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
                  <div className="p-3 bg-[var(--color-canvas)] border-b border-[var(--color-hairline)] flex justify-between items-center text-xs">
                    <span className="font-heading font-600 text-[var(--color-ink)]">Student Score Roster</span>
                    <span className="text-[var(--color-ink-muted)]">{currentExam.results?.length || 0} Students</span>
                  </div>

                  {currentExam.results?.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[var(--color-ink-muted)]">
                      No students enrolled in this batch when the test was scheduled.
                    </div>
                  ) : (
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[var(--color-hairline)] text-left text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)]">
                          <th className="py-2.5 px-4">Student</th>
                          <th className="py-2.5 px-4">Roll No.</th>
                          <th className="py-2.5 px-4">Marks Obtained</th>
                          <th className="py-2.5 px-4">Percentage</th>
                          <th className="py-2.5 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-hairline)]">
                        {currentExam.results.map((r) => {
                          const state = marksState[r.studentId] || { marks: r.marksObtained, isAbsent: r.isAbsent };
                          const pct = currentExam.totalMarks > 0 ? Math.round((state.marks / currentExam.totalMarks) * 100) : 0;
                          const passed = state.marks >= currentExam.passingMarks && !state.isAbsent;

                          return (
                            <tr key={r.studentId} className="hover:bg-[var(--color-canvas)] transition-colors">
                              <td className="py-2.5 px-4 font-heading font-600 text-[var(--color-ink)]">{r.studentName}</td>
                              <td className="py-2.5 px-4 font-mono text-[var(--color-ink-muted)]">{r.admissionNumber}</td>
                              <td className="py-2.5 px-4">
                                {editingMarks ? (
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="number"
                                      min="0"
                                      max={currentExam.totalMarks}
                                      value={state.marks}
                                      disabled={state.isAbsent}
                                      onChange={(e) =>
                                        setMarksState({
                                          ...marksState,
                                          [r.studentId]: {
                                            ...state,
                                            marks: Math.min(currentExam.totalMarks, Math.max(0, parseInt(e.target.value) || 0)),
                                          },
                                        })
                                      }
                                      className="w-16 h-7 px-2 font-mono text-xs bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded focus:outline-none focus:border-[var(--color-gold)]"
                                    />
                                    <label className="flex items-center gap-1 text-[11px] text-[var(--color-ink-muted)] cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={state.isAbsent}
                                        onChange={(e) =>
                                          setMarksState({
                                            ...marksState,
                                            [r.studentId]: {
                                              ...state,
                                              isAbsent: e.target.checked,
                                            },
                                          })
                                        }
                                      />
                                      Absent
                                    </label>
                                  </div>
                                ) : (
                                  <span className="font-mono font-600 text-[var(--color-ink)]">
                                    {r.isAbsent ? "Absent" : `${r.marksObtained} / ${currentExam.totalMarks}`}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 font-mono">
                                {state.isAbsent ? "—" : `${pct}%`}
                              </td>
                              <td className="py-2.5 px-4">
                                {state.isAbsent ? (
                                  <span className="badge badge-neutral text-[10px]">ABSENT</span>
                                ) : passed ? (
                                  <span className="badge badge-success text-[10px]">PASSED</span>
                                ) : (
                                  <span className="badge badge-danger text-[10px]">FAILED</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Schedule Test Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs">
          <div className="fixed inset-0" onClick={() => setShowCreateModal(false)} />
          <div className="relative z-10 bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] w-full max-w-[480px] shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-hairline)]">
              <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">Schedule New Test</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
                <PiX size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateExam} className="p-5 space-y-4">
              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                  Batch *
                </label>
                <CustomSelect
                  value={createForm.batchId}
                  onChange={(val) => setCreateForm({ ...createForm, batchId: val })}
                  options={batches.map((b) => ({
                    value: b.id,
                    label: `${b.name} (${b.course})`,
                  }))}
                />
              </div>

              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                  Test Title *
                </label>
                <Input
                  required
                  placeholder="e.g. Unit Test 1 — Kinematics"
                  value={createForm.title}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Subject *
                  </label>
                  <Input
                    required
                    placeholder="e.g. Physics"
                    value={createForm.subject}
                    onChange={(e) => setCreateForm({ ...createForm, subject: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Exam Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={createForm.examDate}
                    onChange={(e) => setCreateForm({ ...createForm, examDate: e.target.value })}
                    className="w-full h-9 px-3 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Total Marks *
                  </label>
                  <Input
                    required
                    type="number"
                    min="1"
                    value={createForm.totalMarks}
                    onChange={(e) => setCreateForm({ ...createForm, totalMarks: parseInt(e.target.value) || 100 })}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Passing Marks *
                  </label>
                  <Input
                    required
                    type="number"
                    min="0"
                    value={createForm.passingMarks}
                    onChange={(e) => setCreateForm({ ...createForm, passingMarks: parseInt(e.target.value) || 35 })}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[var(--color-hairline)]">
                <Button variant="primary" size="md" className="flex-1" type="submit" disabled={createSaving}>
                  {createSaving ? "Scheduling..." : "Schedule Test"}
                </Button>
                <Button variant="ghost" size="md" type="button" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
