import { NextRequest } from "next/server";
import { ApiError, withApiHandler } from "@/lib/server/errors";
import { requireAuth } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { DiscountCodeModel } from "@/lib/server/models";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    await requireAuth();
    await ensureMongoConnected();

    const body = await req.json().catch(() => ({}));
    const rawCode = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
    const planAmount = typeof body.planAmount === "number" ? body.planAmount : Number(body.planAmount);

    if (!rawCode) {
      throw ApiError.BadRequest("Please enter a discount code.");
    }

    if (!Number.isFinite(planAmount) || planAmount <= 0) {
      throw ApiError.BadRequest("Invalid plan amount.");
    }

    const promo = await DiscountCodeModel.findOne({ code: rawCode }).lean().exec();

    if (!promo) {
      throw ApiError.BadRequest(`Code "${rawCode}" is invalid. Please check and try again.`);
    }

    if (!promo.isActive) {
      throw ApiError.BadRequest(`Code "${rawCode}" is no longer active.`);
    }

    if (promo.expiresAt && new Date() > new Date(promo.expiresAt)) {
      throw ApiError.BadRequest(`Code "${rawCode}" has expired.`);
    }

    if (promo.usedCount >= promo.maxUses) {
      throw ApiError.BadRequest(`Code "${rawCode}" has reached its maximum redemption limit.`);
    }

    if (promo.minOrderValue && planAmount < promo.minOrderValue) {
      throw ApiError.BadRequest(`Code "${rawCode}" requires a minimum order amount of ₹${promo.minOrderValue}.`);
    }

    let discountAmount = 0;
    if (promo.discountType === "percentage") {
      discountAmount = Math.round((planAmount * promo.discountValue) / 100);
      if (promo.maxDiscountAmount && discountAmount > promo.maxDiscountAmount) {
        discountAmount = promo.maxDiscountAmount;
      }
    } else {
      discountAmount = Math.min(planAmount, promo.discountValue);
    }

    const finalAmount = Math.max(1, planAmount - discountAmount);

    return {
      valid: true,
      code: promo.code,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      discountAmount,
      originalAmount: planAmount,
      finalAmount,
      message:
        promo.discountType === "percentage"
          ? `${promo.discountValue}% discount applied (saved ₹${discountAmount})`
          : `Flat ₹${discountAmount} discount applied`,
    };
  });
}
