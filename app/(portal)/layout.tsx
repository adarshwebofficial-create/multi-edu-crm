import { redirect } from "next/navigation";
import { tryGetCurrentContext } from "@/lib/server/auth";
import PortalLayoutClient from "./PortalLayoutClient";

/**
 * Server-side portal layout gate.
 *
 * SECURITY BOUNDARY: Runs on the server before any portal content renders.
 * Enforces:
 *   1. Authentication (valid session + active user/membership/institute)
 *   2. Role is "student" or "parent" (institute staff cannot access portal)
 *
 * Client-side checks in PortalLayoutClient are UX convenience only.
 */
export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await tryGetCurrentContext();

  if (!ctx) {
    redirect("/login");
  }

  // Staff members should use the dashboard, not the portal
  if (ctx.role !== "student" && ctx.role !== "parent") {
    redirect("/dashboard");
  }

  return <PortalLayoutClient>{children}</PortalLayoutClient>;
}
