import type { SessionInfo } from "./auth";

/**
 * Server-side mirror of the client `landingRouteFor()` in lib/auth.tsx.
 * Returns the correct redirect path after a successful login/signup.
 *
 *  - student / parent  → /portal
 *  - super_admin       → /super-admin
 *  - onboarding incomplete (false OR undefined) → /onboarding
 *  - plan not selected → /subscribe
 *  - otherwise         → /dashboard
 */
export function landingRouteForSession(session: SessionInfo): string {
  const { role, institute } = session;

  if (role === "student" || role === "parent") return "/portal";
  if (role === "super_admin") return "/super-admin";

  // onboardingCompleted is false OR undefined → send to onboarding
  if (!institute || institute.onboardingCompleted !== true) return "/onboarding";

  // Owner completed onboarding but never chose a plan → /subscribe
  const planOwnerRoles = ["institute_owner", "super_admin"];
  if (planOwnerRoles.includes(role) && !institute.subscriptionSelectedAt) {
    return "/subscribe";
  }

  return "/dashboard";
}
