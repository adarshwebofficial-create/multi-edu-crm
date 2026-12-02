import { NextRequest, NextResponse } from "next/server";
import { BatchModel } from "@/lib/server/models";
import { ensureMongoConnected } from "@/lib/server/db";
import mongoose from "mongoose";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, error: { message: "Invalid institute ID" } }, { status: 400 });
    }

    await ensureMongoConnected();
    const batches = await BatchModel.find({
      instituteId: new mongoose.Types.ObjectId(id),
      status: "active",
    })
      .select("_id name code course stream subject maxCapacity studentIds startDate")
      .sort({ name: 1 })
      .lean();

    return NextResponse.json({
      success: true,
      data: batches.map((b) => ({
        id: b._id.toString(),
        name: b.name,
        code: b.code || "",
        subject: b.subject || b.course || "",
        classLevel: b.course || b.stream || "",
        availableSeats: Math.max(0, (b.maxCapacity || 50) - (b.studentIds?.length || 0)),
      })),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { message: error.message || "Failed to load batches" } },
      { status: 500 }
    );
  }
}
