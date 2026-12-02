import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth";
import { getPortalAttendance } from "@/lib/server/portal-service";
import { withApiHandler } from "@/lib/server/errors";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuth();
    const data = await getPortalAttendance(ctx);
    return data;
  });
}
