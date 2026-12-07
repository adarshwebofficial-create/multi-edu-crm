import { NextRequest, NextResponse } from "next/server";
import { ensureMongoConnected } from "@/lib/server/db";
import { InstituteModel, MembershipModel, StudentModel, UserModel } from "@/lib/server/models";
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
    } = body;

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

    const instObjId = new mongoose.Types.ObjectId(instituteId);
    const institute = await InstituteModel.findOne({ _id: instObjId, status: "active" }).exec();
    if (!institute) {
      return NextResponse.json(
        { success: false, error: { message: "Selected coaching institute is not active or found." } },
        { status: 404 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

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

    const passwordHash = await bcrypt.hash(password, 10);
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
    });

    return NextResponse.json({
      success: true,
      message: `Registration submitted successfully for ${institute.name}! Application Request ID: ${reqNumber}. The coaching owner will review and approve your registration.`,
      data: {
        requestId: reqNumber,
        instituteName: institute.name,
        studentId: student._id.toString(),
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { message: error.message || "Registration failed. Please try again." } },
      { status: 500 }
    );
  }
}
