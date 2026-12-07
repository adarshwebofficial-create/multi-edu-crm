import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { DiscountCodeModel } from "@/lib/server/models";

export const dynamic = "force-dynamic";

export async function GET() {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const discounts = await DiscountCodeModel.find()
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    const now = new Date();
    return {
      discounts: discounts.map((d) => {
        const isExpired = !!(d.expiresAt && new Date(d.expiresAt) < now);
        return {
          id: d._id.toString(),
          code: d.code,
          discountType: d.discountType,
          discountValue: d.discountValue,
          minOrderValue: d.minOrderValue || 0,
          maxDiscountAmount: d.maxDiscountAmount || null,
          maxUses: d.maxUses,
          usedCount: d.usedCount,
          expiresAt: d.expiresAt || null,
          isActive: d.isActive,
          isExpired,
          notes: d.notes || "",
          createdAt: d.createdAt,
        };
      }),
    };
  });
}

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const body = await req.json().catch(() => ({}));
    const rawCode = (body.code || "").trim().toUpperCase();
    const discountType = body.discountType === "flat" ? "flat" : "percentage";
    const discountValue = Number(body.discountValue);
    const minOrderValue = Number(body.minOrderValue) || 0;
    const maxDiscountAmount = body.maxDiscountAmount ? Number(body.maxDiscountAmount) : undefined;
    const maxUses = Number(body.maxUses) || 100;
    const expiresAt = body.expiresAt ? new Date(body.expiresAt) : undefined;
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";

    if (!rawCode || rawCode.length < 3) {
      return NextResponse.json(
        { success: false, error: { message: "Promo code must be at least 3 alphanumeric characters." } },
        { status: 400 }
      );
    }

    if (isNaN(discountValue) || discountValue <= 0) {
      return NextResponse.json(
        { success: false, error: { message: "Please provide a valid positive discount value." } },
        { status: 400 }
      );
    }

    if (discountType === "percentage" && discountValue > 100) {
      return NextResponse.json(
        { success: false, error: { message: "Percentage discount cannot exceed 100%." } },
        { status: 400 }
      );
    }

    // Check duplicate
    const existing = await DiscountCodeModel.findOne({ code: rawCode }).lean().exec();
    if (existing) {
      return NextResponse.json(
        { success: false, error: { message: `Discount code "${rawCode}" already exists.` } },
        { status: 400 }
      );
    }

    const created = await DiscountCodeModel.create({
      code: rawCode,
      discountType,
      discountValue,
      minOrderValue,
      maxDiscountAmount,
      maxUses,
      usedCount: 0,
      expiresAt,
      isActive: true,
      notes,
    });

    return {
      success: true,
      message: `Discount code "${created.code}" created successfully.`,
      discount: {
        id: created._id.toString(),
        code: created.code,
        discountType: created.discountType,
        discountValue: created.discountValue,
        maxUses: created.maxUses,
        isActive: created.isActive,
      },
    };
  });
}
