import { NextResponse } from "next/server";
import { InstituteModel } from "@/lib/server/models";
import { ensureMongoConnected } from "@/lib/server/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureMongoConnected();
    const institutes = await InstituteModel.find({ status: "active" })
      .select("_id name slug logoUrl address phone supportEmail")
      .sort({ name: 1 })
      .lean();

    return NextResponse.json({
      success: true,
      data: institutes.map((i) => ({
        id: i._id.toString(),
        name: i.name,
        slug: i.slug,
        logoUrl: i.logoUrl || null,
        address: i.address || null,
        phone: i.phone || null,
      })),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { message: error.message || "Failed to load institutes" } },
      { status: 500 }
    );
  }
}
