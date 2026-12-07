import type { SessionInfo } from "./auth";

/**
 * Server-side mirror of the client `landingRouteFor()` in lib/auth.tsx.
 * Returns the correct redirect path after a successful login/signup.
 *
 *  - student / parent  → /portal
 *  - super_admin       → /super-admin
 *  - onboarding incomplete → /onboarding
 *  - plan not selected → /subscribe
 *  - otherwise         → /dashboard
 */
export function landingRouteForSession(session: SessionInfo): string {
  const { role, institute } = session;

  if (role === "student" || role === "parent") return "/portal";
  if (role === "super_admin") return "/super-admin";

  if (!institute?.onboardingCompleted) return "/onboarding";

  // If owner has completed onboarding but never chosen a plan → /subscribe
  const planOwnerRoles = ["institute_owner", "super_admin"];
  if (planOwnerRoles.includes(role) && !institute?.subscriptionSelectedAt) {
    return "/subscribe";
  }

  return "/dashboard";
}
