import { withApiHandler } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { InstituteModel, SubscriptionPaymentModel } from "@/lib/server/models";

export const dynamic = "force-dynamic";

/**
 * Lightweight polling endpoint for the subscribe page: returns the most recent
 * UTR payment status + fresh institute subscription fields so the client can
 * detect super-admin approve/reject in near real-time (~8s poll).
 */
export async function GET() {
  return withApiHandler(async () => {
    const ctx = await requireRole(["institute_owner"]);
    await ensureMongoConnected();

    const [payment, institute] = await Promise.all([
      SubscriptionPaymentModel.findOne({ instituteId: ctx.institute._id })
        .sort({ createdAt: -1 })
        .lean()
        .exec(),
      InstituteModel.findById(ctx.institute._id).lean().exec(),
    ]);

    return {
      status: payment?.status ?? "none",
      subscriptionStatus: institute?.subscriptionStatus ?? "trial",
      subscriptionExpiresAt: institute?.subscriptionExpiresAt
        ? new Date(institute.subscriptionExpiresAt).toISOString()
        : null,
      paymentId: payment?._id.toString() ?? null,
      planId: payment?.planId ?? null,
      billingCycle: payment?.billingCycle ?? null,
      rejectionReason: payment?.rejectionReason ?? null,
    };
  });
}
