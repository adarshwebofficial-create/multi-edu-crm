import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { StudentModel } from "@/lib/server/models";
import { withInstituteScope } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    const phone = new URL(req.url).searchParams.get("phone")?.trim() || "";
    if (!phone || phone.length < 7) {
      return { exists: false, phone };
    }
    await ensureMongoConnected();
    const existing = await StudentModel.findOne(
      withInstituteScope(ctx, { phone })
    ).lean().exec();

    if (existing) {
      return {
        exists: true,
        phone,
        student: {
          id: existing._id.toString(),
          fullName: `${(existing as any).firstName} ${(existing as any).lastName}`.trim(),
          admissionNumber: (existing as any).admissionNumber,
          phone: (existing as any).phone,
        },
      };
    }
    return { exists: false, phone };
  });
}
