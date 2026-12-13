import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";

// Narrow interface for the Gemini generateContent response shape we consume
interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  promptFeedback?: {
    blockReason?: string;
  };
}

const ALLOWED_ROLES = ["institute_owner", "admin"];

const EXTRACT_PROMPT = `You are an expert OCR and data extraction system for Indian coaching institutes.

Analyze this image of a handwritten student register. The format may vary — columns could be in any order, some columns may be missing, there may be parent/guardian names, batch names, roll numbers, etc.

Extract every student row and return a JSON array. Each element must be a flat object with ONLY these exact keys (use null for missing data):
firstName, lastName, phone, guardianName, guardianPhone, email, admissionNumber, batchName, totalFees, paidAmount, dueAmount, address

Rules:
- firstName: first word of student name
- lastName: remaining words of student name (or null)
- phone: exactly 10 digits, no spaces (Indian mobile number)
- paidAmount: fees paid/collected amount as a plain number
- dueAmount: pending/due/remaining amount as a plain number
- totalFees: total fee amount if mentioned
- guardianName: parent/father/guardian name if present
- guardianPhone: parent's phone if different from student phone
- admissionNumber: roll number, admission no, Sr.No if it looks like an ID
- batchName: batch, class, course, subject if mentioned
- address: address if mentioned

CRITICAL: Return ONLY a JSON array starting with [ and ending with ]. No markdown. No explanation. No trailing commas.`;

function parseGeminiJson(rawText: string): unknown[] {
  // Strip markdown fences
  let stripped = rawText.trim();
  stripped = stripped.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "").trim();

  // Step 1: Try direct parse
  try {
    const parsed = JSON.parse(stripped);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // fall through
  }

  // Step 2a: Remove trailing commas before ] or }
  const fixed = stripped.replace(/,(\s*[}\]])/g, "$1");

  // Step 2b: Try parsing the fixed text
  try {
    const parsed = JSON.parse(fixed);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // fall through
  }

  // Step 2c: Extract from first [ to last ]
  const firstBracket = fixed.indexOf("[");
  const lastBracket = fixed.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    const substring = fixed.slice(firstBracket, lastBracket + 1);
    try {
      const parsed = JSON.parse(substring);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      // fall through
    }
  }

  // Step 2d: Line-by-line JSON object collection
  // Tracks brace depth across lines so multi-line objects are assembled
  // correctly before attempting a parse.
  const lines = fixed.split("\n");
  const objects: unknown[] = [];
  let buffer = "";
  let depth = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // If we have no open object yet and this line starts a new one, begin fresh
    if (depth === 0 && trimmed.startsWith("{")) {
      buffer = "";
    }

    // Update depth and accumulate characters
    for (const ch of trimmed) {
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
    }
    buffer += trimmed;

    // A complete top-level object has been accumulated
    if (depth === 0 && buffer.includes("{")) {
      const clean = buffer.replace(/,$/, "");
      try {
        const obj = JSON.parse(clean);
        objects.push(obj);
      } catch {
        // skip unparseable fragment
      }
      buffer = "";
    }

    // Guard against depth going negative (stray '}' lines) — reset state
    if (depth < 0) {
      buffer = "";
      depth = 0;
    }
  }
  if (objects.length > 0) return objects;

  return [];
}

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
      const typed = geminiJson as GeminiResponse;
      const candidates = typed?.candidates;
      if (!candidates || candidates.length === 0) {
        const blockReason = typed?.promptFeedback?.blockReason;
        if (blockReason) {
          throw ApiError.BadRequest(`Image was blocked by Gemini safety filters: ${blockReason}. Try a clearer photo.`);
        }
        throw ApiError.BadRequest("Gemini returned no candidates. Try a clearer photo.");
      }
      rawText = candidates[0]?.content?.parts?.[0]?.text ?? "";
      if (!rawText) {
        throw ApiError.BadRequest("Gemini returned empty text. Try a clearer photo.");
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("Gemini")) throw err;
      throw ApiError.BadRequest("Could not read Gemini response structure.");
    }

    // Bulletproof JSON parsing
    const students: unknown[] = parseGeminiJson(rawText);

    if (students.length === 0) {
      throw ApiError.BadRequest(
        `No student data found in the image. Make sure the photo shows a clear table with student names and phone numbers. Raw response (first 300 chars): ${rawText.slice(0, 300)}`
      );
    }

    // Normalize fields
    const normalized = (students as Record<string, unknown>[]).map((s) => ({
      firstName: (s.firstName as string) || (s.name as string)?.split(" ")[0] || (s.student_name as string)?.split(" ")[0] || "",
      lastName: (s.lastName as string) || (s.name as string)?.split(" ").slice(1).join(" ") || (s.student_name as string)?.split(" ").slice(1).join(" ") || null,
      phone: String(s.phone ?? s.phoneNumber ?? s.mobile ?? s.contact ?? "").replace(/\D/g, "").slice(-10) || null,
      paidAmount: Number(s.paidAmount ?? s.fees_paid ?? s.feesPaid ?? s.paid ?? 0) || null,
      dueAmount: Number(s.dueAmount ?? s.due_amount ?? s.due ?? s.pending ?? 0) || null,
      guardianName: (s.guardianName as string) || null,
      guardianPhone: (s.guardianPhone as string) || null,
      email: (s.email as string) || null,
      admissionNumber: (s.admissionNumber as string) || null,
      batchName: (s.batchName as string) || null,
      totalFees: s.totalFees || null,
      address: (s.address as string) || null,
    })).filter((s) => s.firstName || s.phone);

    return { students: normalized, model: "auto", count: normalized.length };
  });
}
