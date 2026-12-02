import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireAuth } from "@/lib/server/auth";
import { listPortalMaterials } from "@/lib/server/material-service";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuth();
    const data = await listPortalMaterials(ctx);
    return data;
  });
}
