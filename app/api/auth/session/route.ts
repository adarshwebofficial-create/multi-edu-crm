import { withApiHandler } from "@/lib/server/errors";
import { MEMBERSHIP_ROLE_LABELS } from "@/lib/server/roles";
import {
  SessionInfo,
  toPublicInstitute,
  toPublicUser,
  tryGetCurrentContext,
} from "@/lib/server/auth";

export async function GET() {
  return withApiHandler(async (): Promise<SessionInfo | null> => {
    const ctx = await tryGetCurrentContext();
    if (!ctx) return null;
    const role = ctx.role as keyof typeof MEMBERSHIP_ROLE_LABELS;
    return {
      user: toPublicUser(ctx.user),
      institute: toPublicInstitute(ctx.institute),
      role: ctx.role,
      roleLabel: MEMBERSHIP_ROLE_LABELS[role] ?? ctx.role,
    };
  });
}
