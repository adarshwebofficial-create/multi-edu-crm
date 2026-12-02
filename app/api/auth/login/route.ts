import { NextResponse } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import { loginInputSchema } from "@/lib/server/validation";
import { loginWithPassword } from "@/lib/server/auth-service";

export async function POST(req: Request) {
  let body: unknown = undefined;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "E_INVALID_JSON",
          message: "Request body must be valid JSON.",
        },
      },
      { status: 400 }
    );
  }

  return withApiHandler(async () => {
    const parsed = loginInputSchema.parse(body);
    return loginWithPassword(parsed);
  });
}
