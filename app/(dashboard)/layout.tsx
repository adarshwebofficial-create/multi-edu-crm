import { redirect } from "next/navigation";
import { requiresPlanSelection, tryGetCurrentContext } from "@/lib/server/auth";
import DashboardLayoutClient from "./DashboardLayoutClient";

/**
 * Server-side dashboard layout gate.
 *
 * SECURITY BOUNDARY: This runs on the server before any dashboard content
 * is rendered. It enforces:
 *   1. Authentication (valid session + active user/membership/institute)
 *   2. Onboarding completion (institute.onboardingCompleted === true)
 *   3. Plan selection (institute.subscriptionSelectedAt is set)
 *
 * Steps 2 and 3 form the forced funnel: /signup -> /onboarding -> /subscribe.
 * Without step 3 the owner only saw /subscribe once, via the client-side
 * redirect in the onboarding celebration modal — every later entry (login,
 * refresh, bookmark, "/" ) landed straight on the dashboard.
 *
 * Client-side mirrors in DashboardLayoutClient and (auth)/subscribe are UX
 * conveniences only; this layout is the authoritative boundary.
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await tryGetCurrentContext();

  // Not authenticated → send to login with return URL
  if (!ctx) {
    redirect("/login");
  }

  // Authenticated but onboarding incomplete → send to onboarding
  if (!ctx.institute.onboardingCompleted) {
    redirect("/onboarding");
  }

  // Staff roles (counselor/teacher/accountant/admin) are provisioned by an
  // owner who has already paid, so they are never held at /subscribe.
  // Only institute_owner and super_admin pick the plan.
  const mustSelectPlan =
    ctx.role === "institute_owner" || ctx.role === "super_admin"
      ? requiresPlanSelection(ctx.institute)
      : false;

  if (mustSelectPlan) {
    redirect("/subscribe");
  }

  // All checks passed → render the client-side dashboard shell
  return <DashboardLayoutClient>{children}</DashboardLayoutClient>;
}
