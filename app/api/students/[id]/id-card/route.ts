import { NextRequest } from "next/server";
import mongoose from "mongoose";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { StudentModel, InstituteModel, BatchModel } from "@/lib/server/models";
import { hasPlanFeature } from "@/lib/plans";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (
      !hasPlanFeature(
        ctx.institute.subscriptionPlan,
        ctx.institute.subscriptionStatus,
        ctx.institute.subscriptionExpiresAt,
        "idCardGenerator"
      )
    ) {
      throw ApiError.Forbidden(
        "Student ID Card Generator is available on the Pro Enterprise plan (₹100/mo). Please upgrade to unlock ID cards.",
        { code: "E_PLAN_LIMIT_REACHED" }
      );
    }
    await ensureMongoConnected();
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw ApiError.BadRequest("Invalid student ID.");
    }

    const student = await StudentModel.findOne({
      _id: new mongoose.Types.ObjectId(id),
      instituteId: ctx.institute._id,
    })
      .lean()
      .exec();

    if (!student) {
      throw ApiError.NotFound("Student not found.");
    }

    const institute = await InstituteModel.findById(ctx.institute._id).lean().exec();

    const batches = await BatchModel.find({
      instituteId: ctx.institute._id,
      studentIds: student._id,
    })
      .select("_id name course timing")
      .lean()
      .exec();

    return {
      student: {
        id: student._id.toString(),
        firstName: student.firstName,
        lastName: student.lastName,
        photoUrl: student.photoUrl || student.avatarUrl || student.profilePictureUrl || null,
        admissionNumber: student.admissionNumber,
        phone: student.phone,
        dateOfBirth: student.dateOfBirth ? new Date(student.dateOfBirth).toISOString() : null,
        guardianName: student.guardianName || null,
        guardianPhone: student.guardianPhone || null,
        address: student.address || null,
      },
      institute: {
        name: institute?.name || ctx.institute.name,
        logoUrl: institute?.logoUrl || null,
        address: institute?.address || "",
        phone: institute?.phone || "",
        supportEmail: institute?.supportEmail || "",
      },
      batches: batches.map((b) => ({
        id: b._id.toString(),
        name: b.name,
        course: b.course,
      })),
    };
  });
}
