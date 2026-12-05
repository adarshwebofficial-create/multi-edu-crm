import crypto from "crypto";
import {
  DiscountCodeModel,
  InstituteModel,
  SubscriptionPaymentModel,
} from "./models";
import { logger } from "./logger";
import { getPlanConfig } from "@/lib/plans";
import { isEmailConfigured, sendPaymentReceiptEmail } from "./email";

const CASHFREE_API_VERSION = "2023-08-01";

export function getCashfreeEnv(): "production" | "sandbox" {
  const raw = (process.env.CASHFREE_ENV || "").trim().toUpperCase();
  if (raw === "PRODUCTION" || raw === "PROD" || raw === "LIVE") {
    return "production";
  }
  return "sandbox";
}

function getCashfreeBaseUrl(): string {
  return getCashfreeEnv() === "production"
    ? "https://api.cashfree.com/pg"
    : "https://sandbox.cashfree.com/pg";
}

export function isCashfreeConfigured(): boolean {
  return Boolean(
    process.env.CASHFREE_APP_ID?.trim() && process.env.CASHFREE_SECRET_KEY?.trim()
  );
}

function getCashfreeHeaders(): Record<string, string> {
  const appId = process.env.CASHFREE_APP_ID?.trim();
  const secretKey = process.env.CASHFREE_SECRET_KEY?.trim();
  if (!appId || !secretKey) {
    throw new Error("Cashfree API credentials (CASHFREE_APP_ID / CASHFREE_SECRET_KEY) are not configured.");
  }
  return {
    "Content-Type": "application/json",
    "x-api-version": CASHFREE_API_VERSION,
    "x-client-id": appId,
    "x-client-secret": secretKey,
  };
}

export interface CreateCashfreeOrderInput {
  orderId: string;
  orderAmount: number;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  returnUrl: string;
  notifyUrl?: string;
  orderNote?: string;
}

export interface CashfreeOrderResponse {
  cf_order_id: string;
  order_id: string;
  order_status: string;
  payment_session_id: string;
  order_amount: number;
}

export async function createCashfreeOrder(
  input: CreateCashfreeOrderInput
): Promise<CashfreeOrderResponse> {
  // Cashfree requires a valid 10-digit Indian phone number
  const cleanDigits = (input.customerPhone || "").replace(/\D/g, "");
  const phone = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : "9999999999";

  const payload: Record<string, unknown> = {
    order_id: input.orderId,
    order_amount: input.orderAmount,
    order_currency: "INR",
    customer_details: {
      customer_id: input.customerId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48),
      customer_name: (input.customerName || "Institute Owner").slice(0, 90),
      customer_email: input.customerEmail,
      customer_phone: phone,
    },
    order_meta: {
      return_url: input.returnUrl,
      ...(input.notifyUrl ? { notify_url: input.notifyUrl } : {}),
    },
    order_note: input.orderNote || "Expecto EduCRM Subscription",
  };

  const res = await fetch(`${getCashfreeBaseUrl()}/orders`, {
    method: "POST",
    headers: getCashfreeHeaders(),
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.payment_session_id) {
    logger.error("Cashfree create order failed", {
      status: res.status,
      message: data?.message,
      code: data?.code,
    });
    throw new Error(data?.message || "Failed to initiate Cashfree payment order.");
  }

  return data as CashfreeOrderResponse;
}

export async function getCashfreeOrder(orderId: string): Promise<CashfreeOrderResponse> {
  const res = await fetch(
    `${getCashfreeBaseUrl()}/orders/${encodeURIComponent(orderId)}`,
    {
      method: "GET",
      headers: getCashfreeHeaders(),
      cache: "no-store",
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || "Could not fetch order status from Cashfree.");
  }
  return data as CashfreeOrderResponse;
}

export async function getCashfreeOrderPayments(orderId: string): Promise<Array<{
  cf_payment_id?: string | number;
  payment_status?: string;
  bank_reference?: string;
}>> {
  const res = await fetch(
    `${getCashfreeBaseUrl()}/orders/${encodeURIComponent(orderId)}/payments`,
    {
      method: "GET",
      headers: getCashfreeHeaders(),
      cache: "no-store",
    }
  );
  const data = await res.json().catch(() => []);
  if (!res.ok || !Array.isArray(data)) return [];
  return data;
}

/**
 * Verifies Cashfree webhook HMAC-SHA256 signature:
 * base64(hmac_sha256(timestamp + rawBody, CASHFREE_SECRET_KEY))
 */
export function verifyCashfreeWebhookSignature(
  rawBody: string,
  timestamp: string | null,
  signature: string | null
): boolean {
  const secret = process.env.CASHFREE_SECRET_KEY?.trim();
  if (!secret || !timestamp || !signature) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(timestamp + rawBody)
    .digest("base64");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Atomically approves a pending SubscriptionPayment and activates the institute's plan.
 * Safe against concurrent webhook + frontend verify calls (only transitions `pending` -> `approved`).
 */
export async function activateSubscriptionFromCashfreeOrder(params: {
  orderId: string;
  gatewayPaymentId?: string;
  bankReference?: string;
}): Promise<{ activated: boolean; alreadyApproved: boolean; subscriptionEnd?: Date }> {
  const now = new Date();
  const existing = await SubscriptionPaymentModel.findOne({
    gatewayOrderId: params.orderId,
  }).exec();

  if (!existing) {
    return { activated: false, alreadyApproved: false };
  }

  if (existing.status === "approved") {
    return {
      activated: false,
      alreadyApproved: true,
      subscriptionEnd: existing.subscriptionEnd,
    };
  }

  const expiry = new Date(now);
  if (existing.billingCycle === "annual") {
    expiry.setFullYear(expiry.getFullYear() + 1);
  } else {
    expiry.setDate(expiry.getDate() + 30);
  }

  const updated = await SubscriptionPaymentModel.findOneAndUpdate(
    { _id: existing._id, status: "pending" },
    {
      $set: {
        status: "approved",
        approvedAt: now,
        subscriptionStart: now,
        subscriptionEnd: expiry,
        ...(params.gatewayPaymentId ? { gatewayPaymentId: params.gatewayPaymentId } : {}),
        ...(params.bankReference ? { utrNumber: params.bankReference } : {}),
      },
    },
    { returnDocument: "after" }
  ).exec();

  if (!updated) {
    // Lost a race to another concurrent call that already approved it
    return { activated: false, alreadyApproved: true, subscriptionEnd: existing.subscriptionEnd };
  }

  await InstituteModel.findByIdAndUpdate(updated.instituteId, {
    $set: {
      subscriptionPlan: updated.planId,
      subscriptionStatus: "active",
      subscriptionBillingCycle: updated.billingCycle,
      subscriptionExpiresAt: expiry,
      subscriptionSelectedAt: now,
    },
  }).exec();

  if (updated.discountCode) {
    await DiscountCodeModel.updateOne(
      { code: updated.discountCode },
      { $inc: { usedCount: 1 } }
    ).exec();
  }

  logger.info("Cashfree subscription activated", {
    instituteId: updated.instituteId.toString(),
    planId: updated.planId,
    orderId: params.orderId,
  });

  if (isEmailConfigured() && updated.userEmail) {
    const planCfg = getPlanConfig(updated.planId, "active");
    void sendPaymentReceiptEmail({
      to: updated.userEmail,
      instituteName: updated.instituteName,
      planName: planCfg.name,
      billingCycle: updated.billingCycle,
      amountPaid: updated.finalAmount,
      transactionId: params.bankReference || params.gatewayPaymentId || params.orderId,
      paidAt: now,
      validTill: expiry,
      features: planCfg.highlights,
    }).catch((err) => {
      logger.warn("Failed to send Cashfree receipt email", { error: (err as Error).message });
    });
  }

  return { activated: true, alreadyApproved: false, subscriptionEnd: expiry };
}
