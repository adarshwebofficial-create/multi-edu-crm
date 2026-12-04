import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { materialCreateSchema } from "@/lib/server/validation";
import { listMaterials, createMaterial } from "@/lib/server/material-service";
import { hasPlanFeature } from "@/lib/plans";

const ALLOWED_ROLES = ["institute_owner", "admin", "teacher", "super_admin"] as const;

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    // All staff can view, student cannot
    if ((ctx.role as string) === "student" || (ctx.role as string) === "parent") {
      throw ApiError.Forbidden("Students cannot access this.");
    }
    return listMaterials(ctx);
  });
}

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!ALLOWED_ROLES.includes(ctx.role as any)) {
      throw ApiError.Forbidden("Only owner, admin or teacher can upload materials.");
    }
    if (
      !hasPlanFeature(
        ctx.institute.subscriptionPlan,
        ctx.institute.subscriptionStatus,
        ctx.institute.subscriptionExpiresAt,
        "studyMaterials"
      )
    ) {
      throw ApiError.Forbidden(
        "Study Material uploads are unlocked on the Starter plan (₹50/mo) and above. Upgrade your plan to share notes and PDFs.",
        { code: "E_PLAN_LIMIT_REACHED" }
      );
    }

    const contentType = req.headers.get("content-type") || "";
    let body: Record<string, unknown> = {};
    let file: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      for (const [key, value] of fd.entries()) {
        if (typeof value === "string") {
          body[key] = value;
        }
      }
      const f = fd.get("file") as File | null;
      if (f && typeof f === "object" && "arrayBuffer" in f && (f as File).size > 0) {
        file = f as File;
      }
    } else {
      try {
        body = (await req.json()) as Record<string, unknown>;
      } catch {
        throw ApiError.BadRequest("Invalid JSON.");
      }
    }

    const parsed = materialCreateSchema.parse(body);
    const result = await createMaterial(ctx, parsed, file);
    return result;
  });
}
