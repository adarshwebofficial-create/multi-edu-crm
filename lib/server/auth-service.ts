import mongoose from "mongoose";
import slugify from "slugify";
import { logger } from "./logger";
import { ApiError } from "./errors";
import { ensureMongoConnected } from "./db";
import { InstituteModel, MembershipModel, UserModel } from "./models";
import {
  InstituteSignupInput,
  LoginInput,
  strongPasswordSchema,
} from "./validation";
import { checkPasswordStrength, hashPassword, verifyPassword } from "./password";
import { createSession, setSessionCookie } from "./session";
import { signPendingStudentToken, setPendingStudentCookie } from "./pending-student";
import { SessionInfo, toPublicInstitute, toPublicUser } from "./auth";
import { MEMBERSHIP_ROLE_LABELS } from "./roles";
import { issueEmailOtp, verifyAndConsumeEmailOtp } from "./otp";
import { isEmailConfigured } from "./email";

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

export function slugifyInstituteName(name: string): string {
  const base = slugify(name, {
    lower: true,
    strict: true,
    remove: /[*+~.()'"!:@,]/g,
  });
  return base.replace(/-+/g, "-").replace(/^-+|-+$/g, "").slice(0, 56);
}

async function generateUniqueSlug(candidateName: string): Promise<string> {
  const base = slugifyInstituteName(candidateName);
  if (!base) {
    throw ApiError.BadRequest(
      "Institute name could not be converted to a valid slug. Please use letters and numbers."
    );
  }
  const existingCount = await InstituteModel.countDocuments({ slug: base }).exec();
  if (existingCount === 0) return base;
  let suffix = 2;
  while (true) {
    const candidate = `${base}-${suffix}`;
    const c = await InstituteModel.countDocuments({ slug: candidate }).exec();
    if (c === 0) return candidate;
    suffix += 1;
    if (suffix > 9999) {
      throw ApiError.Internal("Could not allocate a unique institute slug.");
    }
  }
}

// MongoDB Atlas may throw transient errors on first write to a new collection
// (e.g. "Unable to write to collection X due to catalog changes"). Retry once.
const TRANSIENT_ERROR_PATTERN = /catalog changes|please retry/i;

function isTransientTxError(err: unknown): boolean {
  const msg = (err as Error)?.message ?? "";
  return TRANSIENT_ERROR_PATTERN.test(msg);
}

export async function signupInstituteOwner(
  input: InstituteSignupInput
): Promise<SessionInfo> {
  await ensureMongoConnected();

  strongPasswordSchema.parse(input.password);

  const pwCheck = checkPasswordStrength(input.password);
  if (!pwCheck.valid) {
    throw ApiError.Unprocessable("Password is not strong enough.", {
      code: "E_WEAK_PASSWORD",
      details: pwCheck.issues,
    });
  }

  const normalizedEmail = normalizeEmail(input.email);

  const existingUser = await UserModel.findOne({
    emailNormalized: normalizedEmail,
  })
    .lean()
    .exec();
  if (existingUser) {
    throw ApiError.Conflict(
      "An account with that email already exists. Please sign in instead.",
      { code: "E_EMAIL_TAKEN", details: { email: normalizedEmail } }
    );
  }

  // Verify the 6-digit signup email OTP before creating the account
  if (isEmailConfigured()) {
    await verifyAndConsumeEmailOtp({
      email: normalizedEmail,
      purpose: "signup",
      otp: input.otp,
    });
  }

  const slug = await generateUniqueSlug(input.instituteName);

  const passwordHash = await hashPassword(input.password);

  const initials = input.name
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const MAX_ATTEMPTS = 2;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const [newUserArr] = await UserModel.create(
        [
          {
            name: input.name.trim(),
            email: input.email.trim(),
            emailNormalized: normalizedEmail,
            passwordHash,
            status: "active",
            avatarInitials: initials,
          },
        ],
        { session }
      );
      const [newInstituteArr] = await InstituteModel.create(
        [
          {
            name: input.instituteName.trim(),
            slug,
            status: "active",
            supportEmail: input.email.trim(),
          },
        ],
        { session }
      );
      const [newMembershipArr] = await MembershipModel.create(
        [
          {
            userId: newUserArr._id,
            instituteId: newInstituteArr._id,
            role: "institute_owner",
            status: "active",
            lastActiveAt: new Date(),
          },
        ],
        { session }
      );

      await session.commitTransaction();

      logger.info("Institute owner signup complete", {
        userId: newUserArr._id.toString(),
        instituteId: newInstituteArr._id.toString(),
        slug: newInstituteArr.slug,
        membershipId: newMembershipArr._id.toString(),
      });

      const token = await createSession({
        userId: newUserArr._id.toString(),
        membershipId: newMembershipArr._id.toString(),
        instituteId: newInstituteArr._id.toString(),
        role: "institute_owner",
        tokenVersion: 0,
      });

      await setSessionCookie(token);

      return {
        user: toPublicUser(newUserArr),
        institute: toPublicInstitute(newInstituteArr),
        role: "institute_owner",
        roleLabel: MEMBERSHIP_ROLE_LABELS.institute_owner,
      };
    } catch (err) {
      try {
        await session.abortTransaction();
      } catch (abortErr) {
        logger.error("Failed to abort transaction", {
          error: (abortErr as Error).message,
        });
      }
      if (err instanceof ApiError) throw err;

      // Retry once on transient Atlas catalog-change errors
      if (attempt < MAX_ATTEMPTS && isTransientTxError(err)) {
        logger.warn("Transient transaction error, retrying\u2026", {
          attempt,
          error: (err as Error).message,
        });
        await new Promise((r) => setTimeout(r, 500));
        continue;
      }

      logger.error("Signup transaction failed", {
        error: (err as Error).message,
      });
      throw ApiError.Internal("Could not create account. Please try again.");
    } finally {
      session.endSession().catch(() => undefined);
    }
  }

  // Should not reach here, but satisfy TypeScript
  logger.error("Signup exhausted all retry attempts");
  throw ApiError.Internal("Could not create account. Please try again.");
}

const GENERIC_LOGIN_ERROR = "Invalid email or password.";

export type LoginOtpChallenge = {
  requiresOtp: true;
  cooldownSeconds: number;
  message: string;
};

export async function loginWithPassword(
  input: LoginInput
): Promise<SessionInfo | LoginOtpChallenge> {
  await ensureMongoConnected();
  const normalizedEmail = normalizeEmail(input.email);

  const user = await UserModel.findOne({ emailNormalized: normalizedEmail })
    .select("+passwordHash")
    .exec();

  if (!user) {
    logger.debug("Login failed: user not found", { emailHash: normalizedEmail });
    await verifyPassword(input.password, "$2a$10$invalidbutlongenoughtotime");
    throw ApiError.Unauthorized(GENERIC_LOGIN_ERROR, { code: "E_LOGIN_FAILED" });
  }

  const pwOk = await verifyPassword(input.password, user.passwordHash || "");
  if (!pwOk) {
    logger.debug("Login failed: bad password", {
      userId: user._id.toString(),
    });
    throw ApiError.Unauthorized(GENERIC_LOGIN_ERROR, { code: "E_LOGIN_FAILED" });
  }

  if (user.status !== "active") {
    if (user.status === "pending") {
      const pendingMembership = await MembershipModel.findOne({ userId: user._id });
      if (pendingMembership?.role === "student") {
        throw ApiError.Forbidden("Aapka registration submit ho chuka hai. Coaching owner ke approval ke baad aap login kar sakenge.", {
          code: "E_REGISTRATION_PENDING",
        });
      }
      throw ApiError.Forbidden("Your account is pending verification.", {
        code: "E_ACCOUNT_PENDING",
      });
    }
    if (user.status === "suspended") {
      throw ApiError.Forbidden("Your account has been suspended.", {
        code: "E_ACCOUNT_SUSPENDED",
      });
    }
    if (user.status === "banned") {
      throw ApiError.Forbidden("Your account has been banned.", {
        code: "E_ACCOUNT_BANNED",
      });
    }
    throw ApiError.Forbidden("Your account is not active.", {
      code: "E_ACCOUNT_INACTIVE",
    });
  }

  // Email OTP on login intentionally disabled — email + password is sufficient.

  // Prefer active membership; fall back to most recent if none active
  // Prioritize higher-privilege roles (super_admin > institute_owner > admin > others)
  const ROLE_PRIORITY: Record<string, number> = {
    super_admin: 1, institute_owner: 2, admin: 3, counselor: 4,
    teacher: 5, accountant: 6, student: 7, parent: 8,
  };
  let membership = await MembershipModel.findOne({
    userId: user._id,
    status: "active",
  })
    .sort({ updatedAt: -1 })
    .exec();

  // If multiple active memberships, prefer highest-privilege role
  if (membership) {
    const allActive = await MembershipModel.find({
      userId: user._id,
      status: "active",
    }).sort({ updatedAt: -1 }).exec();
    if (allActive.length > 1) {
      allActive.sort((a, b) => {
        const pa = ROLE_PRIORITY[a.role] ?? 99;
        const pb = ROLE_PRIORITY[b.role] ?? 99;
        if (pa !== pb) return pa - pb;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
      membership = allActive[0];
    }
  }

  if (!membership) {
    // No active membership — check if any pending exists for better error message
    membership = await MembershipModel.findOne({
      userId: user._id,
    })
      .sort({ updatedAt: -1 })
      .exec();
  }

  if (!membership) {
    throw ApiError.Forbidden(
      "Your account does not have an active institute membership.",
      { code: "E_NO_ACTIVE_MEMBERSHIP" }
    );
  }

  if (membership.status === "pending") {
    if (membership.role === "student") {
      throw ApiError.Forbidden("Aapka registration submit ho chuka hai. Coaching owner ke approval ke baad aap login kar sakenge.", {
        code: "E_REGISTRATION_PENDING",
      });
    }
    throw ApiError.Forbidden("Your institute membership is pending approval.", {
      code: "E_MEMBERSHIP_PENDING",
    });
  }

  if (membership.status !== "active") {
    throw ApiError.Forbidden("Your institute membership is not active.", {
      code: "E_MEMBERSHIP_INACTIVE",
    });
  }

  // super_admin has no instituteId — bypass institute lookup and create a
  // synthetic session so the super-admin panel can function.
  if (membership.role === "super_admin") {
    user.lastLoginAt = new Date();
    await user.save();
    const userWithToken = await UserModel.findById(user._id).select("+tokenVersion").lean().exec();
    const token = await createSession({
      userId: user._id.toString(),
      membershipId: membership._id.toString(),
      instituteId: "super_admin",
      role: "super_admin",
      tokenVersion: (userWithToken as any)?.tokenVersion || 0,
    });
    await setSessionCookie(token);
    logger.info("Super admin logged in", { userId: user._id.toString() });
    return {
      user: toPublicUser(user),
      institute: { id: "super_admin", name: "Expecto Platform", slug: "super-admin", onboardingCompleted: true } as any,
      role: "super_admin",
      roleLabel: "Super Admin",
    };
  }

  const institute = await InstituteModel.findById(membership.instituteId).exec();
  if (!institute || institute.status !== "active") {
    throw ApiError.Forbidden("Your institute is not active.", {
      code: "E_INSTITUTE_INACTIVE",
    });
  }

  user.lastLoginAt = new Date();
  membership.lastActiveAt = new Date();
  await Promise.all([user.save(), membership.save()]);

  // Re-fetch user to get tokenVersion (select: false by default)
  const userWithToken = await UserModel.findById(user._id).select("+tokenVersion").lean().exec();

  const token = await createSession({
    userId: user._id.toString(),
    membershipId: membership._id.toString(),
    instituteId: institute._id.toString(),
    role: membership.role,
    tokenVersion: (userWithToken as any)?.tokenVersion || 0,
  });
  await setSessionCookie(token);

  logger.info("User logged in", {
    userId: user._id.toString(),
    instituteId: institute._id.toString(),
    role: membership.role,
  });

  const role = membership.role as keyof typeof MEMBERSHIP_ROLE_LABELS;
  return {
    user: toPublicUser(user),
    institute: toPublicInstitute(institute),
    role: membership.role,
    roleLabel: MEMBERSHIP_ROLE_LABELS[role] ?? membership.role,
  };
}

// ── Google OAuth ──────────────────────────────────────────────────────────────

export interface GoogleUserInfo {
  sub: string;       // Google user ID
  email: string;
  email_verified: boolean;
  name: string;
  given_name?: string;
  picture?: string;
}

/**
 * Exchange a Google authorization code for an access token and fetch the
 * user's profile. Shared by the owner and student Google flows.
 */
export async function exchangeGoogleCode(
  code: string,
  redirectUri: string
): Promise<GoogleUserInfo> {
  const clientId     = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw ApiError.Internal("Google OAuth is not configured.");
  }

  // 1. Exchange code → tokens
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id:     clientId,
      client_secret: clientSecret,
      redirect_uri:  redirectUri,
      grant_type:    "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    const err = await tokenRes.text();
    logger.error("Google token exchange failed", { status: tokenRes.status, err });
    throw ApiError.BadRequest("Google authentication failed. Please try again.");
  }

  const tokenData = await tokenRes.json() as { access_token: string };

  // 2. Fetch Google profile
  const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  if (!profileRes.ok) {
    throw ApiError.BadRequest("Could not fetch Google profile.");
  }

  const profile = await profileRes.json() as GoogleUserInfo;

  if (!profile.email_verified) {
    throw ApiError.BadRequest("Your Google account email is not verified.");
  }

  return profile;
}

/**
 * Student-mode Google sign-in. Routes the user based on their current state:
 *  - active student membership → full session (callback redirects to /portal)
 *  - pending student membership → completion form (so a second institute
 *    application stays possible), with a pending notice on the cookie
 *  - active institute owner (no student membership) → /login?error=owner_account
 *  - new/eligible user → a 15-minute signed `pending_student_google` cookie
 *    (no User record is created here — the register API's upsert creates it
 *    on submit) and a redirect to /register/student/complete
 */
export type LoginWithGoogleStudentResult =
  | { action: "session_portal"; session: SessionInfo }
  | { action: "redirect"; to: string };

export async function loginWithGoogleStudent(
  code: string,
  redirectUri: string
): Promise<LoginWithGoogleStudentResult> {
  await ensureMongoConnected();

  const profile = await exchangeGoogleCode(code, redirectUri);
  const normalizedEmail = normalizeEmail(profile.email);

  const user = await UserModel.findOne({ emailNormalized: normalizedEmail }).exec();
  let pendingNotice: string | undefined;

  if (user) {
    if (user.status === "suspended") {
      throw ApiError.Forbidden("Your account has been suspended.", { code: "E_ACCOUNT_SUSPENDED" });
    }
    if (user.status === "banned") {
      throw ApiError.Forbidden("Your account has been banned.", { code: "E_ACCOUNT_BANNED" });
    }

    const memberships = await MembershipModel.find({ userId: user._id }).exec();
    const studentMemberships = memberships.filter((m) => m.role === "student");
    const activeStudent = studentMemberships.find((m) => m.status === "active");

    if (activeStudent) {
      // Approved student — create a full session, same as password login.
      if (user.status !== "active") {
        // Google already verified this email
        user.status = "active";
      }
      if (profile.picture && !user.photoUrl) {
        user.photoUrl = profile.picture;
      }
      user.lastLoginAt = new Date();
      await user.save();

      const institute = await InstituteModel.findById(activeStudent.instituteId).exec();
      if (!institute || institute.status !== "active") {
        throw ApiError.Forbidden("Your institute is not active.", { code: "E_INSTITUTE_INACTIVE" });
      }

      activeStudent.lastActiveAt = new Date();
      await activeStudent.save();

      const userWithToken = await UserModel.findById(user._id)
        .select("+tokenVersion")
        .lean()
        .exec();
      const token = await createSession({
        userId: user._id.toString(),
        membershipId: activeStudent._id.toString(),
        instituteId: institute._id.toString(),
        role: "student",
        tokenVersion: (userWithToken as any)?.tokenVersion || 0,
      });
      await setSessionCookie(token);

      logger.info("Student logged in via Google", {
        userId: user._id.toString(),
        instituteId: institute._id.toString(),
      });

      return {
        action: "session_portal",
        session: {
          user: toPublicUser(user),
          institute: toPublicInstitute(institute),
          role: "student",
          roleLabel: MEMBERSHIP_ROLE_LABELS.student,
        },
      };
    }

    if (studentMemberships.length > 0) {
      // Pending (not yet approved) application. Let them re-enter the
      // completion form so applying to a second coaching institute stays
      // possible (parity with the plain registration path); choosing the same
      // institute again returns the existing "already pending" message.
      // The notice rides along on the pending cookie.
      pendingNotice =
        "You already have a pending admission application. You can apply to another coaching institute below, or wait for your existing application to be approved.";
    } else {
      const activeOwner = memberships.find(
        (m) => m.role === "institute_owner" && m.status === "active"
      );
      if (activeOwner) {
        return { action: "redirect", to: "/login?error=owner_account" };
      }

      // Existing non-owner user with no student membership — let them apply.
      if (profile.picture && !user.photoUrl) {
        user.photoUrl = profile.picture;
        await user.save();
      }
    }
  }

  // New user OR eligible existing user. The User record is deliberately NOT
  // created here: the register API's upsert creates it once the student
  // actually submits the completion form. Creating a shell up front would
  // block that email for institute-owner signup if the student abandons the
  // form, and would leave the plain email/password path unable to store the
  // chosen password for a pre-existing record.

  // Carry the Google profile to the completion form via a 15-min signed cookie.
  const nameParts = profile.name.trim().split(/\s+/);
  const firstName = profile.given_name?.trim() || nameParts[0] || "";
  const lastName = nameParts.slice(1).join(" ");

  const token = await signPendingStudentToken({
    firstName,
    lastName,
    email: normalizedEmail,
    photoUrl: profile.picture,
    googleSub: profile.sub,
    ...(pendingNotice ? { notice: pendingNotice } : {}),
  });
  await setPendingStudentCookie(token);

  return { action: "redirect", to: "/register/student/complete" };
}

/**
 * Exchange a Google authorization code for a session (creates the user +
 * institute on first sign-in) or throws ApiError.
 */
export async function loginWithGoogle(code: string, redirectUri: string): Promise<SessionInfo> {
  await ensureMongoConnected();

  const profile = await exchangeGoogleCode(code, redirectUri);

  const normalizedEmail = normalizeEmail(profile.email);

  // 3. Find or create user
  let user = await UserModel.findOne({ emailNormalized: normalizedEmail })
    .select("+passwordHash +tokenVersion")
    .exec();

  if (!user) {
    // New user — create User + Institute + Membership (same as signup flow)
    const initials = profile.name
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();

    const givenName  = profile.given_name || profile.name.split(" ")[0] || "User";
    const instituteName = `${givenName}'s Institute`;
    const slug = await generateUniqueSlug(instituteName);

    const mongoSession = await mongoose.startSession();
    mongoSession.startTransaction();
    try {
      const [newUser] = await UserModel.create(
        [{
          name: profile.name.trim(),
          email: profile.email.trim(),
          emailNormalized: normalizedEmail,
          passwordHash: "google_oauth_no_password",
          status: "active",
          avatarInitials: initials,
          photoUrl: profile.picture,
        }],
        { session: mongoSession }
      );
      const [newInstitute] = await InstituteModel.create(
        [{
          name: instituteName,
          slug,
          status: "active",
          supportEmail: profile.email.trim(),
        }],
        { session: mongoSession }
      );
      const [newMembership] = await MembershipModel.create(
        [{
          userId: newUser._id,
          instituteId: newInstitute._id,
          role: "institute_owner",
          status: "active",
          lastActiveAt: new Date(),
        }],
        { session: mongoSession }
      );

      await mongoSession.commitTransaction();

      const token = await createSession({
        userId: newUser._id.toString(),
        membershipId: newMembership._id.toString(),
        instituteId: newInstitute._id.toString(),
        role: "institute_owner",
        tokenVersion: 0,
      });
      await setSessionCookie(token);

      // Re-fetch institute so Mongoose defaults (onboardingCompleted=false, etc.)
      // are guaranteed to be present on the returned document.
      const freshInstitute = await InstituteModel.findById(newInstitute._id).exec();

      return {
        user: toPublicUser(newUser),
        institute: toPublicInstitute(freshInstitute ?? newInstitute),
        role: "institute_owner",
        roleLabel: MEMBERSHIP_ROLE_LABELS.institute_owner,
      };
    } catch (err) {
      await mongoSession.abortTransaction().catch(() => undefined);
      logger.error("Google OAuth new user creation failed", { error: (err as Error).message });
      throw ApiError.Internal("Could not create account. Please try again.");
    } finally {
      mongoSession.endSession().catch(() => undefined);
    }
  }

  // 4. Existing user — same membership lookup as email/password login
  if (user.status === "suspended") {
    throw ApiError.Forbidden("Your account has been suspended.", { code: "E_ACCOUNT_SUSPENDED" });
  }
  if (user.status === "banned") {
    throw ApiError.Forbidden("Your account has been banned.", { code: "E_ACCOUNT_BANNED" });
  }
  if (user.status !== "active") {
    // Activate pending users who sign in via Google (email is already verified by Google)
    user.status = "active";
  }

  // Update avatar if Google has a photo and we don't have one yet
  if (profile.picture && !user.photoUrl) {
    user.photoUrl = profile.picture;
  }
  user.lastLoginAt = new Date();
  await user.save();

  const ROLE_PRIORITY: Record<string, number> = {
    super_admin: 1, institute_owner: 2, admin: 3, counselor: 4,
    teacher: 5, accountant: 6, student: 7, parent: 8,
  };

  const allActive = await MembershipModel.find({ userId: user._id, status: "active" })
    .sort({ updatedAt: -1 })
    .exec();

  if (!allActive.length) {
    throw ApiError.Forbidden("Your account does not have an active institute membership.", {
      code: "E_NO_ACTIVE_MEMBERSHIP",
    });
  }

  allActive.sort((a, b) => {
    const pa = ROLE_PRIORITY[a.role] ?? 99;
    const pb = ROLE_PRIORITY[b.role] ?? 99;
    return pa !== pb ? pa - pb : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  const membership = allActive[0];
  const institute  = await InstituteModel.findById(membership.instituteId).exec();

  if (!institute || institute.status !== "active") {
    throw ApiError.Forbidden("Your institute is not active.", { code: "E_INSTITUTE_INACTIVE" });
  }

  membership.lastActiveAt = new Date();
  await membership.save();

  const userWithToken = await UserModel.findById(user._id).select("+tokenVersion").lean().exec();
  const token = await createSession({
    userId: user._id.toString(),
    membershipId: membership._id.toString(),
    instituteId: institute._id.toString(),
    role: membership.role,
    tokenVersion: (userWithToken as any)?.tokenVersion || 0,
  });
  await setSessionCookie(token);

  const role = membership.role as keyof typeof MEMBERSHIP_ROLE_LABELS;
  return {
    user: toPublicUser(user),
    institute: toPublicInstitute(institute),
    role: membership.role,
    roleLabel: MEMBERSHIP_ROLE_LABELS[role] ?? membership.role,
  };
}
