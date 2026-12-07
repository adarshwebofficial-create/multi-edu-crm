import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireAuth } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import {
  InstituteModel,
  SubscriptionPaymentModel,
  DiscountCodeModel,
  PlatformSettingModel,
  PlanConfigModel,
} from "@/lib/server/models";
import { getCashfreeEnv, isCashfreeConfigured } from "@/lib/server/cashfree";
import { FREE_TRIAL_PLAN } from "@/lib/plans";
import { isEmailConfigured, sendFreeTrialEmail } from "@/lib/server/email";
import { logger } from "@/lib/server/logger";

export const dynamic = "force-dynamic";

const PLAN_PRICES_FALLBACK: Record<string, { monthly: number; annual: number; name: string }> = {
  starter: { monthly: 100, annual: 999, name: "Starter" },
  growth: { monthly: 199, annual: 1999, name: "Growth" },
  enterprise: { monthly: 499, annual: 4999, name: "Pro Enterprise" },
};

export async function GET() {
  return withApiHandler(async () => {
    const ctx = await requireAuth();
    await ensureMongoConnected();

    const [institute, upiSetting, recentPayments] = await Promise.all([
      InstituteModel.findById(ctx.institute._id).lean().exec(),
      PlatformSettingModel.findOne({ key: "platform_upi" }).lean().exec(),
      SubscriptionPaymentModel.find({ instituteId: ctx.institute._id })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean()
        .exec(),
    ]);

    const upiConfig = upiSetting?.value || {
      upiId: "expecto@upi",
      payeeName: "Expecto EduCRM",
      notePrefix: "ExpectoCRM",
    };

    return {
      institute: {
        id: ctx.institute._id.toString(),
        name: institute?.name || ctx.institute.name,
        slug: institute?.slug || ctx.institute.slug,
        subscriptionPlan: institute?.subscriptionPlan || "free_trial",
        subscriptionStatus: institute?.subscriptionStatus || "trial",
        subscriptionExpiresAt: institute?.subscriptionExpiresAt || null,
        subscriptionBillingCycle: institute?.subscriptionBillingCycle || null,
      },
      upiConfig,
      cashfreeEnabled: isCashfreeConfigured(),
      cashfreeEnv: getCashfreeEnv(),
      recentPayments: recentPayments.map((p) => ({
        id: p._id.toString(),
        planId: p.planId,
        billingCycle: p.billingCycle,
        finalAmount: p.finalAmount,
        originalAmount: p.originalAmount,
        discountCode: p.discountCode || null,
        discountAmount: p.discountAmount || 0,
        utrNumber: p.utrNumber,
        status: p.status,
        rejectionReason: p.rejectionReason || null,
        createdAt: p.createdAt,
      })),
    };
  });
}

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuth();
    await ensureMongoConnected();

    const body = await req.json().catch(() => ({}));

    // Handle Trial activation — always starts on "free_trial" (Starter limits)
    // so trial users cannot unlock Growth/Pro Enterprise features for free.
    if (body.action === "start_trial") {
      // Prevent re-trial: if the institute already had a trial or any subscription,
      // reject the request so that the same account cannot claim unlimited free trials.
      const freshInstitute = await InstituteModel.findById(ctx.institute._id).lean().exec();
      if (freshInstitute?.subscriptionSelectedAt) {
        return NextResponse.json(
          {
            success: false,
            error: { message: "Your institute has already used its free trial or selected a plan. Please subscribe to continue." },
          },
          { status: 400 }
        );
      }

      const planToSet = "free_trial";
      const trialDays = 7;
      const trialEnd = new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000);

      await InstituteModel.findByIdAndUpdate(ctx.institute._id, {
        $set: {
          subscriptionPlan: planToSet,
          subscriptionStatus: "trial",
          subscriptionExpiresAt: trialEnd,
          subscriptionBillingCycle: "monthly",
          subscriptionSelectedAt: new Date(),
        },
      });

      if (isEmailConfigured() && ctx.user.email) {
        void sendFreeTrialEmail({
          to: ctx.user.email,
          instituteName: ctx.institute.name,
          validTill: trialEnd,
          features: FREE_TRIAL_PLAN.highlights,
        }).catch((err) => {
          logger.warn("Failed to send free trial email", { error: (err as Error).message });
        });
      }

      return {
        success: true,
        message: `Your ${trialDays}-day free trial (Starter limits) is now active!`,
        subscriptionPlan: planToSet,
        subscriptionStatus: "trial",
        subscriptionExpiresAt: trialEnd.toISOString(),
      };
    }

    const planId = (body.planId || "").trim().toLowerCase();
    const billingCycle = (body.billingCycle || "monthly").trim().toLowerCase() as "monthly" | "annual";
    const rawUtr = (body.utrNumber || "").trim();
    const discountCode = typeof body.discountCode === "string" ? body.discountCode.trim().toUpperCase() : "";

    if (!PLAN_PRICES_FALLBACK[planId]) {
      return NextResponse.json(
        { success: false, error: { message: "Invalid subscription plan selected." } },
        { status: 400 }
      );
    }

    if (billingCycle !== "monthly" && billingCycle !== "annual") {
      return NextResponse.json(
        { success: false, error: { message: "Invalid billing cycle selected." } },
        { status: 400 }
      );
    }

    if (!rawUtr || rawUtr.length < 6) {
      return NextResponse.json(
        { success: false, error: { message: "Please provide a valid 12-digit UPI UTR or Transaction Reference number." } },
        { status: 400 }
      );
    }

    // Check if duplicate pending UTR exists
    const existingPayment = await SubscriptionPaymentModel.findOne({
      utrNumber: rawUtr,
      status: { $in: ["pending", "approved"] },
    }).lean().exec();

    if (existingPayment) {
      return NextResponse.json(
        {
          success: false,
          error: { message: "This UTR / Reference ID has already been submitted or approved. Please verify your transaction receipt." },
        },
        { status: 400 }
      );
    }

    const planConfig = await PlanConfigModel.findOne({ planId }).lean().exec() ?? null;
    const baseAmount = billingCycle === "monthly"
      ? (planConfig?.monthlyPrice ?? PLAN_PRICES_FALLBACK[planId]?.monthly)
      : (planConfig?.annualPrice ?? PLAN_PRICES_FALLBACK[planId]?.annual);
    let discountAmount = 0;
    let verifiedCode = "";

    if (discountCode) {
      const promo = await DiscountCodeModel.findOne({ code: discountCode, isActive: true }).lean().exec();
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

    const payment = await SubscriptionPaymentModel.create({
      instituteId: ctx.institute._id,
      instituteName: ctx.institute.name,
      instituteSlug: ctx.institute.slug,
      userEmail: ctx.user.email,
      planId,
      billingCycle,
      originalAmount: baseAmount,
      discountCode: verifiedCode || undefined,
      discountAmount,
      finalAmount,
      utrNumber: rawUtr,
      status: "pending",
    });

    // Mark the plan as chosen so the dashboard gate stops re-forcing /subscribe
    // while the payment awaits approval. Entitlements (plan/status/limits) stay
    // on free_trial until a super-admin approves — see /api/super-admin/payments.
    await InstituteModel.findByIdAndUpdate(
      ctx.institute._id,
      { $set: { subscriptionSelectedAt: new Date() } },
      { timestamps: false }
    );

    return {
      success: true,
      message: "Payment proof submitted successfully. Platform team will verify within 1-2 hours.",
      payment: {
        id: payment._id.toString(),
        planId: payment.planId,
        finalAmount: payment.finalAmount,
        utrNumber: payment.utrNumber,
        status: payment.status,
        createdAt: payment.createdAt,
      },
    };
  });
}
