"use client";
import React, { useState, useEffect, useCallback, useId } from "react";
import * as Tabs from "@radix-ui/react-tabs";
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
  PiArrowUp, PiArrowDown, PiCode, PiTextT, PiSpinner,
} from "react-icons/pi";

// ─── Types ───────────────────────────────────────────────────────────────────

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
  studentCount?: number;
  results: ExamResultItem[];
  // new fields
  questionType?: QuestionType;
  isPublished?: boolean;
  durationMinutes?: number;
  instructions?: string;
  showResultsImmediately?: boolean;
  allowedViolations?: number;
  resultsPublished?: boolean;
}

type QuestionType = "mcq_single" | "mcq_multi" | "fill" | "code" | "subjective" | "mixed";
type QuestionItemType = "mcq_single" | "mcq_multi" | "fill" | "code" | "subjective";

interface QuestionOption {
  id: string;
  text: string;
}

interface ApiQuestion {
  _id: string;
  id?: string;
  examId: string;
  type: QuestionItemType;
  text: string;
  marks: number;
  negativeMarks: number;
  order: number;
  options: QuestionOption[];
  correctOptionIds: string[];
  correctAnswers: string[];
  expectedOutput?: string;
  language?: string;
}

interface QuestionForm {
  type: QuestionItemType;
  text: string;
  marks: number;
  negativeMarks: number;
  options: QuestionOption[];
  correctOptionIds: string[];
  correctAnswers: string[];
  expectedOutput: string;
  language: string;
}

interface AttemptRow {
  attemptId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  isSubmitted: boolean;
  autoSubmitted: boolean;
  totalMarksObtained: number;
  percentScore: number;
  violationCount: number;
  tabSwitchCount: number;
  fullscreenExitCount: number;
  submittedAt?: string;
}

interface AttemptDetail {
  attemptId: string;
  studentId: string;
  studentName: string;
  answers: Array<{
    questionId: {
      _id: string;
      text: string;
      type: string;
      marks: number;
      options?: QuestionOption[];
      correctOptionIds?: string[];
      correctAnswers?: string[];
      expectedOutput?: string;
    };
    answer: string;
    marksAwarded: number;
    isCorrect?: boolean;
  }>;
  totalMarksObtained: number;
  percentScore: number;
}

interface BatchOption {
  id: string;
  name: string;
  course: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const QUESTION_TYPE_OPTIONS = [
  { value: "mcq_single", label: "MCQ Single Answer" },
  { value: "mcq_multi",  label: "MCQ Multi Answer" },
  { value: "fill",       label: "Fill in the Blank" },
  { value: "code",       label: "Code" },
  { value: "subjective", label: "Subjective" },
];

const EXAM_QUESTION_TYPE_OPTIONS = [
  { value: "mcq_single", label: "MCQ Single (mcq_single)" },
  { value: "mcq_multi",  label: "MCQ Multi (mcq_multi)" },
  { value: "fill",       label: "Fill in Blank (fill)" },
  { value: "code",       label: "Code (code)" },
  { value: "subjective", label: "Subjective (subjective)" },
  { value: "mixed",      label: "Mixed (mixed)" },
];

const LANGUAGE_OPTIONS = [
  { value: "any",        label: "Any" },
  { value: "javascript", label: "JavaScript" },
  { value: "python",     label: "Python" },
  { value: "java",       label: "Java" },
  { value: "cpp",        label: "C++" },
];

const DEFAULT_QUESTION_FORM: QuestionForm = {
  type: "subjective",
  text: "",
  marks: 1,
  negativeMarks: 0,
  options: [],
  correctOptionIds: [],
  correctAnswers: [],
  expectedOutput: "",
  language: "any",
};

function genId() {
  return Math.random().toString(36).slice(2, 10);
}

function getQId(q: ApiQuestion) {
  return q._id || q.id || "";
}

// ─── Main Component ───────────────────────────────────────────────────────────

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
    questionType: "subjective" as QuestionType,
    durationMinutes: 60,
    noTimer: false,
    instructions: "",
    showResultsImmediately: true,
  });

  // Marks editing state
  const [editingMarks, setEditingMarks] = useState(false);
  const [marksState, setMarksState] = useState<Record<string, { marks: number; isAbsent: boolean }>>({});
  const [marksSaving, setMarksSaving] = useState(false);
  const [savedToast, setSavedToast] = useState("");

  // Active tab
  const [activeTab, setActiveTab] = useState("results");

  // Questions state
  const [questions, setQuestions] = useState<ApiQuestion[]>([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<ApiQuestion | null>(null);
  const [questionForm, setQuestionForm] = useState<QuestionForm>(DEFAULT_QUESTION_FORM);
  const [questionSaving, setQuestionSaving] = useState(false);
  // Draft questions — added locally, saved all at once
  const [draftQuestions, setDraftQuestions] = useState<(QuestionForm & { draftId: string })[]>([]);
  const [savingAllDrafts, setSavingAllDrafts] = useState(false);

  // Publish state
  const [publishLoading, setPublishLoading] = useState(false);
  const [publishResultsLoading, setPublishResultsLoading] = useState(false);

  // Edit exam metadata state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    title: "",
    subject: "",
    examDate: "",
    durationMinutes: 60,
    noTimer: false,
    instructions: "",
    questionType: "subjective" as QuestionType,
    showResultsImmediately: true,
    allowedViolations: 3,
    passingMarks: 35,
  });
  const [editSaving, setEditSaving] = useState(false);

  // Attempts state
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [attemptsLoading, setAttemptsLoading] = useState(false);
  const [gradingStudentId, setGradingStudentId] = useState<string | null>(null);
  const [attemptDetail, setAttemptDetail] = useState<AttemptDetail | null>(null);
  const [attemptDetailLoading, setAttemptDetailLoading] = useState(false);
  const [gradeMarks, setGradeMarks] = useState<Record<string, number>>({});
  const [gradeSaving, setGradeSaving] = useState(false);

  // ── Load batches ──────────────────────────────────────────────────────────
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

  // ── Load exams ────────────────────────────────────────────────────────────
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

  // ── Initialize marks when exam changes ───────────────────────────────────
  useEffect(() => {
    if (currentExam) {
      const initial: Record<string, { marks: number; isAbsent: boolean }> = {};
      (currentExam.results || []).forEach((r) => {
        initial[r.studentId] = { marks: r.marksObtained, isAbsent: r.isAbsent };
      });
      setMarksState(initial);
      setEditingMarks(false);
      setActiveTab("results");
      setQuestions([]);
      setAttempts([]);
      setGradingStudentId(null);
      setAttemptDetail(null);
    }
  }, [currentExam?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Load questions when Questions tab selected ────────────────────────────
  const fetchQuestions = useCallback(async (examId: string) => {
    setQuestionsLoading(true);
    try {
      const res = await fetch(`/api/exams/${examId}/questions`);
      const json = await res.json();
      if (json.success) {
        setQuestions(json.data || []);
      }
    } catch {
      // silent
    } finally {
      setQuestionsLoading(false);
    }
  }, []);

  // ── Load attempts when Attempts tab selected ──────────────────────────────
  const fetchAttempts = useCallback(async (examId: string) => {
    setAttemptsLoading(true);
    try {
      const res = await fetch(`/api/exams/${examId}/attempts`);
      const json = await res.json();
      if (json.success) {
        setAttempts(json.data || []);
      }
    } catch {
      // silent
    } finally {
      setAttemptsLoading(false);
    }
  }, []);

  function handleTabChange(tab: string) {
    setActiveTab(tab);
    if (!currentExam) return;
    if (tab === "questions") fetchQuestions(currentExam.id);
    if (tab === "attempts") fetchAttempts(currentExam.id);
  }

  // ── Create exam ───────────────────────────────────────────────────────────
  async function handleCreateExam(e: React.FormEvent) {
    e.preventDefault();
    setCreateSaving(true);
    try {
      const body: Record<string, unknown> = {
        batchId: createForm.batchId,
        title: createForm.title,
        subject: createForm.subject,
        totalMarks: createForm.totalMarks,
        passingMarks: createForm.passingMarks,
        examDate: createForm.examDate,
        questionType: createForm.questionType,
        instructions: createForm.instructions,
        showResultsImmediately: createForm.showResultsImmediately,
      };
      if (!createForm.noTimer) {
        body.durationMinutes = createForm.durationMinutes;
      }
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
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

  // ── Save marks ────────────────────────────────────────────────────────────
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
        setSavedToast("Test marks updated successfully");
        setTimeout(() => setSavedToast(""), 2500);
        fetchExams();
      }
    } catch {
      // silent
    } finally {
      setMarksSaving(false);
    }
  }

  // ── Delete exam ───────────────────────────────────────────────────────────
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

  // ── Publish / Unpublish ───────────────────────────────────────────────────
  async function handlePublish(publish: boolean) {
    if (!currentExam) return;
    setPublishLoading(true);
    try {
      const res = await fetch(`/api/exams/${currentExam.id}/publish`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publish }),
      });
      const json = await res.json();
      if (json.success) {
        setSavedToast(publish ? "Test published successfully!" : "Test unpublished.");
        setTimeout(() => setSavedToast(""), 2500);
        fetchExams();
      } else {
        const msg = json.error || (publish ? "Failed to publish" : "Failed to unpublish");
        setSavedToast(msg);
        setTimeout(() => setSavedToast(""), 3000);
      }
    } catch {
      // silent
    } finally {
      setPublishLoading(false);
    }
  }

  // ── Publish Results ───────────────────────────────────────────────────────
  async function handlePublishResults() {
    if (!currentExam) return;
    if (!confirm("Publish results for all students? They will receive a WhatsApp notification. This cannot be undone.")) return;
    setPublishResultsLoading(true);
    try {
      const res = await fetch(`/api/exams/${currentExam.id}/publish-results`, {
        method: "POST",
      });
      const json = await res.json();
      if (json.success) {
        setSavedToast("Results published and students notified via WhatsApp.");
        setTimeout(() => setSavedToast(""), 3000);
        fetchExams();
      } else {
        const msg = json.error || "Failed to publish results.";
        setSavedToast(msg);
        setTimeout(() => setSavedToast(""), 3000);
      }
    } catch {
      // silent
    } finally {
      setPublishResultsLoading(false);
    }
  }

  // ── Edit exam metadata ────────────────────────────────────────────────────
  function openEditModal() {
    if (!currentExam) return;
    setEditForm({
      title: currentExam.title,
      subject: currentExam.subject,
      examDate: currentExam.examDate.slice(0, 10),
      durationMinutes: currentExam.durationMinutes ?? 60,
      noTimer: !currentExam.durationMinutes,
      instructions: currentExam.instructions ?? "",
      questionType: currentExam.questionType ?? "subjective",
      showResultsImmediately: currentExam.showResultsImmediately ?? true,
      allowedViolations: currentExam.allowedViolations ?? 3,
      passingMarks: currentExam.passingMarks,
    });
    setShowEditModal(true);
  }

  async function handleEditSave(e: React.FormEvent) {
    e.preventDefault();
    if (!currentExam) return;
    setEditSaving(true);
    try {
      const body: Record<string, unknown> = {
        title: editForm.title,
        subject: editForm.subject,
        examDate: editForm.examDate,
        instructions: editForm.instructions,
        questionType: editForm.questionType,
        showResultsImmediately: editForm.showResultsImmediately,
        allowedViolations: editForm.allowedViolations,
        passingMarks: editForm.passingMarks,
      };
      if (!editForm.noTimer) {
        body.durationMinutes = editForm.durationMinutes;
      }
      const res = await fetch(`/api/exams/${currentExam.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (json.success) {
        setShowEditModal(false);
        setSavedToast("Test updated successfully");
        setTimeout(() => setSavedToast(""), 2500);
        fetchExams();
      }
    } catch {
      // silent
    } finally {
      setEditSaving(false);
    }
  }

  // ── Question actions ──────────────────────────────────────────────────────
  function openAddQuestion() {
    setEditingQuestion(null);
    setQuestionForm({ ...DEFAULT_QUESTION_FORM });
    setShowQuestionModal(true);
  }

  // Add current questionForm to local drafts (no API call yet)
  function handleAddToDraft(e: React.FormEvent) {
    e.preventDefault();
    setDraftQuestions((prev) => [...prev, { ...questionForm, draftId: genId() }]);
    setShowQuestionModal(false);
    setQuestionForm({ ...DEFAULT_QUESTION_FORM });
  }

  function removeDraft(draftId: string) {
    setDraftQuestions((prev) => prev.filter((d) => d.draftId !== draftId));
  }

  // Save all draft questions to the API in one go
  async function handleSaveAllDrafts() {
    if (!currentExam || draftQuestions.length === 0) return;
    setSavingAllDrafts(true);
    try {
      for (const draft of draftQuestions) {
        const payload: Record<string, unknown> = {
          type: draft.type,
          text: draft.text,
          marks: draft.marks,
          negativeMarks: draft.negativeMarks,
          language: draft.language,
        };
        if (draft.type === "mcq_single" || draft.type === "mcq_multi") {
          payload.options = draft.options;
          payload.correctOptionIds = draft.correctOptionIds;
        }
        if (draft.type === "fill") payload.correctAnswers = draft.correctAnswers;
        if (draft.type === "code") payload.expectedOutput = draft.expectedOutput;
        await fetch(`/api/exams/${currentExam.id}/questions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      setDraftQuestions([]);
      await fetchQuestions(currentExam.id);
      await fetchExams();
    } catch {
      // silent
    } finally {
      setSavingAllDrafts(false);
    }
  }

  function openEditQuestion(q: ApiQuestion) {
    setEditingQuestion(q);
    setQuestionForm({
      type: q.type,
      text: q.text,
      marks: q.marks,
      negativeMarks: q.negativeMarks,
      options: q.options?.length ? [...q.options] : [],
      correctOptionIds: [...(q.correctOptionIds || [])],
      correctAnswers: [...(q.correctAnswers || [])],
      expectedOutput: q.expectedOutput ?? "",
      language: q.language ?? "any",
    });
    setShowQuestionModal(true);
  }

  async function handleQuestionSave(e: React.FormEvent) {
    e.preventDefault();
    if (!currentExam) return;
    setQuestionSaving(true);
    try {
      const payload: Record<string, unknown> = {
        type: questionForm.type,
        text: questionForm.text,
        marks: questionForm.marks,
        negativeMarks: questionForm.negativeMarks,
        language: questionForm.language,
      };
      if (questionForm.type === "mcq_single" || questionForm.type === "mcq_multi") {
        payload.options = questionForm.options;
        payload.correctOptionIds = questionForm.correctOptionIds;
      }
      if (questionForm.type === "fill") {
        payload.correctAnswers = questionForm.correctAnswers;
      }
      if (questionForm.type === "code") {
        payload.expectedOutput = questionForm.expectedOutput;
      }

      let res: Response;
      if (editingQuestion) {
        res = await fetch(`/api/exams/${currentExam.id}/questions/${getQId(editingQuestion)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        res = await fetch(`/api/exams/${currentExam.id}/questions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      const json = await res.json();
      if (json.success) {
        setShowQuestionModal(false);
        await fetchQuestions(currentExam.id);
        await fetchExams();
      }
    } catch {
      // silent
    } finally {
      setQuestionSaving(false);
    }
  }

  async function handleDeleteQuestion(qid: string) {
    if (!currentExam) return;
    if (!confirm("Delete this question?")) return;
    try {
      await fetch(`/api/exams/${currentExam.id}/questions/${qid}`, { method: "DELETE" });
      await fetchQuestions(currentExam.id);
      await fetchExams();
    } catch {
      // silent
    }
  }

  async function handleReorder(index: number, direction: "up" | "down") {
    if (!currentExam) return;
    const list = [...questions];
    const swapIndex = direction === "up" ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= list.length) return;

    // Swap local
    const tmp = list[index];
    list[index] = list[swapIndex];
    list[swapIndex] = tmp;

    // Build reorder items
    const items = list.map((q, i) => ({ id: getQId(q), order: i }));
    setQuestions(list);

    try {
      await fetch(`/api/exams/${currentExam.id}/questions/reorder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
    } catch {
      // silent — local state already updated
    }
  }

  // ── Grading ───────────────────────────────────────────────────────────────
  async function openGrading(studentId: string) {
    if (!currentExam) return;
    setGradingStudentId(studentId);
    setAttemptDetailLoading(true);
    try {
      const res = await fetch(`/api/exams/${currentExam.id}/attempts/${studentId}`);
      const json = await res.json();
      if (json.success) {
        setAttemptDetail(json.data);
        const initMarks: Record<string, number> = {};
        (json.data.answers || []).forEach((a: AttemptDetail["answers"][0]) => {
          initMarks[a.questionId._id] = a.marksAwarded;
        });
        setGradeMarks(initMarks);
      }
    } catch {
      // silent
    } finally {
      setAttemptDetailLoading(false);
    }
  }

  async function handleSaveGrades() {
    if (!currentExam || !gradingStudentId || !attemptDetail) return;
    setGradeSaving(true);
    try {
      const answersPayload = attemptDetail.answers.map((a) => ({
        questionId: a.questionId._id,
        marksAwarded: gradeMarks[a.questionId._id] ?? a.marksAwarded,
      }));
      const res = await fetch(`/api/exams/${currentExam.id}/attempts/${gradingStudentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: answersPayload }),
      });
      const json = await res.json();
      if (json.success) {
        setSavedToast("Grades saved successfully");
        setTimeout(() => setSavedToast(""), 2500);
        setGradingStudentId(null);
        setAttemptDetail(null);
        await fetchAttempts(currentExam.id);
      }
    } catch {
      // silent
    } finally {
      setGradeSaving(false);
    }
  }

  // ── Option helpers for MCQ ────────────────────────────────────────────────
  function addOption() {
    if (questionForm.options.length >= 10) return;
    setQuestionForm((prev) => ({
      ...prev,
      options: [...prev.options, { id: genId(), text: "" }],
    }));
  }

  function removeOption(optId: string) {
    setQuestionForm((prev) => ({
      ...prev,
      options: prev.options.filter((o) => o.id !== optId),
      correctOptionIds: prev.correctOptionIds.filter((id) => id !== optId),
    }));
  }

  function updateOptionText(optId: string, text: string) {
    setQuestionForm((prev) => ({
      ...prev,
      options: prev.options.map((o) => (o.id === optId ? { ...o, text } : o)),
    }));
  }

  function toggleCorrectOption(optId: string) {
    if (questionForm.type === "mcq_single") {
      setQuestionForm((prev) => ({ ...prev, correctOptionIds: [optId] }));
    } else {
      setQuestionForm((prev) => ({
        ...prev,
        correctOptionIds: prev.correctOptionIds.includes(optId)
          ? prev.correctOptionIds.filter((id) => id !== optId)
          : [...prev.correctOptionIds, optId],
      }));
    }
  }

  // ── Feature gate ──────────────────────────────────────────────────────────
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

  const totalQuestionMarks = questions.reduce((s, q) => s + q.marks, 0);

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-[1200px] mx-auto">
      {/* Toast */}
      {savedToast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-sm)] bg-[var(--color-success)] text-white font-heading font-600 text-sm shadow-float">
          <PiCheck size={15} /> {savedToast}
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
          {/* ── Exam List ─────────────────────────────────────────────────── */}
          <div className={cn("md:col-span-4 space-y-2", showDetail ? "hidden md:block" : "block")}>
            <h3 className="font-heading font-600 text-xs uppercase tracking-wider text-[var(--color-ink-muted)] mb-3">
              Scheduled Tests ({exams.length})
            </h3>
            {exams.map((e) => (
              <button
                key={e.id}
                onClick={() => { setSelectedExamId(e.id); setShowDetail(true); setDraftQuestions([]); }}
                className={cn(
                  "w-full text-left p-3.5 rounded-[var(--radius-sm)] border transition-all select-none",
                  selectedExamId === e.id
                    ? "bg-[var(--color-gold-light)] border-[rgba(182,134,60,0.4)]"
                    : "bg-[var(--color-surface)] border-[var(--color-hairline)] hover:border-[var(--color-hairline-strong)]"
                )}
              >
                <div className="flex items-start justify-between gap-1">
                  <p className="font-heading font-600 text-sm text-[var(--color-ink)] leading-snug">{e.title}</p>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {e.isPublished && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--color-success)]/10 text-[var(--color-success)] font-600 font-heading uppercase">Live</span>
                    )}
                    <span className="font-mono text-[10px] text-[var(--color-ink-muted)]">{e.totalMarks}M</span>
                  </div>
                </div>
                <p className="text-xs text-[var(--color-ink-secondary)] mt-0.5">
                  {e.batchName || "Batch"} • {e.subject}
                </p>
                <div className="flex items-center justify-between text-[10px] text-[var(--color-ink-muted)] mt-2 font-mono">
                  <span>{new Date(e.examDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                  <span className="text-[var(--color-gold-text)] font-600">
                    {(e.studentCount ?? e.results?.length ?? 0)} Students
                  </span>
                </div>
              </button>
            ))}
          </div>

          {/* ── Detail Panel ──────────────────────────────────────────────── */}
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
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">{currentExam.title}</h3>
                        {currentExam.isPublished && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--color-success)]/15 text-[var(--color-success)] font-600 font-heading uppercase">Published ✓</span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--color-ink-secondary)] mt-0.5">
                        {currentExam.batchName} • {currentExam.subject} • Max Marks: {currentExam.totalMarks}
                        {currentExam.durationMinutes ? ` • ${currentExam.durationMinutes} min` : " • No timer"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Edit metadata */}
                      <Button variant="ghost" size="sm" icon={<PiPencilSimple size={13} />} onClick={openEditModal}>
                        Edit
                      </Button>

                      {/* Publish / Unpublish */}
                      {currentExam.isPublished ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handlePublish(false)}
                          disabled={publishLoading}
                          className="text-[var(--color-ink-muted)]"
                        >
                          Unpublish
                        </Button>
                      ) : (
                        <div title={questions.length === 0 ? "Add at least one question first" : undefined}>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handlePublish(true)}
                            disabled={publishLoading || questions.length === 0}
                          >
                            Publish Test
                          </Button>
                        </div>
                      )}

                      {/* Publish Results */}
                      {currentExam.isPublished && currentExam.showResultsImmediately === false && !currentExam.resultsPublished && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={handlePublishResults}
                          disabled={publishResultsLoading}
                        >
                          {publishResultsLoading ? "Publishing…" : "Publish Results"}
                        </Button>
                      )}
                      {currentExam.resultsPublished === true && (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--color-success)]/15 text-[var(--color-success)] text-xs font-heading font-600">
                          Results Published ✓
                        </span>
                      )}

                      {/* Delete */}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-[var(--color-danger)]"
                        icon={<PiTrash size={13} />}
                        onClick={handleDeleteExam}
                      >
                        Delete
                      </Button>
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

                {/* ── 3-Tab Layout ─────────────────────────────────────── */}
                <Tabs.Root value={activeTab} onValueChange={handleTabChange}>
                  <Tabs.List className="flex border-b border-[var(--color-hairline)] mb-4 gap-0">
                    {(["results", "questions", "attempts"] as const).map((tab) => (
                      <Tabs.Trigger
                        key={tab}
                        value={tab}
                        className={cn(
                          "px-4 py-2.5 text-sm font-heading font-600 capitalize transition-colors border-b-2 -mb-px",
                          activeTab === tab
                            ? "border-[#007AFF] text-[#007AFF]"
                            : "border-transparent text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                        )}
                      >
                        {tab === "results" ? "Results" : tab === "questions" ? "Questions" : "Attempts"}
                      </Tabs.Trigger>
                    ))}
                  </Tabs.List>

                  {/* ── Results Tab ─────────────────────────────────────── */}
                  <Tabs.Content value="results">
                    <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
                      <div className="p-3 bg-[var(--color-canvas)] border-b border-[var(--color-hairline)] flex justify-between items-center text-xs">
                        <span className="font-heading font-600 text-[var(--color-ink)]">Student Score Roster</span>
                        <div className="flex items-center gap-3">
                          <span className="text-[var(--color-ink-muted)]">{currentExam.results?.length || 0} Students</span>
                          {!editingMarks ? (
                            <Button variant="ghost" size="sm" icon={<PiPencilSimple size={12} />} onClick={() => setEditingMarks(true)}>
                              Enter / Edit Marks
                            </Button>
                          ) : (
                            <div className="flex items-center gap-2">
                              <Button variant="primary" size="sm" icon={<PiFloppyDisk size={12} />} onClick={handleSaveMarks} disabled={marksSaving}>
                                {marksSaving ? "Saving..." : "Save Marks"}
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => setEditingMarks(false)}>Cancel</Button>
                            </div>
                          )}
                        </div>
                      </div>

                      {!currentExam.results?.length ? (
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
                                          type="number" min="0" max={currentExam.totalMarks}
                                          value={state.marks} disabled={state.isAbsent}
                                          onChange={(ev) =>
                                            setMarksState({ ...marksState, [r.studentId]: { ...state, marks: Math.min(currentExam.totalMarks, Math.max(0, parseInt(ev.target.value) || 0)) } })
                                          }
                                          className="w-16 h-7 px-2 font-mono text-xs bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded focus:outline-none focus:border-[var(--color-gold)]"
                                        />
                                        <label className="flex items-center gap-1 text-[11px] text-[var(--color-ink-muted)] cursor-pointer">
                                          <input type="checkbox" checked={state.isAbsent}
                                            onChange={(ev) => setMarksState({ ...marksState, [r.studentId]: { ...state, isAbsent: ev.target.checked } })}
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
                                  <td className="py-2.5 px-4 font-mono">{state.isAbsent ? "—" : `${pct}%`}</td>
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
                  </Tabs.Content>

                  {/* ── Questions Tab ────────────────────────────────────── */}
                  <Tabs.Content value="questions">
                    <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
                      <div className="p-3 bg-[var(--color-canvas)] border-b border-[var(--color-hairline)] flex items-center justify-between text-xs">
                        <div className="flex items-center gap-3">
                          <span className="font-heading font-600 text-[var(--color-ink)]">Question Builder</span>
                          {questions.length > 0 && (
                            <span className="text-[var(--color-gold-text)] font-mono font-600">Total: {totalQuestionMarks} marks</span>
                          )}
                        </div>
                        <Button variant="primary" size="sm" icon={<PiPlus size={12} />} onClick={openAddQuestion}>
                          Add Question
                        </Button>
                      </div>

                      {/* Draft questions — added locally, not yet saved */}
                      {draftQuestions.length > 0 && (
                        <div className="bg-amber-50 border border-amber-200 rounded-[var(--radius-md)] p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-heading font-700 text-amber-800">
                              {draftQuestions.length} question{draftQuestions.length > 1 ? "s" : ""} ready to save
                            </span>
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={savingAllDrafts}
                              onClick={handleSaveAllDrafts}
                              icon={savingAllDrafts ? <PiSpinner size={12} className="animate-spin" /> : <PiFloppyDisk size={12} />}
                            >
                              {savingAllDrafts ? "Saving…" : `Save All ${draftQuestions.length} Questions`}
                            </Button>
                          </div>
                          <div className="divide-y divide-amber-200">
                            {draftQuestions.map((d, idx) => (
                              <div key={d.draftId} className="flex items-center gap-2 py-1.5">
                                <span className="font-mono text-[10px] text-amber-700 w-5">{questions.length + idx + 1}</span>
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-heading font-600 uppercase flex-shrink-0">
                                  {d.type.replace("_", " ")}
                                </span>
                                <span className="text-xs text-amber-900 flex-1 truncate">{d.text || "(no text)"}</span>
                                <span className="font-mono text-[10px] text-amber-700 flex-shrink-0">{d.marks}M</span>
                                <button
                                  type="button"
                                  onClick={() => removeDraft(d.draftId)}
                                  className="text-amber-500 hover:text-red-600 transition-colors flex-shrink-0"
                                  title="Remove"
                                >
                                  <PiX size={13} />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {questionsLoading ? (
                        <div className="flex items-center justify-center py-10">
                          <div className="w-5 h-5 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
                        </div>
                      ) : questions.length === 0 ? (
                        <div className="p-8 text-center">
                          <PiTextT size={28} className="mx-auto text-[var(--color-ink-muted)] mb-2" />
                          <p className="text-xs text-[var(--color-ink-muted)]">No questions yet. Add your first question to build this test.</p>
                        </div>
                      ) : (
                        <div className="divide-y divide-[var(--color-hairline)]">
                          {questions.map((q, idx) => (
                            <div key={getQId(q)} className="flex items-start gap-3 p-3 hover:bg-[var(--color-canvas)] transition-colors">
                              <span className="font-mono text-xs text-[var(--color-ink-muted)] w-5 mt-0.5 flex-shrink-0">{idx + 1}</span>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-0.5">
                                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--color-gold-light)] text-[var(--color-gold-text)] font-heading font-600 uppercase">
                                    {q.type.replace("_", " ")}
                                  </span>
                                  <span className="font-mono text-[10px] text-[var(--color-ink-muted)]">{q.marks}M{q.negativeMarks > 0 ? ` -${q.negativeMarks}` : ""}</span>
                                </div>
                                <p className="text-xs text-[var(--color-ink)] leading-snug">
                                  {q.text.length > 80 ? q.text.slice(0, 80) + "…" : q.text}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 flex-shrink-0">
                                <button
                                  onClick={() => handleReorder(idx, "up")}
                                  disabled={idx === 0}
                                  className="p-1 rounded hover:bg-[var(--color-hairline)] disabled:opacity-30 transition-colors"
                                  title="Move up"
                                >
                                  <PiArrowUp size={12} />
                                </button>
                                <button
                                  onClick={() => handleReorder(idx, "down")}
                                  disabled={idx === questions.length - 1}
                                  className="p-1 rounded hover:bg-[var(--color-hairline)] disabled:opacity-30 transition-colors"
                                  title="Move down"
                                >
                                  <PiArrowDown size={12} />
                                </button>
                                <button
                                  onClick={() => openEditQuestion(q)}
                                  className="p-1 rounded hover:bg-[var(--color-hairline)] text-[var(--color-ink-muted)] transition-colors"
                                  title="Edit question"
                                >
                                  <PiPencilSimple size={13} />
                                </button>
                                <button
                                  onClick={() => handleDeleteQuestion(getQId(q))}
                                  className="p-1 rounded hover:bg-[var(--color-hairline)] text-[var(--color-danger)] transition-colors"
                                  title="Delete question"
                                >
                                  <PiTrash size={13} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </Tabs.Content>

                  {/* ── Attempts Tab ─────────────────────────────────────── */}
                  <Tabs.Content value="attempts">
                    {gradingStudentId && attemptDetail ? (
                      /* Grading view */
                      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
                        <div className="p-3 bg-[var(--color-canvas)] border-b border-[var(--color-hairline)] flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <button onClick={() => { setGradingStudentId(null); setAttemptDetail(null); }} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
                              <PiArrowLeft size={14} />
                            </button>
                            <span className="font-heading font-600 text-[var(--color-ink)]">Grade Attempt — {attemptDetail.studentName}</span>
                          </div>
                          <Button variant="primary" size="sm" onClick={handleSaveGrades} disabled={gradeSaving}>
                            {gradeSaving ? "Saving..." : "Save Grades"}
                          </Button>
                        </div>
                        {attemptDetailLoading ? (
                          <div className="flex items-center justify-center py-10">
                            <div className="w-5 h-5 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
                          </div>
                        ) : (
                          <div className="divide-y divide-[var(--color-hairline)]">
                            {attemptDetail.answers.map((a, i) => {
                              const q = a.questionId;
                              const isMcq = q.type === "mcq_single" || q.type === "mcq_multi";
                              const optMap = new Map((q.options || []).map((o) => [o.id, o.text]));

                              // Resolve student's answer text (convert MCQ option IDs to readable option text)
                              const studentDisplay = !a.answer
                                ? ""
                                : isMcq
                                ? a.answer
                                    .split(",")
                                    .map((id) => optMap.get(id.trim()) || id.trim())
                                    .join(", ")
                                : a.answer;

                              // Resolve expected / correct answer text
                              const correctDisplay = isMcq
                                ? (q.correctOptionIds || [])
                                    .map((id) => optMap.get(id) || id)
                                    .filter(Boolean)
                                    .join(", ")
                                : q.type === "code"
                                ? q.expectedOutput || ""
                                : (q.correctAnswers || []).filter(Boolean).join(", ");

                              return (
                                <div key={q._id} className="p-4">
                                  <div className="flex items-start justify-between gap-3 mb-2">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-2 flex-wrap mb-1">
                                        <p className="text-xs font-heading font-600 text-[var(--color-ink-muted)]">
                                          Q{i + 1} · {q.type} · {q.marks}M
                                        </p>
                                        {typeof a.isCorrect === "boolean" && (
                                          <span
                                            className={cn(
                                              "text-[10px] font-heading font-600 px-2 py-0.5 rounded-full",
                                              a.isCorrect
                                                ? "bg-[#25D366]/15 text-[#1F6F54]"
                                                : "bg-red-500/10 text-red-600"
                                            )}
                                          >
                                            {a.isCorrect ? "✓ Correct" : "✗ Incorrect"}
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-sm text-[var(--color-ink)]">{q.text}</p>
                                    </div>
                                    <div className="flex items-center gap-1.5 flex-shrink-0">
                                      <label className="text-[11px] text-[var(--color-ink-muted)]">Marks:</label>
                                      <input
                                        type="number" min="0" max={q.marks}
                                        value={gradeMarks[q._id] ?? a.marksAwarded}
                                        onChange={(ev) => setGradeMarks({ ...gradeMarks, [q._id]: parseFloat(ev.target.value) || 0 })}
                                        className="w-16 h-7 px-2 font-mono text-xs bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded focus:outline-none focus:border-[var(--color-gold)]"
                                      />
                                      <span className="text-[11px] text-[var(--color-ink-muted)]">/ {q.marks}</span>
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <div className="bg-[var(--color-canvas)] rounded p-2.5 text-xs">
                                      <span className="block text-[10px] font-heading font-600 uppercase text-[var(--color-ink-muted)] mb-0.5">
                                        Student Answer
                                      </span>
                                      <span className="font-mono text-[var(--color-ink)] whitespace-pre-wrap">
                                        {studentDisplay || <span className="italic text-[var(--color-ink-muted)]">No answer</span>}
                                      </span>
                                    </div>
                                    <div className="bg-[#25D366]/5 border border-[#25D366]/20 rounded p-2.5 text-xs">
                                      <span className="block text-[10px] font-heading font-600 uppercase text-[#1F6F54] mb-0.5">
                                        Correct Answer
                                      </span>
                                      <span className="font-mono text-[var(--color-ink)] whitespace-pre-wrap">
                                        {correctDisplay || <span className="italic text-[var(--color-ink-muted)]">Not set</span>}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Attempts list */
                      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
                        <div className="p-3 bg-[var(--color-canvas)] border-b border-[var(--color-hairline)] flex items-center justify-between text-xs">
                          <span className="font-heading font-600 text-[var(--color-ink)]">Student Attempts</span>
                          <span className="text-[var(--color-ink-muted)]">{attempts.length} Attempts</span>
                        </div>

                        {attemptsLoading ? (
                          <div className="flex items-center justify-center py-10">
                            <div className="w-5 h-5 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
                          </div>
                        ) : attempts.length === 0 ? (
                          <div className="p-8 text-center text-xs text-[var(--color-ink-muted)]">
                            No attempts yet. Students will appear here once they start the test.
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="border-b border-[var(--color-hairline)] text-left text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)]">
                                  <th className="py-2.5 px-3">Student</th>
                                  <th className="py-2.5 px-3">Submitted</th>
                                  <th className="py-2.5 px-3">Score</th>
                                  <th className="py-2.5 px-3">%</th>
                                  <th className="py-2.5 px-3">Violations</th>
                                  <th className="py-2.5 px-3">Tab Sw.</th>
                                  <th className="py-2.5 px-3">Auto?</th>
                                  <th className="py-2.5 px-3">Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[var(--color-hairline)]">
                                {attempts.map((a) => (
                                  <tr key={a.attemptId} className="hover:bg-[var(--color-canvas)] transition-colors">
                                    <td className="py-2.5 px-3">
                                      <div className="font-heading font-600 text-[var(--color-ink)]">{a.studentName}</div>
                                      <div className="font-mono text-[10px] text-[var(--color-ink-muted)]">{a.admissionNumber}</div>
                                    </td>
                                    <td className="py-2.5 px-3 font-mono text-[var(--color-ink-muted)]">
                                      {a.isSubmitted && a.submittedAt
                                        ? new Date(a.submittedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
                                        : a.isSubmitted ? "Submitted" : <span className="text-amber-600">In progress</span>}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono font-600 text-[var(--color-ink)]">{a.totalMarksObtained}</td>
                                    <td className="py-2.5 px-3 font-mono text-[var(--color-ink-muted)]">{Math.round(a.percentScore)}%</td>
                                    <td className="py-2.5 px-3 font-mono">{a.violationCount > 0 ? <span className="text-[var(--color-danger)]">{a.violationCount}</span> : 0}</td>
                                    <td className="py-2.5 px-3 font-mono">{a.tabSwitchCount}</td>
                                    <td className="py-2.5 px-3">
                                      {a.autoSubmitted
                                        ? <span className="badge badge-danger text-[9px]">Auto</span>
                                        : <span className="text-[var(--color-ink-muted)]">—</span>}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <button
                                        onClick={() => openGrading(a.studentId)}
                                        className="text-[11px] font-heading font-600 text-[#007AFF] hover:underline"
                                      >
                                        Grade
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </Tabs.Content>
                </Tabs.Root>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Schedule Test Modal ─────────────────────────────────────────────── */}
      {showCreateModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm">
          <div className="fixed inset-0" onClick={() => setShowCreateModal(false)} />
          <div className="relative z-10 bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] w-full max-w-[520px] shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-hairline)] sticky top-0 bg-white z-10">
              <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">Schedule New Test</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
                <PiX size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateExam} className="p-5 space-y-4">
              {/* Batch */}
              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Batch *</label>
                <CustomSelect
                  value={createForm.batchId}
                  onChange={(val) => setCreateForm({ ...createForm, batchId: val })}
                  options={batches.map((b) => ({ value: b.id, label: `${b.name} (${b.course})` }))}
                />
              </div>

              {/* Title */}
              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Test Title *</label>
                <Input required placeholder="e.g. Unit Test 1 — Kinematics" value={createForm.title} onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })} />
              </div>

              {/* Subject + Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Subject *</label>
                  <Input required placeholder="e.g. Physics" value={createForm.subject} onChange={(e) => setCreateForm({ ...createForm, subject: e.target.value })} />
                </div>
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Exam Date *</label>
                  <input
                    type="date" required value={createForm.examDate}
                    onChange={(e) => setCreateForm({ ...createForm, examDate: e.target.value })}
                    className="w-full h-9 px-3 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none font-mono"
                  />
                </div>
              </div>

              {/* Total Marks + Passing Marks */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Total Marks *</label>
                  <Input required type="number" min="1" value={createForm.totalMarks} onChange={(e) => setCreateForm({ ...createForm, totalMarks: parseInt(e.target.value) || 100 })} />
                </div>
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Passing Marks *</label>
                  <Input required type="number" min="0" value={createForm.passingMarks} onChange={(e) => setCreateForm({ ...createForm, passingMarks: parseInt(e.target.value) || 35 })} />
                </div>
              </div>

              {/* Question Type */}
              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Question Type</label>
                <CustomSelect
                  value={createForm.questionType}
                  onChange={(val) => setCreateForm({ ...createForm, questionType: val as QuestionType })}
                  options={EXAM_QUESTION_TYPE_OPTIONS}
                />
              </div>

              {/* Duration */}
              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Duration</label>
                <div className="flex items-center gap-3">
                  {!createForm.noTimer && (
                    <Input
                      type="number" min="1" max="300"
                      value={createForm.durationMinutes}
                      onChange={(e) => setCreateForm({ ...createForm, durationMinutes: parseInt(e.target.value) || 60 })}
                      className="w-28"
                      placeholder="Minutes"
                    />
                  )}
                  <label className="flex items-center gap-1.5 text-sm text-[var(--color-ink-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createForm.noTimer}
                      onChange={(e) => setCreateForm({ ...createForm, noTimer: e.target.checked })}
                    />
                    No timer
                  </label>
                </div>
              </div>

              {/* Instructions */}
              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Instructions</label>
                <textarea
                  rows={3} maxLength={1000}
                  placeholder="Any instructions for students (optional)"
                  value={createForm.instructions}
                  onChange={(e) => setCreateForm({ ...createForm, instructions: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none resize-none"
                />
              </div>

              {/* Show results immediately */}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createForm.showResultsImmediately}
                  onChange={(e) => setCreateForm({ ...createForm, showResultsImmediately: e.target.checked })}
                />
                <span className="text-sm text-[var(--color-ink-secondary)]">Show results immediately after submission</span>
              </label>

              <div className="flex items-center gap-2 pt-2 border-t border-[var(--color-hairline)]">
                <Button variant="primary" size="md" className="flex-1" type="submit" disabled={createSaving}>
                  {createSaving ? "Scheduling..." : "Schedule Test"}
                </Button>
                <Button variant="ghost" size="md" type="button" onClick={() => setShowCreateModal(false)}>Cancel</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Edit Exam Metadata Modal ────────────────────────────────────────── */}
      {showEditModal && currentExam && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm">
          <div className="fixed inset-0" onClick={() => setShowEditModal(false)} />
          <div className="relative z-10 bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] w-full max-w-[520px] shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-hairline)] sticky top-0 bg-white z-10">
              <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">Edit Test Details</h3>
              <button onClick={() => setShowEditModal(false)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
                <PiX size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSave} className="p-5 space-y-4">
              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Test Title *</label>
                <Input required value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Subject *</label>
                  <Input required value={editForm.subject} onChange={(e) => setEditForm({ ...editForm, subject: e.target.value })} />
                </div>
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Exam Date *</label>
                  <input
                    type="date" required value={editForm.examDate}
                    onChange={(e) => setEditForm({ ...editForm, examDate: e.target.value })}
                    className="w-full h-9 px-3 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Passing Marks</label>
                  <Input type="number" min="0" value={editForm.passingMarks} onChange={(e) => setEditForm({ ...editForm, passingMarks: parseInt(e.target.value) || 0 })} />
                </div>
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Allowed Violations</label>
                  <Input type="number" min="1" max="10" value={editForm.allowedViolations} onChange={(e) => setEditForm({ ...editForm, allowedViolations: parseInt(e.target.value) || 3 })} />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Question Type</label>
                <CustomSelect
                  value={editForm.questionType}
                  onChange={(val) => setEditForm({ ...editForm, questionType: val as QuestionType })}
                  options={EXAM_QUESTION_TYPE_OPTIONS}
                />
              </div>

              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Duration</label>
                <div className="flex items-center gap-3">
                  {!editForm.noTimer && (
                    <Input
                      type="number" min="1" max="300"
                      value={editForm.durationMinutes}
                      onChange={(e) => setEditForm({ ...editForm, durationMinutes: parseInt(e.target.value) || 60 })}
                      className="w-28"
                    />
                  )}
                  <label className="flex items-center gap-1.5 text-sm text-[var(--color-ink-secondary)] cursor-pointer">
                    <input type="checkbox" checked={editForm.noTimer} onChange={(e) => setEditForm({ ...editForm, noTimer: e.target.checked })} />
                    No timer
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Instructions</label>
                <textarea
                  rows={3} maxLength={1000}
                  value={editForm.instructions}
                  onChange={(e) => setEditForm({ ...editForm, instructions: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none resize-none"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editForm.showResultsImmediately} onChange={(e) => setEditForm({ ...editForm, showResultsImmediately: e.target.checked })} />
                <span className="text-sm text-[var(--color-ink-secondary)]">Show results immediately after submission</span>
              </label>

              <div className="flex items-center gap-2 pt-2 border-t border-[var(--color-hairline)]">
                <Button variant="primary" size="md" className="flex-1" type="submit" disabled={editSaving}>
                  {editSaving ? "Saving..." : "Save Changes"}
                </Button>
                <Button variant="ghost" size="md" type="button" onClick={() => setShowEditModal(false)}>Cancel</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Question Add/Edit Modal ─────────────────────────────────────────── */}
      {showQuestionModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm">
          <div className="fixed inset-0" onClick={() => setShowQuestionModal(false)} />
          <div className="relative z-10 bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] w-full max-w-[560px] shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-hairline)] sticky top-0 bg-white z-10">
              <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">
                {editingQuestion ? "Edit Question" : "Add Question"}
              </h3>
              <button onClick={() => setShowQuestionModal(false)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
                <PiX size={18} />
              </button>
            </div>

            <form onSubmit={editingQuestion ? handleQuestionSave : handleAddToDraft} className="p-5 space-y-4">
              {/* Type selector */}
              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Question Type *</label>
                <CustomSelect
                  value={questionForm.type}
                  onChange={(val) => setQuestionForm({ ...DEFAULT_QUESTION_FORM, type: val as QuestionItemType })}
                  options={QUESTION_TYPE_OPTIONS}
                />
              </div>

              {/* Question text */}
              <div>
                <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Question Text *</label>
                <textarea
                  required rows={3} maxLength={2000}
                  value={questionForm.text}
                  onChange={(e) => setQuestionForm({ ...questionForm, text: e.target.value })}
                  placeholder="Enter the question..."
                  className="w-full px-3 py-2 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none resize-none"
                />
              </div>

              {/* Marks + Negative Marks */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Marks *</label>
                  <Input
                    required type="number" min="0.5" step="0.5"
                    value={questionForm.marks}
                    onChange={(e) => setQuestionForm({ ...questionForm, marks: parseFloat(e.target.value) || 1 })}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Negative Marks</label>
                  <Input
                    type="number" min="0" step="0.5"
                    value={questionForm.negativeMarks}
                    onChange={(e) => setQuestionForm({ ...questionForm, negativeMarks: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>

              {/* MCQ Options */}
              {(questionForm.type === "mcq_single" || questionForm.type === "mcq_multi") && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)]">Options *</label>
                    <button
                      type="button"
                      onClick={addOption}
                      disabled={questionForm.options.length >= 10}
                      className="text-[11px] text-[#007AFF] font-heading font-600 hover:underline disabled:opacity-40"
                    >
                      + Add Option
                    </button>
                  </div>
                  {questionForm.options.length === 0 && (
                    <p className="text-xs text-[var(--color-ink-muted)] italic">Click "Add Option" to add answer choices.</p>
                  )}
                  <div className="space-y-2">
                    {questionForm.options.map((opt) => (
                      <div key={opt.id} className="flex items-center gap-2">
                        {questionForm.type === "mcq_single" ? (
                          <input
                            type="radio"
                            name="correct"
                            checked={questionForm.correctOptionIds.includes(opt.id)}
                            onChange={() => toggleCorrectOption(opt.id)}
                            title="Mark as correct"
                          />
                        ) : (
                          <input
                            type="checkbox"
                            checked={questionForm.correctOptionIds.includes(opt.id)}
                            onChange={() => toggleCorrectOption(opt.id)}
                            title="Mark as correct"
                          />
                        )}
                        <input
                          type="text"
                          value={opt.text}
                          onChange={(e) => updateOptionText(opt.id, e.target.value)}
                          placeholder="Option text..."
                          className="flex-1 h-8 px-2 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => removeOption(opt.id)}
                          className="text-[var(--color-danger)] hover:opacity-70"
                        >
                          <PiX size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                  {questionForm.options.length > 0 && (
                    <p className="text-[10px] text-[var(--color-ink-muted)] mt-1">
                      {questionForm.type === "mcq_single" ? "Select the correct option (radio)" : "Check all correct options (checkboxes)"}
                    </p>
                  )}
                </div>
              )}

              {/* Fill in blank */}
              {questionForm.type === "fill" && (
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Correct Answer *</label>
                  <Input
                    required
                    value={questionForm.correctAnswers[0] ?? ""}
                    onChange={(e) => setQuestionForm({ ...questionForm, correctAnswers: [e.target.value] })}
                    placeholder="Expected answer (case-insensitive match)"
                  />
                </div>
              )}

              {/* Code */}
              {questionForm.type === "code" && (
                <>
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Language</label>
                    <CustomSelect
                      value={questionForm.language}
                      onChange={(val) => setQuestionForm({ ...questionForm, language: val })}
                      options={LANGUAGE_OPTIONS}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">Expected Output (optional)</label>
                    <textarea
                      rows={3}
                      value={questionForm.expectedOutput}
                      onChange={(e) => setQuestionForm({ ...questionForm, expectedOutput: e.target.value })}
                      placeholder="Expected program output for teacher reference..."
                      className="w-full px-3 py-2 text-sm font-mono bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none resize-none"
                    />
                  </div>
                </>
              )}

              {/* Subjective */}
              {questionForm.type === "subjective" && (
                <div>
                  <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[var(--color-ink-muted)] mb-1">
                    Correct / Model Answer (for teacher reference &amp; grading)
                  </label>
                  <textarea
                    rows={3}
                    value={questionForm.correctAnswers[0] ?? ""}
                    onChange={(e) => setQuestionForm({ ...questionForm, correctAnswers: [e.target.value] })}
                    placeholder="Write the expected / model answer so teachers can compare during grading..."
                    className="w-full px-3 py-2 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none resize-none"
                  />
                </div>
              )}

              <div className="flex items-center gap-2 pt-2 border-t border-[var(--color-hairline)]">
                <Button variant="primary" size="md" className="flex-1" type="submit" disabled={questionSaving}>
                  {questionSaving ? "Saving..." : editingQuestion ? "Save Changes" : "Add to List →"}
                </Button>
                <Button variant="ghost" size="md" type="button" onClick={() => setShowQuestionModal(false)}>Cancel</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
