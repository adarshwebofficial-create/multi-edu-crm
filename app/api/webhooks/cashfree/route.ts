import { NextRequest, NextResponse } from "next/server";
import { ensureMongoConnected } from "@/lib/server/db";
import { logger } from "@/lib/server/logger";
import {
  activateSubscriptionFromCashfreeOrder,
  verifyCashfreeWebhookSignature,
} from "@/lib/server/cashfree";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const timestamp = req.headers.get("x-webhook-timestamp");
    const signature = req.headers.get("x-webhook-signature");

    if (!verifyCashfreeWebhookSignature(rawBody, timestamp, signature)) {
      logger.warn("Cashfree webhook signature verification failed");
      return NextResponse.json(
        { success: false, error: "Invalid webhook signature" },
        { status: 401 }
      );
    }

    const payload = JSON.parse(rawBody);
    const eventType = payload?.type;
    const orderId = payload?.data?.order?.order_id;
    const paymentStatus = payload?.data?.payment?.payment_status;
    const cfPaymentId = payload?.data?.payment?.cf_payment_id;
    const bankRef = payload?.data?.payment?.bank_reference;

    if (eventType === "PAYMENT_SUCCESS_WEBHOOK" && paymentStatus === "SUCCESS" && orderId) {
      await ensureMongoConnected();
      await activateSubscriptionFromCashfreeOrder({
        orderId: String(orderId),
        gatewayPaymentId: cfPaymentId ? String(cfPaymentId) : undefined,
        bankReference: bankRef ? String(bankRef) : undefined,
      });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    logger.error("Cashfree webhook processing error", { error: err?.message });
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
