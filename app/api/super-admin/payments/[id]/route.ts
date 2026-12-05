import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import {
  SubscriptionPaymentModel,
  InstituteModel,
  DiscountCodeModel,
} from "@/lib/server/models";
import { getPlanConfig } from "@/lib/plans";
import { isEmailConfigured, sendPaymentReceiptEmail } from "@/lib/server/email";
import { logger } from "@/lib/server/logger";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  segmentData: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    const ctx = await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const { id } = await segmentData.params;
    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const rejectionReason = body.rejectionReason?.trim();

    if (action !== "approve" && action !== "reject") {
      return NextResponse.json(
        { success: false, error: { message: "Invalid action. Must be 'approve' or 'reject'." } },
        { status: 400 }
      );
    }

    const payment = await SubscriptionPaymentModel.findById(id).exec();
    if (!payment) {
      return NextResponse.json(
        { success: false, error: { message: "Payment request not found." } },
        { status: 404 }
      );
    }

    if (payment.status !== "pending") {
      return NextResponse.json(
        { success: false, error: { message: `Payment is already ${payment.status}.` } },
        { status: 400 }
      );
    }

    if (action === "approve") {
      const now = new Date();
      const expiry = new Date(now);
      if (payment.billingCycle === "annual") {
        expiry.setFullYear(expiry.getFullYear() + 1);
      } else {
        expiry.setDate(expiry.getDate() + 30);
      }

      payment.status = "approved";
      payment.approvedBy = ctx.user._id;
      payment.approvedAt = now;
      payment.subscriptionStart = now;
      payment.subscriptionEnd = expiry;
      await payment.save();

      // Update Institute subscription status
      await InstituteModel.findByIdAndUpdate(payment.instituteId, {
        subscriptionPlan: payment.planId,
        subscriptionStatus: "active",
        subscriptionBillingCycle: payment.billingCycle,
        subscriptionExpiresAt: expiry,
        subscriptionSelectedAt: now,
      }).exec();

      // Increment discount code usage if applicable
      if (payment.discountCode) {
        await DiscountCodeModel.updateOne(
          { code: payment.discountCode },
          { $inc: { usedCount: 1 } }
        ).exec();
      }

      if (isEmailConfigured() && payment.userEmail) {
        const planCfg = getPlanConfig(payment.planId, "active");
        void sendPaymentReceiptEmail({
          to: payment.userEmail,
          instituteName: payment.instituteName,
          planName: planCfg.name,
          billingCycle: payment.billingCycle,
          amountPaid: payment.finalAmount,
          transactionId: payment.utrNumber,
          paidAt: now,
          validTill: expiry,
          features: planCfg.highlights,
        }).catch((err) => {
          logger.warn("Failed to send manual UTR receipt email", { error: (err as Error).message });
        });
      }

      return {
        success: true,
        message: `Payment approved. Institute subscription activated till ${expiry.toLocaleDateString("en-IN")}.`,
        payment: {
          id: payment._id.toString(),
          status: payment.status,
          subscriptionEnd: expiry,
        },
      };
    } else {
      payment.status = "rejected";
      payment.rejectionReason = rejectionReason || "UTR / payment transaction could not be verified in bank statement.";
      await payment.save();

      return {
        success: true,
        message: "Payment request rejected.",
        payment: {
          id: payment._id.toString(),
          status: payment.status,
          rejectionReason: payment.rejectionReason,
        },
      };
    }
  });
}
