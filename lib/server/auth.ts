import mongoose from "mongoose";
import { MembershipRole } from "./roles";
import { IInstitute, IMembership, IUser, InstituteModel, MembershipModel, UserModel } from "./models";
import {
  clearSessionCookie,
  readAndVerifySession,
  SessionPayload,
} from "./session";
import { ApiError } from "./errors";
import { ensureMongoConnected } from "./db";
import { logger } from "./logger";

export interface AuthenticatedContext {
  user: IUser;
  institute: IInstitute;
  membership: IMembership;
  role: MembershipRole;
  session: SessionPayload;
}

export interface PublicUserInfo {
  id: string;
  name: string;
  email: string;
  status: string;
  avatarInitials?: string;
  photoUrl?: string;
}

export interface PublicInstituteInfo {
  id: string;
  name: string;
  slug: string;
  status: string;
  logoUrl?: string;
  phone?: string;
  supportEmail?: string;
  onboardingCompleted?: boolean;
  subscriptionPlan?: "free_trial" | "starter" | "growth" | "enterprise";
  subscriptionStatus?: "trial" | "active" | "expired" | "grace_period";
  subscriptionExpiresAt?: Date | string;
  subscriptionSelectedAt?: Date | string;
}

export interface SessionInfo {
  user: PublicUserInfo;
  institute: PublicInstituteInfo;
  role: MembershipRole;
  roleLabel: string;
}

export function toPublicUser(user: IUser): PublicUserInfo {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    status: user.status,
    avatarInitials: user.avatarInitials,
    photoUrl: user.photoUrl,
  };
}

export function toPublicInstitute(institute: IInstitute): PublicInstituteInfo {
  return {
    id: institute._id.toString(),
    name: institute.name,
    slug: institute.slug,
    status: institute.status,
    logoUrl: institute.logoUrl,
    phone: institute.phone,
    supportEmail: institute.supportEmail,
    onboardingCompleted: institute.onboardingCompleted,
    subscriptionPlan: institute.subscriptionPlan || "free_trial",
    subscriptionStatus: institute.subscriptionStatus || "trial",
    subscriptionExpiresAt: institute.subscriptionExpiresAt,
    subscriptionSelectedAt: institute.subscriptionSelectedAt,
  };
}

/**
 * True when the owner still owes us a plan choice.
 *
 * Used by the dashboard gate to force `/subscribe` on every entry point
 * (login, refresh, bookmark, "/" root redirect, sidebar links) instead of
 * relying on the one-shot client redirect that fires at the end of onboarding.
 */
export function requiresPlanSelection(institute: {
  onboardingCompleted?: boolean;
  subscriptionSelectedAt?: Date | string | null;
}): boolean {
  if (!institute.onboardingCompleted) return false;
  return !institute.subscriptionSelectedAt;
}

export async function getCurrentSessionPayload(): Promise<SessionPayload | null> {
  return readAndVerifySession();
}

export async function getCurrentUser(): Promise<IUser | null> {
  const sess = await readAndVerifySession();
  if (!sess) return null;
  await ensureMongoConnected();
  const userId = new mongoose.Types.ObjectId(sess.userId);
  const user = await UserModel.findById(userId).exec();
  return user ?? null;
}

export async function requireAuth(): Promise<AuthenticatedContext> {
  const sess = await readAndVerifySession();
  if (!sess) {
    throw ApiError.Unauthorized("Not authenticated.");
  }
  await ensureMongoConnected();
  let user: IUser | null = null;
  let membership: IMembership | null = null;
  let institute: IInstitute | null = null;
  try {
    const [u, m] = await Promise.all([
      UserModel.findById(new mongoose.Types.ObjectId(sess.userId)).exec(),
      MembershipModel.findById(new mongoose.Types.ObjectId(sess.membershipId))
        .exec(),
    ]);
    user = u;
    membership = m;
    if (membership) {
      // super_admin has no real instituteId — skip institute lookup
      if ((membership as IMembership).role !== "super_admin" && (membership as IMembership).instituteId) {
        institute = await InstituteModel.findById(
          new mongoose.Types.ObjectId((membership as IMembership).instituteId as unknown as string)
        ).exec();
      }
    }
  } catch (err) {
    logger.error("requireAuth DB lookup failed", {
      error: (err as Error).message,
    });
    throw ApiError.Internal("Authentication lookup failed.");
  }

  if (!user || user.status !== "active") {
    await clearSessionCookie();
    throw ApiError.Unauthorized("Account is not active.");
  }

  // Verify tokenVersion — if password was changed, session is revoked
  if (sess.tokenVersion !== undefined) {
    const userWithToken = await UserModel.findById(user._id).select("+tokenVersion").lean().exec();
    const currentVersion = (userWithToken as any)?.tokenVersion || 0;
    if (currentVersion !== sess.tokenVersion) {
      await clearSessionCookie();
      throw ApiError.Unauthorized("Session expired. Please log in again.");
    }
  }

  if (
    !membership ||
    membership.status !== "active" ||
    membership.userId.toString() !== sess.userId ||
    (membership.role !== "super_admin" && membership.instituteId?.toString() !== sess.instituteId) ||
    membership.role !== sess.role
  ) {
    await clearSessionCookie();
    throw ApiError.Unauthorized("Session membership is not valid.");
  }
  if (membership.role !== "super_admin" && (!institute || institute.status !== "active")) {
    await clearSessionCookie();
    throw ApiError.Unauthorized("Institute is not active.");
  }

  // For super_admin, create a synthetic institute object
  if (membership.role === "super_admin" && !institute) {
    institute = { _id: "super_admin", name: "Expecto Platform", slug: "super-admin", status: "active", onboardingCompleted: true } as any;
  }

  const ctx: AuthenticatedContext = {
    user,
    institute: institute!,
    membership,
    role: sess.role as MembershipRole,
    session: sess,
  };
  return ctx;
}

export async function tryGetCurrentContext(): Promise<AuthenticatedContext | null> {
  try {
    return await requireAuth();
  } catch {
    return null;
  }
}

export async function requireRole(
  allowedRoles: readonly MembershipRole[]
): Promise<AuthenticatedContext> {
  const ctx = await requireAuth();
  if (!allowedRoles.includes(ctx.role)) {
    throw ApiError.Forbidden(
      `Role '${ctx.role}' is not permitted to perform this action.`
    );
  }
  return ctx;
}

/**
 * Ensure the authenticated user's institute has completed onboarding.
 * Throws ApiError.Forbidden if onboardingCompleted === false.
 * Reuses the already-loaded context from requireAuth — no extra DB query.
 */
export function requireCompletedOnboarding(
  ctx: AuthenticatedContext
): AuthenticatedContext {
  if (!ctx.institute.onboardingCompleted) {
    throw ApiError.Forbidden(
      "Institute onboarding is not complete.",
      { code: "E_ONBOARDING_INCOMPLETE" }
    );
  }
  return ctx;
}

/**
 * Convenience: requireAuth + onboarding check in one call.
 * Use in API routes that need an authenticated, fully-set-up user.
 */
export async function requireAuthWithOnboarding(): Promise<AuthenticatedContext> {
  const ctx = await requireAuth();
  return requireCompletedOnboarding(ctx);
}

export async function requireInstitute(): Promise<AuthenticatedContext> {
  const ctx = await requireAuth();
  if (!ctx.institute) {
    throw ApiError.Forbidden("An active institute membership is required.");
  }
  return ctx;
}

export function assertRole(
  ctx: AuthenticatedContext,
  allowedRoles: readonly MembershipRole[]
): void {
  if (!allowedRoles.includes(ctx.role)) {
    throw ApiError.Forbidden(
      `Role '${ctx.role}' is not permitted to perform this action.`
    );
  }
}

export function resolveClientInstituteId(
  ctx: AuthenticatedContext,
  clientProvidedId?: unknown
): mongoose.Types.ObjectId {
  const trusted = ctx.membership.instituteId as mongoose.Types.ObjectId;
  if (
    clientProvidedId !== undefined &&
    clientProvidedId !== null &&
    String(clientProvidedId) !== trusted.toString()
  ) {
    logger.warn(
      "Client attempted to override instituteId; using trusted membership value",
      {
        userId: ctx.user._id.toString(),
        clientProvided: String(clientProvidedId),
        trusted: trusted.toString(),
      }
    );
  }
  return trusted;
}
