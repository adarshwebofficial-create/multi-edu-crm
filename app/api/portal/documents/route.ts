import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireAuth } from "@/lib/server/auth";
import { getPortalMe } from "@/lib/server/portal-service";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuth();
    const me = await getPortalMe(ctx);
    return me.student.documents || [];
  });
}
