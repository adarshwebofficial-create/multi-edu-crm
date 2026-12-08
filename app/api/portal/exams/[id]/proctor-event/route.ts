import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth";
import { getOwnStudent } from "@/lib/server/portal-service";
import { ExamAttemptModel, ExamModel } from "@/lib/server/models";
import { ensureMongoConnected } from "@/lib/server/db";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import mongoose from "mongoose";

export const dynamic = "force-dynamic";

const VALID_EVENT_TYPES = [
  "tab_switch",
  "fullscreen_exit",
  "copy_attempt",
  "focus_loss",
  "context_menu",
  "devtools",
] as const;

type ProctoringEventType = (typeof VALID_EVENT_TYPES)[number];

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuth();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw ApiError.NotFound("Exam not found.");
    }

    await ensureMongoConnected();
    const student = await getOwnStudent(ctx);

    const body = await req.json();
    const eventType: ProctoringEventType = body.type;
    if (!VALID_EVENT_TYPES.includes(eventType)) {
      throw ApiError.BadRequest(`Invalid event type. Must be one of: ${VALID_EVENT_TYPES.join(", ")}`);
    }

    const attempt = await ExamAttemptModel.findOne({
      examId: new mongoose.Types.ObjectId(id),
      studentId: student._id,
      instituteId: ctx.institute._id,
    }).exec();

    if (!attempt) {
      throw ApiError.NotFound("No active attempt found for this exam.");
    }
    if (attempt.isSubmitted) {
      throw ApiError.Conflict("This exam has already been submitted.");
    }

    // Load exam for allowedViolations
    const exam = await ExamModel.findOne({
      _id: new mongoose.Types.ObjectId(id),
      instituteId: ctx.institute._id,
    }).lean().exec();

    // Push suspicious event
    attempt.suspiciousEvents.push({
      type: eventType,
      timestamp: new Date(),
      detail: body.detail ?? undefined,
    });

    // Increment matching counter
    if (eventType === "tab_switch") {
      attempt.tabSwitchCount += 1;
    } else if (eventType === "fullscreen_exit") {
      attempt.fullscreenExitCount += 1;
    }

    // Recompute violationCount = tabSwitchCount + fullscreenExitCount + other violations
    // All event types count as violations
    const otherViolations = attempt.suspiciousEvents.filter(
      (e) => e.type !== "tab_switch" && e.type !== "fullscreen_exit"
    ).length;
    attempt.violationCount = attempt.tabSwitchCount + attempt.fullscreenExitCount + otherViolations;

    await attempt.save();

    const allowedViolations = (exam as any)?.allowedViolations ?? 3;
    const shouldAutoSubmit = attempt.violationCount >= allowedViolations;

    return {
      violationCount: attempt.violationCount,
      shouldAutoSubmit,
    };
  });
}
