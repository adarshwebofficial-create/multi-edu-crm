import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { PlatformSettingModel } from "@/lib/server/models";

export const dynamic = "force-dynamic";

export async function GET() {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const upiSetting = await PlatformSettingModel.findOne({ key: "platform_upi" }).lean().exec();

    return {
      upi: upiSetting?.value || {
        upiId: "expecto@upi",
        payeeName: "Expecto EduCRM",
        notePrefix: "ExpectoCRM",
      },
    };
  });
}

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const body = await req.json().catch(() => ({}));
    const upiId = (body.upiId || "").trim();
    const payeeName = (body.payeeName || "").trim();
    const notePrefix = (body.notePrefix || "ExpectoCRM").trim();

    if (!upiId || !upiId.includes("@")) {
      return NextResponse.json(
        { success: false, error: { message: "Please provide a valid UPI ID (e.g. yourname@okhdfcbank or 9876543210@paytm)." } },
        { status: 400 }
      );
    }

    if (!payeeName) {
      return NextResponse.json(
        { success: false, error: { message: "Payee Name is required." } },
        { status: 400 }
      );
    }

    await PlatformSettingModel.findOneAndUpdate(
      { key: "platform_upi" },
      {
        key: "platform_upi",
        value: { upiId, payeeName, notePrefix },
        updatedAt: new Date(),
      },
      { upsert: true, new: true }
    ).exec();

    return {
      success: true,
      message: "Platform UPI settings saved successfully.",
      upi: { upiId, payeeName, notePrefix },
    };
  });
}
