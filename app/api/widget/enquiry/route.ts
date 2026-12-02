import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { LeadModel } from "@/lib/server/models";
import { logger } from "@/lib/server/logger";
import { ensureMongoConnected } from "@/lib/server/db";
import { z } from "zod";

const enquirySchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(200),
  phone: z.string().trim().min(7, "Phone number is too short.").max(30),
  email: z.string().trim().email("Invalid email.").max(254).optional().or(z.literal("")),
  course: z.string().trim().max(200).optional().or(z.literal("")),
  message: z.string().trim().max(2000).optional().or(z.literal("")),
  instituteSlug: z.string().trim().min(1, "Institute slug is required."),
  // Honeypot — hidden field that bots fill but humans don't
  website: z.string().max(0).optional().or(z.literal("")),
  // Timestamp — forms submitted in <3 seconds are likely bots
  _ts: z.coerce.number().optional(),
});

// Simple dedup: phone + institute in last 5 minutes = duplicate
const recentSubmissions = new Map<string, number>();
const DEDUP_WINDOW_MS = 5 * 60 * 1000;

function dedupKey(phone: string, instituteId: string): string {
  return `${phone}:${instituteId}`;
}

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Request body must be valid JSON.");
    }

    const parsed = enquirySchema.parse(body);

    // Honeypot check — if filled, silently reject (don't reveal detection)
    if (parsed.website && parsed.website.length > 0) {
      return { success: true, message: "Thank you! We will get back to you soon." };
    }

    // Time-based bot check — reject if submitted in <2 seconds
    if (parsed._ts) {
      const elapsed = Date.now() - parsed._ts;
      if (elapsed < 2000) {
        logger.warn("Widget: suspicious fast submission rejected", { elapsed });
        return { success: true, message: "Thank you! We will get back to you soon." };
      }
    }

    await ensureMongoConnected();

    // Look up institute by slug
    const { InstituteModel } = await import("@/lib/server/models");
    const institute = await InstituteModel.findOne({ slug: parsed.instituteSlug }).lean().exec();
    if (!institute) {
      // Don't reveal institute existence
      return { success: true, message: "Thank you! We will get back to you soon." };
    }

    // Dedup check — same phone + institute within 5 minutes
    const dKey = dedupKey(parsed.phone, institute._id.toString());
    const lastSubmission = recentSubmissions.get(dKey);
    if (lastSubmission && Date.now() - lastSubmission < DEDUP_WINDOW_MS) {
      logger.info("Widget: duplicate submission blocked", { phone: parsed.phone });
      return { success: true, message: "Thank you! We will get back to you soon." };
    }
    recentSubmissions.set(dKey, Date.now());

    // Cleanup old entries periodically
    if (recentSubmissions.size > 10000) {
      const cutoff = Date.now() - DEDUP_WINDOW_MS;
      for (const [key, ts] of recentSubmissions) {
        if (ts < cutoff) recentSubmissions.delete(key);
      }
    }

    const lead = await LeadModel.create({
      instituteId: institute._id,
      name: parsed.name,
      phone: parsed.phone,
      email: parsed.email || undefined,
      course: parsed.course || undefined,
      notes: parsed.message || undefined,
      source: "website",
      status: "new_enquiry",
      score: "warm",
    });

    logger.info("Website enquiry received", {
      instituteId: institute._id.toString(),
      leadId: (lead as any)._id.toString(),
      name: parsed.name,
    });

    return {
      success: true,
      message: "Thank you! We will get back to you soon.",
    };
  });
}
