import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";

const ALLOWED_ROLES = ["institute_owner", "admin"];

const EXTRACT_PROMPT = `You are a data extraction assistant. This image shows a handwritten student register from an Indian coaching institute.

Extract every student row from the register table. Return a JSON array where each object has:
- firstName: string (first part of name)
- lastName: string (last part of name, or null)
- phone: string (10-digit mobile number, digits only, no spaces or dashes)
- paidAmount: number (fees paid amount, or null)
- dueAmount: number (due/pending amount, or null)
- guardianName: null
- guardianPhone: null
- email: null
- admissionNumber: null
- batchName: null
- totalFees: null
- address: null

Important rules:
- Return ONLY a raw JSON array. No markdown, no code fences, no explanation.
- Start your response with [ and end with ]
- Extract ALL rows you can see, even partial ones
- For phone numbers, write only digits (e.g. "9876543210")
- For amounts, write only the number (e.g. 5000)`;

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
      throw ApiError.Internal("Gemini API key is not configured on the server.");
    }

    // Try models in order until one works
    const MODELS = [
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-3.5-flash",
      "gemini-2.5-flash-lite",
    ];

    let geminiRes: Response | null = null;
    let lastError = "";

    for (const model of MODELS) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      try {
        const res = await fetch(geminiUrl, {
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
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 4096,
            },
          }),
        });

        if (res.ok) {
          geminiRes = res;
          break;
        }

        const errBody = await res.text().catch(() => "");
        // If model not found / unavailable, try next
        if (res.status === 404 || res.status === 400) {
          lastError = `${model}: ${res.status} ${errBody.slice(0, 100)}`;
          continue;
        }
        // Other errors (auth, quota) — fail immediately
        throw ApiError.BadRequest(`Gemini API error (${res.status}): ${errBody.slice(0, 300)}`);
      } catch (err) {
        if (err instanceof Error && err.message.includes("Gemini API error")) throw err;
        lastError = `${model}: ${(err as Error).message}`;
        continue;
      }
    }

    if (!geminiRes) {
      throw ApiError.BadRequest(`All Gemini models unavailable. Last error: ${lastError}`);
    }

    let geminiJson: unknown;
    try {
      geminiJson = await geminiRes.json();
    } catch {
      throw ApiError.BadRequest("Gemini returned an invalid response.");
    }

    // Extract text from response
    let rawText: string;
    try {
      const candidates = (geminiJson as any)?.candidates;
      if (!candidates || candidates.length === 0) {
        const blockReason = (geminiJson as any)?.promptFeedback?.blockReason;
        if (blockReason) {
          throw ApiError.BadRequest(`Image was blocked by Gemini safety filters: ${blockReason}. Try a clearer photo.`);
        }
        throw ApiError.BadRequest("Gemini returned no candidates. Try a clearer photo.");
      }
      rawText = candidates[0]?.content?.parts?.[0]?.text as string;
      if (!rawText) {
        throw ApiError.BadRequest("Gemini returned empty text. Try a clearer photo.");
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("Gemini")) throw err;
      throw ApiError.BadRequest("Could not read Gemini response structure.");
    }

    // Strip markdown fences if present
    let stripped = rawText.trim();
    // Remove ```json ... ``` or ``` ... ```
    stripped = stripped.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "").trim();
    // Find first [ and last ] to extract just the array
    const firstBracket = stripped.indexOf("[");
    const lastBracket = stripped.lastIndexOf("]");
    if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
      stripped = stripped.slice(firstBracket, lastBracket + 1);
    }

    let students: unknown[];
    try {
      const parsed = JSON.parse(stripped);
      students = Array.isArray(parsed) ? parsed : [];
    } catch {
      // Last resort: return raw text so user knows what happened
      throw ApiError.BadRequest(
        `Gemini responded but data could not be parsed as JSON. Raw response (first 300 chars): ${rawText.slice(0, 300)}`
      );
    }

    if (students.length === 0) {
      throw ApiError.BadRequest(
        "No student data found in the image. Make sure the photo shows a clear table with student names and phone numbers."
      );
    }

    // Normalize fields
    const normalized = students.map((s: any) => ({
      firstName: s.firstName || s.name?.split(" ")[0] || s.student_name?.split(" ")[0] || "",
      lastName: s.lastName || s.name?.split(" ").slice(1).join(" ") || s.student_name?.split(" ").slice(1).join(" ") || null,
      phone: String(s.phone || s.phoneNumber || s.mobile || s.contact || "").replace(/\D/g, "").slice(-10) || null,
      paidAmount: Number(s.paidAmount || s.fees_paid || s.feesPaid || s.paid || 0) || null,
      dueAmount: Number(s.dueAmount || s.due_amount || s.due || s.pending || 0) || null,
      guardianName: s.guardianName || null,
      guardianPhone: s.guardianPhone || null,
      email: s.email || null,
      admissionNumber: s.admissionNumber || null,
      batchName: s.batchName || null,
      totalFees: s.totalFees || null,
      address: s.address || null,
    })).filter((s) => s.firstName || s.phone);

    return { students: normalized, model: "auto", count: normalized.length };
  });
}
