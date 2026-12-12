import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { ExamModel, StudentModel } from "@/lib/server/models";
import { withInstituteScope, resolveInstituteId } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import { triggerInstituteWhatsAppAlert } from "@/lib/server/whatsapp-alerts";
import { getServerEnv } from "@/lib/server/env";
import mongoose from "mongoose";

const WRITE_ROLES = ["institute_owner", "admin", "teacher", "super_admin"];

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to publish results.");
    }

    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw ApiError.NotFound("Exam not found.");
    }

    await ensureMongoConnected();

    const exam = await ExamModel.findOne(
      withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(id) })
    )
      .lean()
      .exec();

    if (!exam) {
      throw ApiError.NotFound("Exam not found.");
    }

    // Already published — return early without re-sending notifications
    if ((exam as any).resultsPublished) {
      return { resultsPublished: true, notifiedCount: 0 };
    }

    // Mark results as published
    await ExamModel.findOneAndUpdate(
      withInstituteScope(ctx, { _id: new mongoose.Types.ObjectId(id) }),
      {
        $set: {
          resultsPublished: true,
          resultsPublishedAt: new Date(),
        },
      },
      { new: true }
    ).exec();

    // Fire WhatsApp notifications — fire-and-forget, never fails the request
    let notifiedCount = 0;
    const results: any[] = (exam as any).results || [];

    if (results.length > 0) {
      const instituteId = resolveInstituteId(ctx).toString();
      const instituteName = (ctx.institute as any)?.name || "Institute";
      const examTitle = (exam as any).title || "Test";
      const totalMarks = Number((exam as any).totalMarks || 100);
      const passingMarks = Number((exam as any).passingMarks || 0);
      const appUrl = getServerEnv().NEXT_PUBLIC_APP_URL;

      void (async () => {
        try {
          const studentIds = results
            .filter((r) => r.studentId)
            .map((r) => r.studentId);

          const students = (await StudentModel.find({
            _id: { $in: studentIds },
            instituteId: ctx.institute._id,
          })
            .select("_id firstName lastName phone guardianPhone")
            .lean()
            .exec()) as any[];

          const studentMap = new Map(students.map((s) => [String(s._id), s]));

          for (const r of results) {
            const s = studentMap.get(String(r.studentId));
            if (!s) continue;

            const studentName =
              `${s.firstName || ""} ${s.lastName || ""}`.trim() || "Student";
            const marksObtained = r.isAbsent ? 0 : Number(r.marksObtained ?? 0);
            const statusText = r.isAbsent
              ? "Absent"
              : marksObtained >= passingMarks
              ? "Pass"
              : "Fail";

            const portalUrl = `${appUrl}/portal/results`;

            const studentMessage =
              `📊 *Result Published — ${examTitle}*\n\n` +
              `Dear ${studentName},\n` +
              `Your result for *${examTitle}* has been published by ${instituteName}.\n\n` +
              `🎯 Score: ${marksObtained}/${totalMarks}\n` +
              `✅ Status: ${statusText}\n\n` +
              `Login to view your detailed result:\n` +
              `${portalUrl}\n\n` +
              `— ${instituteName}`;

            const guardianMessage =
              `📊 *Result Published — ${examTitle}*\n\n` +
              `Dear Parent/Guardian of ${studentName},\n` +
              `Your result for *${examTitle}* has been published by ${instituteName}.\n\n` +
              `🎯 Score: ${marksObtained}/${totalMarks}\n` +
              `✅ Status: ${statusText}\n\n` +
              `Login to view your detailed result:\n` +
              `${portalUrl}\n\n` +
              `— ${instituteName}`;

            // Send to student
            if (s.phone) {
              const sent = await triggerInstituteWhatsAppAlert({
                instituteId,
                ruleKey: "resultAlert",
                phone: s.phone,
                message: studentMessage,
              });
              if (sent) notifiedCount++;
            }

            // Send to guardian if different from student phone
            if (
              s.guardianPhone &&
              s.guardianPhone !== s.phone
            ) {
              await triggerInstituteWhatsAppAlert({
                instituteId,
                ruleKey: "resultAlert",
                phone: s.guardianPhone,
                message: guardianMessage,
              });
            }
          }
        } catch {
          // fire-and-forget — never propagate
        }
      })();
    }

    return { resultsPublished: true, notifiedCount };
  });
}
