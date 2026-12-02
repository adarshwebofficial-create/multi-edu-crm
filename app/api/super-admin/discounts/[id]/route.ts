import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { DiscountCodeModel } from "@/lib/server/models";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  segmentData: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const { id } = await segmentData.params;
    const body = await req.json().catch(() => ({}));

    const promo = await DiscountCodeModel.findById(id).exec();
    if (!promo) {
      return NextResponse.json(
        { success: false, error: { message: "Discount code not found." } },
        { status: 404 }
      );
    }

    if (typeof body.isActive === "boolean") {
      promo.isActive = body.isActive;
    }
    if (body.maxUses && Number(body.maxUses) > 0) {
      promo.maxUses = Number(body.maxUses);
    }
    if (body.expiresAt) {
      promo.expiresAt = new Date(body.expiresAt);
    }

    await promo.save();

    return {
      success: true,
      message: `Discount code "${promo.code}" updated.`,
      discount: {
        id: promo._id.toString(),
        code: promo.code,
        isActive: promo.isActive,
        maxUses: promo.maxUses,
      },
    };
  });
}

export async function DELETE(
  _req: NextRequest,
  segmentData: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const { id } = await segmentData.params;
    const deleted = await DiscountCodeModel.findByIdAndDelete(id).exec();

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: { message: "Discount code not found." } },
        { status: 404 }
      );
    }

    return {
      success: true,
      message: `Discount code "${deleted.code}" deleted successfully.`,
    };
  });
}
