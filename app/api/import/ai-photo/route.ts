import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";

const ALLOWED_ROLES = ["institute_owner", "admin"];

const EXTRACT_PROMPT =
  "This is a photo of a student register/notebook from an Indian coaching institute. " +
  "Extract all student data you can find as a JSON array. " +
  "Each student object should have these fields (use null if not found): " +
  "firstName, lastName, phone, guardianName, guardianPhone, email, admissionNumber, batchName, totalFees, paidAmount, address. " +
  "Return ONLY valid JSON array, no explanation.";

export async function POST(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!ALLOWED_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("Only institute owners and admins can use AI photo import.");
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      throw ApiError.BadRequest("Request must be multipart/form-data.");
    }

    const imageField = formData.get("image");
    if (!imageField || typeof imageField === "string") {
      throw ApiError.BadRequest("An 'image' file field is required.");
    }

    const file = imageField as File;
    const arrayBuffer = await file.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");
    const mimeType = file.type || "image/jpeg";

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw ApiError.BadRequest("Gemini API key is not configured.");
    }

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;

    let geminiRes: Response;
    try {
      geminiRes = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: base64Data,
                  },
                },
                { text: EXTRACT_PROMPT },
              ],
            },
          ],
        }),
      });
    } catch (err) {
      throw ApiError.BadRequest(`Failed to reach Gemini API: ${(err as Error).message}`);
    }

    if (!geminiRes.ok) {
      const errText = await geminiRes.text().catch(() => "");
      throw ApiError.BadRequest(`Gemini API error (${geminiRes.status}): ${errText.slice(0, 200)}`);
    }

    let geminiJson: unknown;
    try {
      geminiJson = await geminiRes.json();
    } catch {
      return { students: [] };
    }

    let rawText: string;
    try {
      rawText = (geminiJson as any).candidates[0].content.parts[0].text as string;
    } catch {
      return { students: [] };
    }

    // Strip markdown fences if present
    const stripped = rawText
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    let students: unknown[];
    try {
      const parsed = JSON.parse(stripped);
      students = Array.isArray(parsed) ? parsed : [];
    } catch {
      students = [];
    }

    return { students };
  });
}
