import { withApiHandler } from "@/lib/server/errors";
import { isMongoConnected } from "@/lib/server/db";

export const dynamic = "force-dynamic";

export function GET() {
  return withApiHandler(async () => {
    return {
      status: "ok",
      env: typeof process !== "undefined" ? process.env.NODE_ENV ?? "unknown" : "unknown",
      mongoConnected: isMongoConnected(),
      now: new Date().toISOString(),
    };
  });
}
