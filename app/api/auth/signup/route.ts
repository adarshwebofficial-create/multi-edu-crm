import { NextResponse } from "next/server";
import { withApiHandler } from "@/lib/server/errors";
import {
  instituteSignupInputSchema,
} from "@/lib/server/validation";
import { signupInstituteOwner } from "@/lib/server/auth-service";
import { logger } from "@/lib/server/logger";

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
    const parsed = instituteSignupInputSchema.parse(body);
    logger.info("Processing institute signup", {
      email: parsed.email,
      instituteName: parsed.instituteName,
    });
    const result = await signupInstituteOwner(parsed);
    return result;
  });
}
