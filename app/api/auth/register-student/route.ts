import { NextRequest, NextResponse } from "next/server";
import { ensureMongoConnected } from "@/lib/server/db";
import { InstituteModel, MembershipModel, StudentModel, UserModel } from "@/lib/server/models";
import { createNotificationsForInstituteStaff } from "@/lib/server/notification-service";
import {
  PENDING_STUDENT_COOKIE,
  PendingStudentPayload,
  pendingStudentCookieOptions,
  readPendingStudent,
} from "@/lib/server/pending-student";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    await ensureMongoConnected();
    const body = await req.json();

    const {
      instituteId,
      firstName,
      lastName,
      email,
      phone,
      password,
      gender,
      dateOfBirth,
      address,
      guardianName,
      guardianPhone,
      guardianRelation,
      requestedBatchId,
      stream,
      board,
      googleLinked,
    } = body;

    // Google path: profile was verified by Google and carried in the signed
    // pending_student_google cookie; no password is involved.
    const isGoogle = googleLinked === true;

    if (!instituteId || !mongoose.Types.ObjectId.isValid(instituteId)) {
      return NextResponse.json(
        { success: false, error: { message: "Please select a valid coaching institute." } },
        { status: 400 }
      );
    }

    if (!firstName?.trim() || !lastName?.trim()) {
      return NextResponse.json(
        { success: false, error: { message: "First name and last name are required." } },
        { status: 400 }
      );
    }

    if (!email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return NextResponse.json(
        { success: false, error: { message: "A valid email address is required." } },
        { status: 400 }
      );
    }

    if (!phone?.trim() || phone.trim().length < 10) {
      return NextResponse.json(
        { success: false, error: { message: "A valid 10-digit phone number is required." } },
        { status: 400 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Verify the pending Google profile (signatures + email match) so the
    // `googleLinked` flag cannot be spoofed without a real Google callback.
    let googlePayload: PendingStudentPayload | null = null;
    if (isGoogle) {
      googlePayload = await readPendingStudent(
        req.cookies.get(PENDING_STUDENT_COOKIE)?.value
      );
      if (!googlePayload) {
        return NextResponse.json(
          {
            success: false,
            error: { message: "Your Google session has expired. Please sign in with Google again." },
          },
          { status: 403 }
        );
      }
      if (googlePayload.email.toLowerCase() !== normalizedEmail) {
        return NextResponse.json(
          {
            success: false,
            error: { message: "The submitted email does not match the signed-in Google account." },
          },
          { status: 403 }
        );
      }

      // Guardian info is required on the Google completion form.
      if (!guardianName?.trim() || !guardianPhone?.trim() || !guardianRelation?.trim()) {
        return NextResponse.json(
          { success: false, error: { message: "Parent / guardian name, phone and relation are required." } },
          { status: 400 }
        );
      }
      if (!/^\d{10}$/.test(guardianPhone.trim())) {
        return NextResponse.json(
          { success: false, error: { message: "Guardian phone must be a valid 10-digit number." } },
          { status: 400 }
        );
      }
    }

    if (!isGoogle) {
      if (!password || password.length < 8) {
        return NextResponse.json(
          { success: false, error: { message: "Password must be at least 8 characters long." } },
          { status: 400 }
        );
      }

      // Enforce strong password requirements
      if (!/[A-Z]/.test(password)) {
        return NextResponse.json(
          { success: false, error: { message: "Password must contain at least one uppercase letter." } },
          { status: 400 }
        );
      }
      if (!/[a-z]/.test(password)) {
        return NextResponse.json(
          { success: false, error: { message: "Password must contain at least one lowercase letter." } },
          { status: 400 }
        );
      }
      if (!/\d/.test(password)) {
        return NextResponse.json(
          { success: false, error: { message: "Password must contain at least one digit." } },
          { status: 400 }
        );
      }
      if (!/[^A-Za-z0-9]/.test(password)) {
        return NextResponse.json(
          { success: false, error: { message: "Password must contain at least one special character." } },
          { status: 400 }
        );
      }
    }

    const instObjId = new mongoose.Types.ObjectId(instituteId);
    const institute = await InstituteModel.findOne({ _id: instObjId, status: "active" }).exec();
    if (!institute) {
      return NextResponse.json(
        { success: false, error: { message: "Selected coaching institute is not active or found." } },
        { status: 404 }
      );
    }

    // Check if user with this email already exists
    let user = await UserModel.findOne({ emailNormalized: normalizedEmail }).exec();
    if (user) {
      const existingMembership = await MembershipModel.findOne({
        userId: user._id,
        instituteId: instObjId,
      }).exec();

      if (existingMembership) {
        if (existingMembership.status === "pending") {
          return NextResponse.json(
            {
              success: false,
              error: { message: "You already have a pending registration with this institute. Please wait for the coaching owner to review it." },
            },
            { status: 409 }
          );
        }
        return NextResponse.json(
          {
            success: false,
            error: { message: "You are already enrolled with this coaching institute. Please log in directly." },
          },
          { status: 409 }
        );
      }
    }

    const initials = `${firstName.trim()} ${lastName.trim()}`
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();

    // Google path: no password at all — the account authenticates via Google.
    // The sentinel matches the owner-flow convention for Google-only users.
    const passwordHash = isGoogle
      ? "google_oauth_no_password"
      : await bcrypt.hash(password, 10);
    const fullName = `${firstName.trim()} ${lastName.trim()}`;

    if (!user) {
      // Use findOneAndUpdate with upsert=true to avoid a race condition where two
      // concurrent requests with the same email both pass the findOne check above
      // and each attempt to create a new User document.
      user = await UserModel.findOneAndUpdate(
        { emailNormalized: normalizedEmail },
        {
          $setOnInsert: {
            name: fullName,
            email: normalizedEmail,
            emailNormalized: normalizedEmail,
            passwordHash,
            phone: phone.trim(),
            status: "pending",
            avatarInitials: initials,
            ...(isGoogle && googlePayload?.photoUrl
              ? { photoUrl: googlePayload.photoUrl }
              : {}),
          },
        },
        { upsert: true, new: true }
      ).exec();
      if (!user) {
        return NextResponse.json(
          { success: false, error: { message: "Account creation failed. Please try again." } },
          { status: 500 }
        );
      }
    } else if (isGoogle) {
      // The user already existed (e.g. registered at another institute) —
      // sync the details the completion form captured, plus the Google photo.
      await UserModel.updateOne(
        { _id: user._id },
        {
          $set: {
            name: fullName,
            phone: phone.trim(),
            ...(googlePayload?.photoUrl ? { photoUrl: googlePayload.photoUrl } : {}),
            avatarInitials: initials,
          },
        }
      ).exec();
    } else {
      // Pre-existing user on the plain path (e.g. already registered at
      // another institute). The freshly chosen password MUST be stored —
      // otherwise the student could never log in with it.
      await UserModel.updateOne(
        { _id: user._id },
        {
          $set: {
            name: fullName,
            phone: phone.trim(),
            passwordHash,
            avatarInitials: initials,
          },
        }
      ).exec();
    }

    // Create pending membership
    await MembershipModel.create({
      userId: user._id,
      instituteId: instObjId,
      role: "student",
      status: "pending",
    });

    const reqNumber = "REQ-" + Math.floor(100000 + Math.random() * 900000);

    const validBatchId =
      requestedBatchId && mongoose.Types.ObjectId.isValid(requestedBatchId)
        ? new mongoose.Types.ObjectId(requestedBatchId)
        : undefined;

    // Create student record with status pending_approval
    const student = await StudentModel.create({
      instituteId: instObjId,
      userId: user._id,
      admissionNumber: reqNumber,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      phone: phone.trim(),
      email: normalizedEmail,
      gender: gender || "prefer_not_to_say",
      dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
      address: address?.trim() || undefined,
      guardianName: guardianName?.trim() || undefined,
      guardianPhone: guardianPhone?.trim() || undefined,
      guardianRelation: guardianRelation?.trim() || undefined,
      requestedBatchId: validBatchId,
      stream: stream?.trim() || undefined,
      board: board?.trim() || undefined,
      status: "pending_approval",
      registeredOnline: true,
      portalAccess: true,
      ...(isGoogle && googlePayload?.photoUrl
        ? { photoUrl: googlePayload.photoUrl }
        : {}),
    });

    // Notify institute staff (owner/admins) about the new admission request.
    // Not a hot path — awaiting guarantees the insert lands before the response.
    try {
      await createNotificationsForInstituteStaff(instObjId, {
        type: "new_admission_request",
        title: "New Admission Request",
        message: `${firstName.trim()} ${lastName.trim()} has applied for admission (${reqNumber})`,
        link: "/students?tab=approvals",
        severity: "info",
      });
    } catch {
      /* non-fatal */
    }

    const res = NextResponse.json({
      success: true,
      message: `Registration submitted successfully for ${institute.name}! Application Request ID: ${reqNumber}. The coaching owner will review and approve your registration.`,
      data: {
        requestId: reqNumber,
        instituteName: institute.name,
        studentId: student._id.toString(),
      },
    });

    // The pending Google profile is consumed — clear the carrier cookie
    // (same options as the set path, incl. secure in production).
    if (isGoogle) {
      res.cookies.set(PENDING_STUDENT_COOKIE, "", pendingStudentCookieOptions(0));
    }

    return res;
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { message: error.message || "Registration failed. Please try again." } },
      { status: 500 }
    );
  }
}
