import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { resolveInstituteId } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import { BatchModel, MembershipModel, StudentModel, UserModel } from "@/lib/server/models";
import { createNotification } from "@/lib/server/notification-service";
import { generateAdmissionNumber } from "@/lib/server/student-service";
import mongoose from "mongoose";

const READ_ROLES = ["institute_owner", "admin", "counselor", "super_admin"];
const WRITE_ROLES = ["institute_owner", "admin", "super_admin"];

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view pending approvals.");
    }

    await ensureMongoConnected();
    const instId = resolveInstituteId(ctx);

    const pendingStudents = await StudentModel.find({
      instituteId: instId,
      status: "pending_approval",
    })
      .populate("requestedBatchId", "name code subject classLevel")
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    return pendingStudents.map((s: any) => ({
      id: s._id.toString(),
      requestId: s.admissionNumber,
      firstName: s.firstName,
      lastName: s.lastName,
      fullName: `${s.firstName} ${s.lastName}`.trim(),
      email: s.email || null,
      phone: s.phone,
      gender: s.gender,
      dateOfBirth: s.dateOfBirth ? s.dateOfBirth.toISOString() : null,
      address: s.address || null,
      guardianName: s.guardianName || null,
      guardianPhone: s.guardianPhone || null,
      guardianRelation: s.guardianRelation || null,
      requestedBatch: s.requestedBatchId
        ? {
            id: s.requestedBatchId._id.toString(),
            name: s.requestedBatchId.name,
            code: s.requestedBatchId.code || "",
            subject: s.requestedBatchId.subject || "",
            classLevel: s.requestedBatchId.classLevel || "",
          }
        : null,
      createdAt: s.createdAt ? s.createdAt.toISOString() : new Date().toISOString(),
    }));
  });
}

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!WRITE_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to approve/reject students.");
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Invalid JSON body.");
    }

    const { studentId, action, batchId, admissionNumber, rejectionReason } = body;

    if (!studentId || !mongoose.Types.ObjectId.isValid(studentId)) {
      throw ApiError.BadRequest("Invalid or missing studentId.");
    }
    if (action !== "approve" && action !== "reject") {
      throw ApiError.BadRequest("Action must be 'approve' or 'reject'.");
    }

    await ensureMongoConnected();
    const instId = resolveInstituteId(ctx);

    const student = await StudentModel.findOne({
      _id: new mongoose.Types.ObjectId(studentId),
      instituteId: instId,
    }).exec();

    if (!student) {
      throw ApiError.NotFound("Student registration request not found in this institute.");
    }

    if (student.status !== "pending_approval") {
      throw ApiError.BadRequest(`Student is already ${student.status}.`);
    }

    if (action === "approve") {
      // Determine final admission number
      let finalAdmNumber = (admissionNumber || "").trim();
      if (!finalAdmNumber || finalAdmNumber.startsWith("REQ-")) {
        finalAdmNumber = await generateAdmissionNumber(ctx);
      } else {
        const exists = await StudentModel.findOne({
          instituteId: instId,
          admissionNumber: finalAdmNumber,
          _id: { $ne: student._id },
        }).lean();
        if (exists) {
          throw ApiError.Conflict(`Admission number ${finalAdmNumber} is already in use.`);
        }
      }

      // Determine batch assignment
      const targetBatchId = batchId || student.requestedBatchId;
      let batchName: string | undefined;
      if (targetBatchId && mongoose.Types.ObjectId.isValid(targetBatchId)) {
        const batchObjId = new mongoose.Types.ObjectId(targetBatchId);
        const batchExists = await BatchModel.findOne({ _id: batchObjId, instituteId: instId }).exec();
        if (batchExists) {
          batchName = batchExists.name as string | undefined;
          student.batchHistory = [
            ...(student.batchHistory || []),
            {
              batchId: batchObjId,
              joinedAt: new Date(),
              reason: "Online registration approved",
            },
          ];
          // Add student to batch's studentIds array so the batch roster shows them
          await BatchModel.findByIdAndUpdate(batchObjId, {
            $addToSet: { studentIds: student._id },
            $inc: { enrolledCount: 1 },
          });
        }
      }

      student.status = "active";
      student.admissionNumber = finalAdmNumber;
      student.admissionDate = new Date();
      await student.save();

      // Activate User & Membership
      if (student.userId) {
        await UserModel.findByIdAndUpdate(student.userId, { status: "active" });
        await MembershipModel.findOneAndUpdate(
          { userId: student.userId, instituteId: instId },
          { status: "active" }
        );
      }

      // Notify the student that their admission was approved (non-fatal).
      if (student.userId) {
        try {
          await createNotification({
            instituteId: instId,
            recipientUserId: student.userId,
            type: "admission_approved",
            title: "Admission Approved 🎉",
            message: `Your admission to ${ctx.institute.name} has been approved. Admission No: ${finalAdmNumber}${batchName ? ", Batch: " + batchName : ""}`,
            link: "/portal",
            severity: "success",
          });
        } catch {}
      }

      return {
        approved: true,
        admissionNumber: finalAdmNumber,
        message: `Student ${student.firstName} ${student.lastName} successfully approved with Admission Number ${finalAdmNumber}.`,
      };
    }

    if (action === "reject") {
      student.status = "rejected";
      student.rejectionReason = rejectionReason?.trim() || "Application rejected by institute.";
      await student.save();

      if (student.userId) {
        await MembershipModel.findOneAndUpdate(
          { userId: student.userId, instituteId: instId },
          { status: "revoked" }
        );
      }

      // Notify the student that their application was rejected (non-fatal).
      if (student.userId) {
        try {
          await createNotification({
            instituteId: instId,
            recipientUserId: student.userId,
            type: "admission_rejected",
            title: "Application Update",
            message: `Your admission application has been reviewed. ${rejectionReason || "Please contact the institute for details."}`,
            severity: "warning",
          });
        } catch {}
      }

      return {
        rejected: true,
        message: `Registration request for ${student.firstName} ${student.lastName} has been rejected.`,
      };
    }
  });
}
