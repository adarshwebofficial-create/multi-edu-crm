import { NextRequest } from "next/server";
import { ApiError, withApiHandler } from "@/lib/server/errors";
import { requireAuth } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { SubscriptionPaymentModel } from "@/lib/server/models";
import {
  activateSubscriptionFromCashfreeOrder,
  getCashfreeOrder,
  getCashfreeOrderPayments,
  isCashfreeConfigured,
} from "@/lib/server/cashfree";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuth();
    if (!isCashfreeConfigured()) {
      throw ApiError.BadRequest("Cashfree payment gateway is not configured.");
    }

    await ensureMongoConnected();
    const body = await req.json().catch(() => ({}));
    const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";

    if (!orderId) {
      throw ApiError.BadRequest("Order ID is required.");
    }

    const paymentRecord = await SubscriptionPaymentModel.findOne({
      gatewayOrderId: orderId,
      instituteId: ctx.institute._id,
    }).exec();

    if (!paymentRecord) {
      throw ApiError.NotFound("Payment order not found for your institute.");
    }

    if (paymentRecord.status === "approved") {
      return {
        paid: true,
        alreadyApproved: true,
        planId: paymentRecord.planId,
        subscriptionEnd: paymentRecord.subscriptionEnd,
        message: "Subscription is active!",
      };
    }

    const cfOrder = await getCashfreeOrder(orderId);
    if (cfOrder.order_status !== "PAID") {
      return {
        paid: false,
        orderStatus: cfOrder.order_status,
        message:
          cfOrder.order_status === "ACTIVE"
            ? "Payment is not completed yet."
            : `Order status: ${cfOrder.order_status}`,
      };
    }

    // Fetch payment details (cf_payment_id & UTR/bank_reference) for audit trail
    const payments = await getCashfreeOrderPayments(orderId);
    const successPayment = payments.find((p) => p.payment_status === "SUCCESS") || payments[0];

    const result = await activateSubscriptionFromCashfreeOrder({
      orderId,
      gatewayPaymentId: successPayment?.cf_payment_id
        ? String(successPayment.cf_payment_id)
        : undefined,
      bankReference: successPayment?.bank_reference || undefined,
    });

    return {
      paid: true,
      activated: result.activated,
      alreadyApproved: result.alreadyApproved,
      planId: paymentRecord.planId,
      subscriptionEnd: result.subscriptionEnd,
      message: "Payment verified! Your subscription plan is now active.",
    };
  });
}
