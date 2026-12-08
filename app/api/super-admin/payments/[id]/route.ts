import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { withApiHandler } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import {
  SubscriptionPaymentModel,
  InstituteModel,
  DiscountCodeModel,
  MembershipModel,
} from "@/lib/server/models";
import { getPlanConfig } from "@/lib/plans";
import {
  isEmailConfigured,
  sendPaymentReceiptEmail,
  sendPaymentRejectionEmail,
} from "@/lib/server/email";
import { createNotification } from "@/lib/server/notification-service";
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

    // Owner membership lookup — used by both approve and reject branches to
    // fire-and-forget a notification to the institute owner (risk R4).
    const ownerMembership = await MembershipModel.findOne({
      instituteId: payment.instituteId,
      role: "institute_owner",
      status: "active",
    })
      .lean<{ userId: mongoose.Types.ObjectId }>()
      .exec();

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

      if (ownerMembership) {
        void createNotification({
          instituteId: payment.instituteId,
          recipientUserId: ownerMembership.userId,
          type: "subscription_approved",
          title: "Subscription Activated ✓",
          message: `Your ${getPlanConfig(payment.planId, "active").name} plan is active until ${expiry.toLocaleDateString("en-IN")}`,
          link: "/dashboard",
          severity: "success",
        }).catch((err) => {
          logger.warn("Failed to create subscription_approved notification", { error: (err as Error).message });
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

      const rejectReason = payment.rejectionReason;

      if (isEmailConfigured() && payment.userEmail) {
        void sendPaymentRejectionEmail({
          to: payment.userEmail,
          instituteName: payment.instituteName,
          planName: getPlanConfig(payment.planId, "active").name,
          billingCycle: payment.billingCycle,
          amountPaid: payment.finalAmount,
          utrNumber: payment.utrNumber,
          rejectionReason: rejectReason || "UTR / payment transaction could not be verified in bank statement.",
        }).catch((err) => {
          logger.warn("Failed to send payment rejection email", { error: (err as Error).message });
        });
      }

      if (ownerMembership) {
        void createNotification({
          instituteId: payment.instituteId,
          recipientUserId: ownerMembership.userId,
          type: "subscription_rejected",
          title: "Payment Not Verified",
          message: `Payment for ${getPlanConfig(payment.planId, "active").name} not verified: ${rejectReason || "Payment not verified"}`,
          link: "/subscribe",
          severity: "warning",
        }).catch((err) => {
          logger.warn("Failed to create subscription_rejected notification", { error: (err as Error).message });
        });
      }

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
