"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";

// ── Types ────────────────────────────────────────────────────────────────────

type ExamState = "pre_exam" | "active" | "submitted";

interface QuestionOption {
  id: string;
  text: string;
}

interface Question {
  _id: string;
  type: "mcq_single" | "mcq_multi" | "fill" | "code" | "subjective";
  text: string;
  marks: number;
  negativeMarks: number;
  order: number;
  options: QuestionOption[];
}

interface AttemptData {
  attemptId: string;
  startedAt: string;
  durationMinutes: number | null;
  allowedViolations: number;
  questions: Question[];
}

interface ExamMeta {
  title: string;
  subject: string;
  durationMinutes: number | null;
  instructions: string | null;
  totalMarks: number;
  passingMarks: number | null;
  showResultsImmediately: boolean;
  allowedViolations: number;
}

interface SubmitResult {
  submitted: boolean;
  showResults: boolean;
  totalMarksObtained: number;
  percentScore: number;
  totalMarks: number;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [
    h.toString().padStart(2, "0"),
    m.toString().padStart(2, "0"),
    s.toString().padStart(2, "0"),
  ].join(":");
}

// ── Main component ───────────────────────────────────────────────────────────

export default function TakeExamPage() {
  const params = useParams<{ id: string }>();
  const examId = params.id;
  const router = useRouter();

  // Page state
  const [examState, setExamState] = useState<ExamState>("pre_exam");
  const [examMeta, setExamMeta] = useState<ExamMeta | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [agreedToRules, setAgreedToRules] = useState(false);
  const [startLoading, setStartLoading] = useState(false);
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [saveToast, setSaveToast] = useState<"saved" | "error" | null>(null);

  // Active exam state
  const [attemptData, setAttemptData] = useState<AttemptData | null>(null);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({}); // questionId → answer string
  const [savedAnswers, setSavedAnswers] = useState<Record<string, string>>({}); // last saved state
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  // Anti-cheat
  const [violationCount, setViolationCount] = useState(0);
  const [showViolationOverlay, setShowViolationOverlay] = useState(false);
  const [violationDismissTimer, setViolationDismissTimer] = useState<ReturnType<typeof setTimeout> | null>(null);

  // Submit
  const [submitResult, setSubmitResult] = useState<SubmitResult | null>(null);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

  // Refs for stable callbacks
  const examStateRef = useRef<ExamState>("pre_exam");
  const examIdRef = useRef(examId);
  const violationCountRef = useRef(0);
  const allowedViolationsRef = useRef(3);
  const devtoolsDetectedRef = useRef(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const devtoolsTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const violationDismissRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep refs in sync
  useEffect(() => { examStateRef.current = examState; }, [examState]);
  useEffect(() => { violationCountRef.current = violationCount; }, [violationCount]);

  // ── Load exam metadata ────────────────────────────────────────────────────

  useEffect(() => {
    async function loadMeta() {
      try {
        const res = await fetch(`/api/portal/exams/${examId}`, { credentials: "include" });
        const json = await res.json() as {
          success: boolean;
          data?: ExamMeta;
          error?: { message: string };
        };
        if (json.success && json.data) {
          setExamMeta(json.data);
          allowedViolationsRef.current = json.data.allowedViolations ?? 3;
        } else {
          setMetaError(json.error?.message ?? "Failed to load exam");
        }
      } catch (e: unknown) {
        setMetaError(e instanceof Error ? e.message : "Failed to load exam");
      } finally {
        setMetaLoading(false);
      }
    }
    loadMeta();
  }, [examId]);

  // ── Record violation ──────────────────────────────────────────────────────

  const recordViolation = useCallback(
    async (type: string, detail?: string) => {
      if (examStateRef.current !== "active") return;
      try {
        const res = await fetch(`/api/portal/exams/${examIdRef.current}/proctor-event`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ type, detail }),
        });
        const json = await res.json() as {
          success: boolean;
          data?: { violationCount: number; shouldAutoSubmit: boolean };
        };
        if (json.success && json.data) {
          const { violationCount: newCount, shouldAutoSubmit } = json.data;
          setViolationCount(newCount);
          violationCountRef.current = newCount;
          if (shouldAutoSubmit) {
            await submitExam(true);
          } else {
            setShowViolationOverlay(true);
            if (violationDismissRef.current) clearTimeout(violationDismissRef.current);
            const t = setTimeout(() => {
              setShowViolationOverlay(false);
            }, 5000);
            violationDismissRef.current = t;
            setViolationDismissTimer(t);
          }
        }
      } catch {
        // silently fail — do not block exam
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // ── Submit exam ───────────────────────────────────────────────────────────

  const submitExam = useCallback(async (auto = false) => {
    if (examStateRef.current === "submitted") return;
    examStateRef.current = "submitted";
    // Clear timers
    if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current);
    if (devtoolsTimerRef.current) clearInterval(devtoolsTimerRef.current);
    if (violationDismissRef.current) clearTimeout(violationDismissRef.current);
    // Exit fullscreen
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
    try {
      const res = await fetch(`/api/portal/exams/${examIdRef.current}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ autoSubmitted: auto }),
      });
      const json = await res.json() as { success: boolean; data?: SubmitResult };
      if (json.success && json.data) {
        setSubmitResult(json.data);
      }
    } catch {
      // even on error, show submitted screen
    }
    setExamState("submitted");
    setShowSubmitConfirm(false);
  }, []);

  // ── Anti-cheat event listeners ────────────────────────────────────────────

  useEffect(() => {
    if (examState !== "active") return;

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        void recordViolation("fullscreen_exit");
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        void recordViolation("tab_switch");
      }
    };

    const handleWindowBlur = () => {
      void recordViolation("focus_loss");
    };

    const handleCopy = (e: Event) => {
      e.preventDefault();
      void recordViolation("copy_attempt");
    };

    const handleContextMenu = (e: Event) => {
      e.preventDefault();
      void recordViolation("context_menu");
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      const shift = e.shiftKey;

      // Block DevTools shortcuts
      if (ctrl && shift && (e.key === "I" || e.key === "i" || e.key === "J" || e.key === "j" || e.key === "C" || e.key === "c")) {
        e.preventDefault();
        void recordViolation("context_menu", "devtools_shortcut");
        return;
      }
      if (e.key === "F12") {
        e.preventDefault();
        void recordViolation("context_menu", "devtools_f12");
        return;
      }
      // Block copy/cut/paste/select-all/view-source/save/print
      if (ctrl && (e.key === "c" || e.key === "C")) { e.preventDefault(); return; }
      if (ctrl && (e.key === "v" || e.key === "V")) { e.preventDefault(); return; }
      if (ctrl && (e.key === "x" || e.key === "X")) { e.preventDefault(); return; }
      if (ctrl && (e.key === "a" || e.key === "A")) { e.preventDefault(); return; }
      if (ctrl && (e.key === "u" || e.key === "U")) { e.preventDefault(); return; }
      if (ctrl && (e.key === "s" || e.key === "S")) { e.preventDefault(); return; }
      if (ctrl && (e.key === "p" || e.key === "P")) { e.preventDefault(); return; }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("copy", handleCopy);
    document.addEventListener("cut", handleCopy);
    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("keydown", handleKeyDown);

    // DevTools size detection
    devtoolsTimerRef.current = setInterval(() => {
      const widthDiff = window.outerWidth - window.innerWidth;
      const heightDiff = window.outerHeight - window.innerHeight;
      if (widthDiff > 160 || heightDiff > 160) {
        if (!devtoolsDetectedRef.current) {
          devtoolsDetectedRef.current = true;
          void recordViolation("devtools");
        }
      } else {
        devtoolsDetectedRef.current = false;
      }
    }, 2000);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("copy", handleCopy);
      document.removeEventListener("cut", handleCopy);
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("keydown", handleKeyDown);
      if (devtoolsTimerRef.current) clearInterval(devtoolsTimerRef.current);
    };
  }, [examState, recordViolation]);

  // ── Timer countdown ───────────────────────────────────────────────────────

  useEffect(() => {
    if (examState !== "active" || timeLeft === null) return;
    if (timeLeft <= 0) {
      void submitExam(true);
      return;
    }
    const t = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(t);
          void submitExam(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [examState, timeLeft, submitExam]);

  // ── Auto-save ─────────────────────────────────────────────────────────────

  useEffect(() => {
    if (examState !== "active" || !attemptData) return;
    autoSaveTimerRef.current = setInterval(() => {
      const q = attemptData.questions[currentQIndex];
      if (!q) return;
      const current = answers[q._id] ?? "";
      const saved = savedAnswers[q._id] ?? "";
      if (current !== saved) {
        void saveAnswer(q._id, current);
      }
    }, 10_000);
    return () => {
      if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examState, currentQIndex, answers, savedAnswers, attemptData]);

  // ── Save answer to API ────────────────────────────────────────────────────

  const saveAnswer = useCallback(async (questionId: string, answer: string) => {
    setSavingAnswer(true);
    setSaveToast(null);
    try {
      const res = await fetch(`/api/portal/exams/${examIdRef.current}/answer`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ questionId, answer }),
      });
      if (res.ok) {
        setSavedAnswers((prev) => ({ ...prev, [questionId]: answer }));
        setSaveToast("saved");
        setTimeout(() => setSaveToast(null), 2000);
      } else {
        setSaveToast("error");
      }
    } catch {
      setSaveToast("error");
    } finally {
      setSavingAnswer(false);
    }
  }, []);

  // ── Save & navigate ───────────────────────────────────────────────────────

  const handleSaveAndNext = useCallback(async () => {
    if (!attemptData) return;
    const q = attemptData.questions[currentQIndex];
    if (!q) return;
    const answer = answers[q._id] ?? "";
    await saveAnswer(q._id, answer);
    if (currentQIndex < attemptData.questions.length - 1) {
      setCurrentQIndex((i) => i + 1);
    }
  }, [attemptData, currentQIndex, answers, saveAnswer]);

  const handlePrevious = useCallback(() => {
    setCurrentQIndex((i) => Math.max(0, i - 1));
  }, []);

  // ── Start exam ────────────────────────────────────────────────────────────

  async function handleStartExam() {
    if (!agreedToRules) return;
    setStartLoading(true);
    try {
      const res = await fetch(`/api/portal/exams/${examId}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      const json = await res.json() as {
        success: boolean;
        data?: AttemptData;
        error?: { message: string };
      };
      if (!json.success || !json.data) {
        alert(json.error?.message ?? "Failed to start exam");
        return;
      }
      setAttemptData(json.data);
      allowedViolationsRef.current = json.data.allowedViolations;
      if (json.data.durationMinutes) {
        setTimeLeft(json.data.durationMinutes * 60);
      }
      // Enter fullscreen
      await document.documentElement.requestFullscreen().catch(() => {});
      setExamState("active");
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : "Failed to start exam");
    } finally {
      setStartLoading(false);
    }
  }

  // ── Cleanup on unmount ────────────────────────────────────────────────────

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current);
      if (devtoolsTimerRef.current) clearInterval(devtoolsTimerRef.current);
      if (violationDismissRef.current) clearTimeout(violationDismissRef.current);
      if (violationDismissTimer) clearTimeout(violationDismissTimer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Render: loading/error ─────────────────────────────────────────────────

  if (metaLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-canvas)]">
        <div className="text-sm text-[var(--color-ink-muted)]">Loading exam...</div>
      </div>
    );
  }

  if (metaError || !examMeta) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-canvas)]">
        <div className="text-sm text-[var(--color-danger)]">{metaError ?? "Exam not found"}</div>
      </div>
    );
  }

  // ── Render: submitted ─────────────────────────────────────────────────────

  if (examState === "submitted") {
    const passed =
      submitResult && examMeta.passingMarks !== null
        ? submitResult.totalMarksObtained >= examMeta.passingMarks
        : null;

    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-canvas)] p-4">
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8 max-w-md w-full text-center shadow-lg">
          <div className="text-4xl mb-4">🎉</div>
          <h2 className="font-heading font-700 text-xl text-[var(--color-ink)] mb-2">
            Test Submitted!
          </h2>

          {submitResult?.showResults ? (
            <div className="space-y-3">
              <p className="text-[var(--color-ink-secondary)] text-sm">
                You scored{" "}
                <strong className="text-[var(--color-ink)]">
                  {submitResult.totalMarksObtained} / {submitResult.totalMarks}
                </strong>
                {" "}({submitResult.percentScore.toFixed(1)}%)
              </p>
              {passed !== null && (
                <span
                  className="inline-block text-xs font-heading font-600 px-3 py-1 rounded-full"
                  style={{
                    backgroundColor: passed
                      ? "color-mix(in srgb, var(--color-success) 15%, transparent)"
                      : "color-mix(in srgb, var(--color-danger) 15%, transparent)",
                    color: passed ? "var(--color-success)" : "var(--color-danger)",
                  }}
                >
                  {passed ? "Passed ✓" : "Failed"}
                </span>
              )}
            </div>
          ) : (
            <p className="text-[var(--color-ink-secondary)] text-sm">
              Your teacher will review and announce results.
            </p>
          )}

          <button
            onClick={() => router.push("/portal/exams")}
            className="btn btn-primary mt-6 w-full py-3"
          >
            Back to Tests
          </button>
        </div>
      </div>
    );
  }

  // ── Render: pre-exam ──────────────────────────────────────────────────────

  if (examState === "pre_exam") {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)] flex items-start justify-center p-4 pt-8">
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-6 max-w-lg w-full shadow-lg">
          {/* Exam info */}
          <h1 className="font-heading font-700 text-xl text-[var(--color-ink)]">
            {examMeta.title}
          </h1>
          <p className="text-sm text-[var(--color-ink-muted)] mt-1">{examMeta.subject}</p>

          <div className="flex flex-wrap gap-3 mt-4">
            <div className="text-xs bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded px-3 py-1.5">
              <span className="text-[var(--color-ink-muted)]">Duration: </span>
              <strong className="text-[var(--color-ink)]">
                {examMeta.durationMinutes ? `${examMeta.durationMinutes} minutes` : "No time limit"}
              </strong>
            </div>
            <div className="text-xs bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded px-3 py-1.5">
              <span className="text-[var(--color-ink-muted)]">Total marks: </span>
              <strong className="text-[var(--color-ink)]">{examMeta.totalMarks}</strong>
            </div>
          </div>

          {examMeta.instructions && (
            <div className="mt-4 p-3 bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded text-sm text-[var(--color-ink-secondary)] leading-relaxed">
              {examMeta.instructions}
            </div>
          )}

          {/* Anti-cheat rules */}
          <div className="mt-5">
            <h3 className="font-heading font-600 text-sm text-[var(--color-ink)] mb-2">
              Exam Rules &amp; Anti-Cheat Policy
            </h3>
            <ul className="space-y-1.5 text-xs text-[var(--color-ink-secondary)]">
              {[
                "Full-screen mode is required throughout the test.",
                "Switching tabs or windows is not allowed.",
                "Copy and paste is disabled during the exam.",
                "Right-click is disabled during the exam.",
                "DevTools access is monitored.",
                `You are allowed a maximum of ${examMeta.allowedViolations} violation(s). Exceeding this limit will auto-submit your exam.`,
              ].map((rule) => (
                <li key={rule} className="flex items-start gap-2">
                  <span className="text-[var(--color-danger)] mt-0.5">•</span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Agree checkbox */}
          <label className="flex items-start gap-3 mt-5 cursor-pointer">
            <input
              type="checkbox"
              checked={agreedToRules}
              onChange={(e) => setAgreedToRules(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[var(--color-info)] flex-shrink-0"
            />
            <span className="text-xs text-[var(--color-ink-secondary)]">
              I understand and agree to the exam rules stated above.
            </span>
          </label>

          {/* Start button */}
          <button
            onClick={handleStartExam}
            disabled={!agreedToRules || startLoading}
            className="w-full mt-5 py-3 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white font-heading font-600 text-sm shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {startLoading ? "Starting..." : "Start Test & Enter Fullscreen"}
          </button>
        </div>
      </div>
    );
  }

  // ── Render: active exam ───────────────────────────────────────────────────

  const questions = attemptData?.questions ?? [];
  const currentQ = questions[currentQIndex];
  const currentAnswer = currentQ ? (answers[currentQ._id] ?? "") : "";

  function handleAnswerChange(value: string) {
    if (!currentQ) return;
    setAnswers((prev) => ({ ...prev, [currentQ._id]: value }));
  }

  function handleMultiCheck(optionId: string, checked: boolean) {
    if (!currentQ) return;
    const existing = currentAnswer ? currentAnswer.split(",").filter(Boolean) : [];
    const updated = checked
      ? [...existing, optionId].sort()
      : existing.filter((id) => id !== optionId);
    handleAnswerChange(updated.join(","));
  }

  const isTimeCritical = timeLeft !== null && timeLeft < 300;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-canvas)] select-none">
      {/* ── Top bar ──────────────────────────────────────────────────────── */}
      <div className="bg-[var(--color-sidebar-bg)] border-b border-[var(--color-sidebar-hairline)] px-4 h-14 flex items-center justify-between gap-4 flex-shrink-0 sticky top-0 z-20">
        <span className="font-heading font-600 text-sm text-white truncate max-w-[40%]">
          {examMeta.title}
        </span>

        <div className="flex items-center gap-3 flex-shrink-0">
          {timeLeft !== null && (
            <div
              className="font-mono text-sm font-600 px-3 py-1 rounded"
              style={{
                color: isTimeCritical ? "#FF3B30" : "white",
                backgroundColor: isTimeCritical
                  ? "rgba(255,59,48,0.15)"
                  : "rgba(255,255,255,0.08)",
              }}
            >
              {formatTime(timeLeft)}
            </div>
          )}

          <button
            onClick={() => setShowSubmitConfirm(true)}
            className="bg-[#16A34A] hover:bg-[#15803D] text-white font-heading font-600 text-xs px-3.5 py-1.5 rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            Submit Test
          </button>
        </div>
      </div>

      {/* ── Body ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">
        {/* ── Left sidebar: question navigation ──────────────────────────── */}
        <div className="hidden sm:flex flex-col w-48 flex-shrink-0 bg-[var(--color-surface)] border-r border-[var(--color-hairline)] overflow-y-auto p-3">
          <p className="text-[10px] font-heading font-600 text-[var(--color-ink-muted)] uppercase tracking-wide mb-2">
            Questions
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {questions.map((q, idx) => {
              const isAnswered = !!(answers[q._id]);
              const isCurrent = idx === currentQIndex;
              return (
                <button
                  key={q._id}
                  onClick={async () => {
                    // Save current answer before navigating
                    if (currentQ) {
                      await saveAnswer(currentQ._id, answers[currentQ._id] ?? "");
                    }
                    setCurrentQIndex(idx);
                  }}
                  className="w-8 h-8 rounded text-xs font-heading font-600 transition-colors"
                  style={{
                    backgroundColor: isCurrent
                      ? "var(--color-info)"
                      : isAnswered
                      ? "rgba(var(--color-info-rgb, 59,130,246), 0.15)"
                      : "var(--color-canvas)",
                    color: isCurrent
                      ? "white"
                      : isAnswered
                      ? "var(--color-info)"
                      : "var(--color-ink-muted)",
                    border: isCurrent
                      ? "2px solid var(--color-info)"
                      : "1px solid var(--color-hairline)",
                  }}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-4 space-y-1.5">
            {[
              { color: "var(--color-info)", label: "Current" },
              { color: "rgba(59,130,246,0.15)", label: "Answered", textColor: "var(--color-info)" },
              { color: "var(--color-canvas)", label: "Not answered" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-1.5">
                <span
                  className="w-3 h-3 rounded-sm border border-[var(--color-hairline)] flex-shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-[9px] text-[var(--color-ink-muted)]">{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Main question area ──────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {currentQ ? (
            <div className="max-w-2xl mx-auto space-y-5">
              {/* Question header */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-heading font-600 text-[var(--color-ink-muted)] uppercase tracking-wide">
                    Question {currentQIndex + 1} of {questions.length}
                  </span>
                  <span
                    className="ml-2 text-[10px] font-heading font-600 px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: "color-mix(in srgb, var(--color-info) 15%, transparent)",
                      color: "var(--color-info)",
                    }}
                  >
                    {currentQ.marks} mark{currentQ.marks !== 1 ? "s" : ""}
                  </span>
                </div>
                <span
                  className="text-[10px] font-heading font-600 uppercase px-2 py-0.5 rounded"
                  style={{
                    backgroundColor: "var(--color-canvas)",
                    color: "var(--color-ink-muted)",
                    border: "1px solid var(--color-hairline)",
                  }}
                >
                  {currentQ.type.replace("_", " ")}
                </span>
              </div>

              {/* Question text */}
              <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4">
                <p className="text-sm text-[var(--color-ink)] leading-relaxed whitespace-pre-wrap">
                  {currentQ.text}
                </p>
              </div>

              {/* Answer input */}
              <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 space-y-3">
                <p className="text-xs font-heading font-600 text-[var(--color-ink-muted)] uppercase tracking-wide mb-2">
                  Your Answer
                </p>

                {currentQ.type === "mcq_single" && (
                  <ul className="space-y-2">
                    {currentQ.options.map((opt) => (
                      <li key={opt.id}>
                        <label className="flex items-start gap-3 cursor-pointer p-2 rounded hover:bg-[var(--color-canvas)] transition-colors">
                          <input
                            type="radio"
                            name={`q-${currentQ._id}`}
                            value={opt.id}
                            checked={currentAnswer === opt.id}
                            onChange={() => handleAnswerChange(opt.id)}
                            className="mt-0.5 w-4 h-4 flex-shrink-0 accent-[var(--color-info)]"
                          />
                          <span className="text-sm text-[var(--color-ink)]">{opt.text}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}

                {currentQ.type === "mcq_multi" && (
                  <ul className="space-y-2">
                    {currentQ.options.map((opt) => {
                      const selected = currentAnswer.split(",").filter(Boolean);
                      return (
                        <li key={opt.id}>
                          <label className="flex items-start gap-3 cursor-pointer p-2 rounded hover:bg-[var(--color-canvas)] transition-colors">
                            <input
                              type="checkbox"
                              value={opt.id}
                              checked={selected.includes(opt.id)}
                              onChange={(e) => handleMultiCheck(opt.id, e.target.checked)}
                              className="mt-0.5 w-4 h-4 flex-shrink-0 accent-[var(--color-info)]"
                            />
                            <span className="text-sm text-[var(--color-ink)]">{opt.text}</span>
                          </label>
                        </li>
                      );
                    })}
                    <p className="text-[10px] text-[var(--color-ink-muted)] pt-1">
                      Select all correct options.
                    </p>
                  </ul>
                )}

                {currentQ.type === "fill" && (
                  <input
                    type="text"
                    value={currentAnswer}
                    onChange={(e) => handleAnswerChange(e.target.value)}
                    placeholder="Type your answer here..."
                    className="w-full border border-[var(--color-hairline)] rounded px-3 py-2 text-sm text-[var(--color-ink)] bg-[var(--color-canvas)] focus:outline-none focus:ring-2 focus:ring-[var(--color-info)]"
                  />
                )}

                {currentQ.type === "code" && (
                  <textarea
                    value={currentAnswer}
                    onChange={(e) => handleAnswerChange(e.target.value)}
                    placeholder="// Write your code here..."
                    spellCheck={false}
                    className="w-full border border-[var(--color-hairline)] rounded px-3 py-2 text-sm text-[var(--color-ink)] bg-[var(--color-canvas)] focus:outline-none focus:ring-2 focus:ring-[var(--color-info)] resize-y"
                    style={{ fontFamily: "monospace", minHeight: "200px" }}
                  />
                )}

                {currentQ.type === "subjective" && (
                  <div>
                    <textarea
                      value={currentAnswer}
                      onChange={(e) => handleAnswerChange(e.target.value)}
                      placeholder="Write your answer here..."
                      className="w-full border border-[var(--color-hairline)] rounded px-3 py-2 text-sm text-[var(--color-ink)] bg-[var(--color-canvas)] focus:outline-none focus:ring-2 focus:ring-[var(--color-info)] resize-y"
                      style={{ minHeight: "150px" }}
                    />
                    <p className="text-[10px] text-[var(--color-ink-muted)] mt-1 text-right">
                      {currentAnswer.trim().split(/\s+/).filter(Boolean).length} words
                    </p>
                  </div>
                )}
              </div>

              {/* Navigation buttons */}
              <div className="flex items-center justify-between gap-3">
                <button
                  onClick={handlePrevious}
                  disabled={currentQIndex === 0}
                  className="bg-[var(--color-surface)] border border-[var(--color-hairline)] text-[var(--color-ink)] hover:bg-[var(--color-canvas)] font-heading font-600 text-xs px-4 py-2 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  ← Previous
                </button>
                <div className="flex items-center gap-3">
                  {saveToast === "saved" && (
                    <span className="text-xs font-heading font-600 text-[#16A34A]">
                      Saved ✓
                    </span>
                  )}
                  {saveToast === "error" && (
                    <span className="text-xs font-heading font-600 text-[#DC2626]">
                      Save failed — retry
                    </span>
                  )}
                  <button
                    onClick={handleSaveAndNext}
                    disabled={savingAnswer}
                    className="bg-[#007AFF] hover:bg-[#0066D6] text-white font-heading font-600 text-xs px-5 py-2 rounded-lg shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {savingAnswer
                      ? "Saving..."
                      : currentQIndex < questions.length - 1
                      ? "Save & Next →"
                      : "Save Answer"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-sm text-[var(--color-ink-muted)] text-center py-20">
              No questions found.
            </div>
          )}
        </div>
      </div>

      {/* ── Mobile question nav strip ─────────────────────────────────────── */}
      <div className="sm:hidden bg-[var(--color-surface)] border-t border-[var(--color-hairline)] px-3 py-2 flex gap-1.5 overflow-x-auto flex-shrink-0">
        {questions.map((q, idx) => {
          const isAnswered = !!(answers[q._id]);
          const isCurrent = idx === currentQIndex;
          return (
            <button
              key={q._id}
              onClick={() => setCurrentQIndex(idx)}
              className="w-8 h-8 rounded text-xs font-heading font-600 flex-shrink-0 transition-colors"
              style={{
                backgroundColor: isCurrent
                  ? "var(--color-info)"
                  : isAnswered
                  ? "rgba(59,130,246,0.15)"
                  : "var(--color-canvas)",
                color: isCurrent
                  ? "white"
                  : isAnswered
                  ? "var(--color-info)"
                  : "var(--color-ink-muted)",
                border: isCurrent
                  ? "2px solid var(--color-info)"
                  : "1px solid var(--color-hairline)",
              }}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      {/* ── Submit confirm dialog ─────────────────────────────────────────── */}
      {showSubmitConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-6 max-w-sm w-full shadow-xl">
            <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">
              Submit Test?
            </h3>
            <p className="text-sm text-[var(--color-ink-secondary)] mt-2">
              You have answered{" "}
              {Object.keys(answers).filter((k) => answers[k]).length} of {questions.length} questions.
              Are you sure you want to submit?
            </p>
            <div className="flex gap-3 mt-5">
              <button
                onClick={() => setShowSubmitConfirm(false)}
                className="btn flex-1 text-xs py-2.5"
              >
                Continue Test
              </button>
              <button
                onClick={() => void submitExam(false)}
                className="btn btn-primary flex-1 text-xs py-2.5"
              >
                Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Violation overlay ─────────────────────────────────────────────── */}
      {showViolationOverlay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div
            className="rounded-[var(--radius-md)] p-6 max-w-sm w-full shadow-xl text-center"
            style={{
              backgroundColor: "var(--color-surface)",
              border: "2px solid var(--color-danger)",
            }}
          >
            <div className="text-3xl mb-3">⚠️</div>
            <h3
              className="font-heading font-700 text-base mb-2"
              style={{ color: "var(--color-danger)" }}
            >
              Violation Warning
            </h3>
            <p className="text-sm text-[var(--color-ink-secondary)]">
              <strong className="text-[var(--color-ink)]">
                {violationCount} of {examMeta.allowedViolations}
              </strong>{" "}
              violations recorded. Exceeding the limit will auto-submit your exam.
            </p>
            <button
              onClick={() => {
                setShowViolationOverlay(false);
                void document.documentElement.requestFullscreen().catch(() => {});
              }}
              className="btn btn-primary mt-4 w-full py-2.5 text-xs"
            >
              Return to Fullscreen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
