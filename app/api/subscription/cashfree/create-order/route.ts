import { NextRequest } from "next/server";
import { ApiError, withApiHandler } from "@/lib/server/errors";
import { requireAuth } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import {
  DiscountCodeModel,
  InstituteModel,
  SubscriptionPaymentModel,
} from "@/lib/server/models";
import { SUBSCRIPTION_PLANS, PlanId } from "@/lib/plans";
import {
  createCashfreeOrder,
  getCashfreeEnv,
  isCashfreeConfigured,
} from "@/lib/server/cashfree";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuth();
    if (!isCashfreeConfigured()) {
      throw ApiError.BadRequest(
        "Online payment gateway is not configured yet. Please set CASHFREE_APP_ID and CASHFREE_SECRET_KEY."
      );
    }

    await ensureMongoConnected();
    const body = await req.json().catch(() => ({}));

    const planId = String(body.planId || "").trim().toLowerCase() as PlanId;
    const billingCycle = String(body.billingCycle || "monthly").trim().toLowerCase();
    const discountCode =
      typeof body.discountCode === "string" ? body.discountCode.trim().toUpperCase() : "";
    const returnSource = body.source === "settings" ? "/settings?tab=Billing" : "/subscribe";

    if (!SUBSCRIPTION_PLANS[planId]) {
      throw ApiError.BadRequest("Invalid subscription plan selected.");
    }
    if (billingCycle !== "monthly" && billingCycle !== "annual") {
      throw ApiError.BadRequest("Invalid billing cycle selected.");
    }

    const plan = SUBSCRIPTION_PLANS[planId];
    const baseAmount = billingCycle === "annual" ? plan.annualPrice : plan.monthlyPrice;

    let discountAmount = 0;
    let verifiedCode: string | undefined;

    if (discountCode) {
      const promo = await DiscountCodeModel.findOne({
        code: discountCode,
        isActive: true,
      })
        .lean()
        .exec();
      if (promo) {
        const notExpired = !promo.expiresAt || new Date() <= new Date(promo.expiresAt);
        const withinUses = promo.usedCount < promo.maxUses;
        const meetsMin = !promo.minOrderValue || baseAmount >= promo.minOrderValue;

        if (notExpired && withinUses && meetsMin) {
          verifiedCode = promo.code;
          if (promo.discountType === "percentage") {
            discountAmount = Math.round((baseAmount * promo.discountValue) / 100);
            if (promo.maxDiscountAmount && discountAmount > promo.maxDiscountAmount) {
              discountAmount = promo.maxDiscountAmount;
            }
          } else {
            discountAmount = Math.min(baseAmount, promo.discountValue);
          }
        }
      }
    }

    const finalAmount = Math.max(1, baseAmount - discountAmount);
    const institute = await InstituteModel.findById(ctx.institute._id).lean().exec();
    const orderId = `SUB_${ctx.institute._id.toString().slice(-6)}_${Date.now()}`;

    const origin =
      req.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "https://expecto-edu-crm.vercel.app";

    const returnUrl = `${origin}${returnSource}${
      returnSource.includes("?") ? "&" : "?"
    }cf_order_id=${orderId}`;
    const notifyUrl = `${origin}/api/webhooks/cashfree`;

    const cfOrder = await createCashfreeOrder({
      orderId,
      orderAmount: finalAmount,
      customerId: ctx.user._id.toString(),
      customerName: ctx.user.name || institute?.name || "Institute Owner",
      customerEmail: ctx.user.email,
      customerPhone: institute?.phone || "9999999999",
      returnUrl,
      notifyUrl,
      orderNote: `${plan.name} (${billingCycle}) — ${ctx.institute.name}`,
    });

    await SubscriptionPaymentModel.create({
      instituteId: ctx.institute._id,
      instituteName: ctx.institute.name,
      instituteSlug: ctx.institute.slug,
      userEmail: ctx.user.email,
      planId,
      billingCycle,
      originalAmount: baseAmount,
      discountCode: verifiedCode,
      discountAmount,
      finalAmount,
      utrNumber: orderId,
      paymentGateway: "cashfree",
      gatewayOrderId: orderId,
      status: "pending",
    });

    return {
      orderId,
      cfOrderId: cfOrder.cf_order_id,
      paymentSessionId: cfOrder.payment_session_id,
      amount: finalAmount,
      environment: getCashfreeEnv(),
    };
  });
}
