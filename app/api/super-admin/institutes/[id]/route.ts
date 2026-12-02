import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireRole } from "@/lib/server/auth";
import { ensureMongoConnected } from "@/lib/server/db";
import { InstituteModel } from "@/lib/server/models";
import mongoose from "mongoose";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withApiHandler(async () => {
    await requireRole(["super_admin"]);
    await ensureMongoConnected();

    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw ApiError.BadRequest("Invalid institute ID.");
    }

    const body = await req.json().catch(() => ({}));
    const { status } = body;

    if (!["active", "suspended"].includes(status)) {
      throw ApiError.BadRequest("Status must be either 'active' or 'suspended'.");
    }

    const institute = await InstituteModel.findByIdAndUpdate(
      id,
      { status },
      { new: true }
    ).exec();

    if (!institute) {
      throw ApiError.NotFound("Institute not found.");
    }

    return {
      success: true,
      message: `Institute ${institute.name} is now ${status}.`,
      data: {
        id: institute._id.toString(),
        name: institute.name,
        status: institute.status,
      },
    };
  });
}
