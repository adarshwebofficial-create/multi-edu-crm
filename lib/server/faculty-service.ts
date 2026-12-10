import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import { UserModel, MembershipModel, IUser, IMembership } from "./models";
import { withInstituteScope, resolveInstituteId, resolveUserId } from "./tenant";
import { ApiError } from "./errors";
import { ensureMongoConnected } from "./db";
import { FacultyCreateInput } from "./validation";
import { hashPassword, generateRandomPassword } from "./password";
import { getPlanConfig } from "@/lib/plans";

export interface PublicFaculty {
  id: string;
  membershipId: string;
  name: string;
  email: string;
  phone?: string | null;
  photoUrl?: string | null;
  designation?: string | null;
  qualification?: string | null;
  experience?: string | null;
  subjects?: string[];
  role: string;
  status: string;
  createdAt: string;
}

export async function listFaculty(
  ctx: AuthenticatedContext
): Promise<PublicFaculty[]> {
  await ensureMongoConnected();

  const instituteId = resolveInstituteId(ctx);

  const memberships = await MembershipModel.find({
    instituteId,
    status: "active",
    role: { $nin: ["student"] },
  })
    .populate("userId", "name email status phone photoUrl designation qualification experience subjects")
    .sort({ createdAt: -1 })
    .lean()
    .exec();

  return memberships.map((m: any) => {
    const user = m.userId;
    return {
      id: user ? user._id.toString() : "",
      membershipId: m._id.toString(),
      name: user ? user.name : "Staff Member",
      email: user ? user.email : "",
      phone: user?.phone ?? null,
      photoUrl: user?.photoUrl ?? null,
      designation: user?.designation ?? null,
      qualification: user?.qualification ?? null,
      experience: user?.experience ?? null,
      subjects: user?.subjects ?? [],
      role: m.role,
      status: m.status,
      createdAt: new Date(m.createdAt).toISOString(),
    };
  });
}

export async function createFaculty(
  ctx: AuthenticatedContext,
  input: FacultyCreateInput
): Promise<PublicFaculty> {
  await ensureMongoConnected();

  const instituteId = resolveInstituteId(ctx);

  const planConfig = getPlanConfig(ctx.institute.subscriptionPlan, ctx.institute.subscriptionStatus);
  // maxStaff counts staff seats BEYOND the owner: the institute_owner membership
  // (and student memberships, which are never staff) are excluded from the count.
  const activeStaffCount = await MembershipModel.countDocuments({
    instituteId,
    status: "active",
    role: { $nin: ["student", "institute_owner"] },
  }).exec();

  if (activeStaffCount >= planConfig.maxStaff) {
    throw ApiError.Forbidden(
      `You have reached the staff limit (${planConfig.maxStaff}) for your ${planConfig.name} plan. Upgrade to Growth or Pro to add more team members.`,
      { code: "E_PLAN_LIMIT_REACHED" }
    );
  }

  const normalizedEmail = input.email.trim().toLowerCase();

  let user = await UserModel.findOne({ emailNormalized: normalizedEmail });

  if (!user) {
    const tempPass = input.tempPassword || generateRandomPassword();
    const passwordHash = await hashPassword(tempPass);
    user = await UserModel.create({
      name: input.name,
      email: input.email.trim(),
      emailNormalized: normalizedEmail,
      passwordHash,
      status: "active",
      phone: input.phone || undefined,
      photoUrl: input.photoUrl || undefined,
      designation: input.designation || undefined,
      qualification: input.qualification || undefined,
      experience: input.experience || undefined,
      subjects: input.subjects || [],
    });
  } else {
    // Update existing user profile fields if provided
    if (input.phone) user.phone = input.phone;
    if (input.photoUrl) user.photoUrl = input.photoUrl;
    if (input.designation) user.designation = input.designation;
    if (input.qualification) user.qualification = input.qualification;
    if (input.experience) user.experience = input.experience;
    if (input.subjects && input.subjects.length > 0) user.subjects = input.subjects;
    await user.save();
  }

  // Check if membership already exists
  let membership = await MembershipModel.findOne({
    userId: user._id,
    instituteId,
  });

  if (membership) {
    membership.role = input.role;
    membership.status = "active";
    await membership.save();
  } else {
    membership = await MembershipModel.create({
      userId: user._id,
      instituteId,
      role: input.role,
      status: "active",
    });
  }

  return {
    id: user._id.toString(),
    membershipId: membership._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone ?? null,
    photoUrl: user.photoUrl ?? null,
    designation: user.designation ?? null,
    qualification: user.qualification ?? null,
    experience: user.experience ?? null,
    subjects: user.subjects ?? [],
    role: membership.role,
    status: membership.status,
    createdAt: new Date().toISOString(),
  };
}

export async function removeFaculty(
  ctx: AuthenticatedContext,
  membershipId: string
): Promise<void> {
  await ensureMongoConnected();

  const instituteId = resolveInstituteId(ctx);

  if (!mongoose.Types.ObjectId.isValid(membershipId)) {
    throw ApiError.NotFound("Staff membership not found.");
  }

  const membership = await MembershipModel.findOne({
    _id: new mongoose.Types.ObjectId(membershipId),
    instituteId,
  });

  if (!membership) {
    throw ApiError.NotFound("Staff membership not found.");
  }

  if (membership.role === "institute_owner") {
    throw ApiError.BadRequest("Cannot remove institute owner.");
  }

  membership.status = "revoked";
  await membership.save();
}
