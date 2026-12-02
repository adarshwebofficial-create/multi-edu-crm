import { redirect } from "next/navigation";
import { tryGetCurrentContext } from "@/lib/server/auth";
import SuperAdminLayoutClient from "./SuperAdminLayoutClient";

/**
 * Server-side super admin layout gate.
 *
 * SECURITY BOUNDARY: Runs on the server before any super-admin content
 * renders. Enforces:
 *   1. Authentication (valid session + active user/membership/institute)
 *   2. Role === "super_admin"
 *
 * Client-side role checks in SuperAdminLayoutClient are a UX convenience only.
 */
export default async function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await tryGetCurrentContext();

  if (!ctx) {
    redirect("/login");
  }

  if (ctx.role !== "super_admin") {
    redirect("/dashboard");
  }

  return <SuperAdminLayoutClient userName={ctx.user.name}>{children}</SuperAdminLayoutClient>;
}
