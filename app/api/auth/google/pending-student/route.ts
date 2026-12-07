import { NextRequest, NextResponse } from "next/server";
import {
  PENDING_STUDENT_COOKIE,
  readPendingStudent,
} from "@/lib/server/pending-student";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/google/pending-student
 * Returns the Google profile carried by the `pending_student_google` cookie
 * for the /register/student/complete form. 401 when the cookie is absent,
 * expired or invalid (the page then redirects to /register/student).
 */
export async function GET(req: NextRequest) {
  const raw = req.cookies.get(PENDING_STUDENT_COOKIE)?.value;
  const payload = await readPendingStudent(raw);

  if (!payload) {
    return NextResponse.json(
      { success: false, error: { message: "No pending Google profile. Please sign in with Google again." } },
      { status: 401 }
    );
  }

  return NextResponse.json({
    success: true,
    data: {
      firstName: payload.firstName,
      lastName: payload.lastName,
      email: payload.email,
      photoUrl: payload.photoUrl ?? null,
      notice: payload.notice ?? null,
    },
  });
}
