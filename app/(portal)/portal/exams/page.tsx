"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDate } from "@/lib/utils";

interface ExamCard {
  id: string;
  title: string;
  subject: string;
  batchName: string | null;
  examDate: string | null;
  durationMinutes: number | null;
  totalMarks: number;
  passingMarks: number | null;
  showResultsImmediately: boolean;
  attemptStatus: "not_started" | "in_progress" | "submitted";
  totalMarksObtained?: number;
  percentScore?: number;
}

export default function PortalExamsPage() {
  const router = useRouter();
  const [exams, setExams] = useState<ExamCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/portal/exams", { credentials: "include" });
        const json = await res.json() as { success: boolean; data?: ExamCard[]; error?: { message: string } };
        if (json.success) {
          setExams(json.data ?? []);
        } else {
          setError(json.error?.message ?? "Failed to load exams");
        }
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Failed to load exams");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="space-y-5">
        <div>
          <div className="h-7 w-32 bg-[var(--color-hairline)] rounded animate-pulse" />
          <div className="h-4 w-56 bg-[var(--color-hairline)] rounded animate-pulse mt-2" />
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5 animate-pulse"
            >
              <div className="h-5 w-48 bg-[var(--color-hairline)] rounded mb-2" />
              <div className="h-3 w-32 bg-[var(--color-hairline)] rounded mb-4" />
              <div className="h-9 w-28 bg-[var(--color-hairline)] rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-10 text-center text-sm text-[var(--color-danger)]">{error}</div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-heading font-700 text-[22px] text-[var(--color-ink)]">Exams</h2>
        <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
          Your upcoming and past tests
        </p>
      </div>

      {exams.length === 0 ? (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-12 text-center">
          <p className="text-sm text-[var(--color-ink-muted)]">No tests available right now.</p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1">
            Tests assigned to your batch will appear here once published.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {exams.map((exam) => (
            <ExamCardItem
              key={exam.id}
              exam={exam}
              isStarting={startingId === exam.id}
              onStart={() => {
                setStartingId(exam.id);
                router.push(`/portal/exams/${exam.id}/take`);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ExamCardItem({
  exam,
  isStarting,
  onStart,
}: {
  exam: ExamCard;
  isStarting: boolean;
  onStart: () => void;
}) {
  const statusColor =
    exam.attemptStatus === "submitted"
      ? "var(--color-success)"
      : exam.attemptStatus === "in_progress"
      ? "#F59E0B"
      : "var(--color-info)";

  const statusLabel =
    exam.attemptStatus === "submitted"
      ? "Submitted ✓"
      : exam.attemptStatus === "in_progress"
      ? "In Progress"
      : "Not Started";

  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5">
      {/* Header row */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-heading font-600 text-sm text-[var(--color-ink)] truncate">
            {exam.title}
          </p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
            {exam.subject}
            {exam.batchName ? ` · ${exam.batchName}` : ""}
          </p>
        </div>
        <span
          className="text-[10px] font-heading font-600 px-2 py-0.5 rounded-full whitespace-nowrap flex-shrink-0"
          style={{
            backgroundColor: `color-mix(in srgb, ${statusColor} 15%, transparent)`,
            color: statusColor,
          }}
        >
          {statusLabel}
        </span>
      </div>

      {/* Meta row */}
      <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-[var(--color-ink-muted)]">
        {exam.examDate && (
          <span>{formatDate(exam.examDate)}</span>
        )}
        <span>
          {exam.durationMinutes ? `${exam.durationMinutes} min` : "No time limit"}
        </span>
        <span>{exam.totalMarks} marks</span>
      </div>

      {/* Score row for submitted */}
      {exam.attemptStatus === "submitted" && exam.showResultsImmediately && exam.totalMarksObtained !== undefined && (
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs text-[var(--color-ink-secondary)]">
            Score:{" "}
            <strong className="text-[var(--color-ink)]">
              {exam.totalMarksObtained} / {exam.totalMarks}
            </strong>
          </span>
          {exam.percentScore !== undefined && (
            <span
              className="text-xs font-heading font-600"
              style={{
                color:
                  exam.percentScore >= 80
                    ? "var(--color-success)"
                    : exam.percentScore >= 60
                    ? "var(--color-gold-text)"
                    : "var(--color-danger)",
              }}
            >
              ({exam.percentScore.toFixed(1)}%)
            </span>
          )}
        </div>
      )}

      {/* Action */}
      <div className="mt-4">
        {exam.attemptStatus === "not_started" && (
          <button
            onClick={onStart}
            disabled={isStarting}
            className="inline-flex items-center gap-2 bg-[#007AFF] hover:bg-[#0066D6] text-white font-heading font-600 text-xs px-4 py-2 rounded-lg shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
          >
            {isStarting ? "Starting..." : "Start Test"}
          </button>
        )}
        {exam.attemptStatus === "in_progress" && (
          <button
            onClick={onStart}
            disabled={isStarting}
            className="inline-flex items-center gap-2 bg-[#F59E0B] hover:bg-[#D97706] text-white font-heading font-600 text-xs px-4 py-2 rounded-lg shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
          >
            {isStarting ? "Starting..." : "Resume Test"}
          </button>
        )}
        {exam.attemptStatus === "submitted" && (
          <span
            className="inline-flex items-center gap-1 text-xs font-heading font-600 px-3 py-1.5 rounded-full"
            style={{
              backgroundColor: "color-mix(in srgb, var(--color-success) 15%, transparent)",
              color: "var(--color-success)",
            }}
          >
            Submitted ✓
          </span>
        )}
      </div>
    </div>
  );
}
