# Implementation Plan — Data Import System

> Workspace: `c:\Users\Adarsh\Desktop\agency\multi-edu-crm\expecto-edu-crm`
> Build verification: `npm run build` (must pass TypeScript compilation)
> No new npm packages. All existing packages used: `@radix-ui/react-tabs`, `@radix-ui/react-progress`, `framer-motion`, `lucide-react` (or `react-icons/pi` — prefer pi since it is already used everywhere), `tailwind`, `zod`.

---

## Architecture decisions

**Decision: One page, four tabs** — `app/(dashboard)/import/page.tsx` hosts all four import methods (CSV wizard, template download, WhatsApp parse, AI photo) as `@radix-ui/react-tabs` tabs. This avoids creating multiple sub-routes, keeps navigation simple, and matches the existing pages like `fees/page.tsx` which use tab state internally. Tradeoff: the file will be large (~700–900 lines), but that is acceptable because all four methods share the same import POST API call and result display.

**Decision: Manual CSV parser, no papaparse** — `parseCSV()` is a ~40-line pure function implementing RFC 4180 quoted-field parsing. This covers 99% of real-world CSV exports (Excel CSV, Google Sheets). `.xlsx` files show a user-facing message to save as CSV first. This avoids a new dependency.

**Decision: Enhance existing route, do not replace** — `app/api/import/students/route.ts` is extended in-place. The extra fields (guardianName, guardianPhone, admissionNumber, totalFees, paidAmount, batchName) are read from each row; a StudentFee document is created when totalFees > 0. The existing validation (phone required, duplicate phone check) is preserved.

**Decision: Gemini via direct fetch, not SDK** — `app/api/import/ai-photo/route.ts` uses `fetch()` to `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=KEY`. The image is passed as a base64 inline_data part. This avoids `@google/generative-ai` package (not installed). The route runs server-side so the CSP `connect-src 'self'` restriction does not apply.

**Decision: Sidebar entry added to ALL_NAV_ITEMS + ROLE_NAV** — both must be updated together. `components/shared/Sidebar.tsx` exports `ALL_NAV_ITEMS`; `lib/auth.tsx` has `ROLE_NAV`. Adding `/import` to `institute_owner`, `admin`, `super_admin` only. No plan feature gate — import is a utility feature available on all plans.

---

## TypeScript type plan

```typescript
// app/(dashboard)/import/types.ts
export interface ImportStudentRow {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  guardianName?: string;
  guardianPhone?: string;
  admissionNumber?: string;
  batchName?: string;
  courseName?: string;
  totalFees?: string;   // kept as string until POST; API parses float
  paidAmount?: string;
  address?: string;
}

export type ColumnMapping = Record<string, string>; // csvHeader -> fieldName

export interface ValidationError {
  rowIndex: number;
  field: string;
  message: string;
}

export interface ImportResult {
  imported: number;
  skipped: number;
  errors: Array<{ row: number; message: string }>;
}
```

The API route receives `students: Array<Record<string, string>>` (unchanged signature). The UI converts `ImportStudentRow` to that shape before POSTing.

---

## WhatsApp parsing regex strategy

WhatsApp exports two date formats depending on region:
- `DD/MM/YYYY, HH:MM - Name: message` (India default)
- `M/D/YY, H:MM AM/PM - Name: message`

Use this pattern to extract lines with participants:
```
/^\d{1,2}\/\d{1,2}\/\d{2,4},\s*\d{1,2}:\d{2}(?:\s*[AaPp][Mm])?\s*-\s*([^:]+):/
```
Capture group 1 is the display name. Phone extraction from the full text (not per line):
```
/(?:\+91|91|0)?([6-9]\d{9})/g
```
Build a `Map<cleanedPhone, displayName>`. Dedup by phone. This correctly handles 10-digit Indian numbers with optional `+91`, `91`, or leading `0` prefix, as well as numbers with spaces/dashes by stripping them first with `.replace(/[\s\-]/g, '')`.

---

## Gemini REST API call shape

```typescript
// POST https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=KEY
{
  "contents": [{
    "parts": [
      {
        "inline_data": {
          "mime_type": "image/jpeg",   // from file.type or defaulted
          "data": "<base64-encoded-image-bytes>"
        }
      },
      {
        "text": "This is a photo of a student register/notebook from an Indian coaching institute. Extract all student data you can find as a JSON array. Each student object should have these fields (use null if not found): firstName, lastName, phone, guardianName, guardianPhone, email, admissionNumber, batchName, totalFees, paidAmount, address. Return ONLY valid JSON array, no explanation."
      }
    ]
  }]
}
```

**Response parsing:**
```typescript
const geminiJson = await geminiRes.json();
const rawText: string = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
// Strip markdown code fences if Gemini wraps in ```json ... ```
const cleaned = rawText.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "").trim();
const students = JSON.parse(cleaned);
```

**Image bytes → base64:**
```typescript
const arrayBuffer = await file.arrayBuffer();
const base64Data = Buffer.from(arrayBuffer).toString("base64");
const mimeType = file.type || "image/jpeg";
```

---

## Build/compile risk notes

1. **`@radix-ui/react-tabs` import path** — The package is in `package.json`. Import as `import * as Tabs from "@radix-ui/react-tabs"`. Use `Tabs.Root`, `Tabs.List`, `Tabs.Trigger`, `Tabs.Content`. Do not assume shadcn wrapper exists; use the primitive directly.

2. **`@radix-ui/react-progress` import** — Similarly primitive: `import * as Progress from "@radix-ui/react-progress"`. Use `Progress.Root` + `Progress.Indicator` with inline `style={{ transform: 'translateX(...)' }}`.

3. **`Buffer` availability** — `Buffer` is a Node.js global. It is available in Next.js API routes (server-side). Do NOT use `Buffer` in `'use client'` components. The base64 conversion stays in `app/api/import/ai-photo/route.ts`.

4. **`FileReader` in client components** — `FileReader` is a browser API, fine in `'use client'` pages. Use `reader.readAsText(file)` for CSV/TXT, `URL.createObjectURL(file)` for image preview.

5. **Duplicate `admissionNumber` MongoDB unique index** — `StudentSchema` has `{ instituteId: 1, admissionNumber: 1 }` unique index. The import route's admission number collision on the same loop iteration (race) is already handled by the `catch` block in the existing route that catches `code: 11000`. When a user-provided admissionNumber is given, pre-check with `findOne` before attempting `create`.

6. **`StudentFeeModel` import in the import route** — Add `import { StudentModel, StudentFeeModel } from "@/lib/server/models"` to the existing route file. `StudentFeeModel` is already exported from `lib/server/models.ts`.

7. **`resolveInstituteId` for StudentFee** — Use `resolveInstituteId(ctx)` for `instituteId`, `resolveUserId(ctx)` for `createdBy`/`updatedBy`, same as the existing student creation code.

8. **Page size** — `app/(dashboard)/import/page.tsx` will be large. Keep each tab as a named sub-component (function) inside the same file; do not split into separate files to avoid import chain issues. TypeScript will compile the whole file.

9. **`next.config.ts` serverActions bodySizeLimit: '2mb'** — This applies to Server Actions, not API routes. The `app/api/import/ai-photo/route.ts` is a Route Handler, not a Server Action, so the 2 MB limit does not apply by default. However, Next.js Route Handlers inherit the Node.js request limit. Photos of handwritten registers are typically <5 MB; this should be fine without additional configuration.

10. **CSP `connect-src 'self'`** — The Gemini fetch is in a server-side API route, not from the browser, so this header does not restrict it. The browser only POSTs to `/api/import/ai-photo` (same origin), which is allowed.

---

## Files to create / modify

| Action | Path |
|--------|------|
| Modify | `app/api/import/students/route.ts` |
| Create | `app/api/import/ai-photo/route.ts` |
| Modify | `components/shared/Sidebar.tsx` |
| Modify | `lib/auth.tsx` (ROLE_NAV) |
| Create | `app/(dashboard)/import/types.ts` |
| Create | `app/(dashboard)/import/csv-parser.ts` |
| Create | `app/(dashboard)/import/page.tsx` |

---

## Implementation plan items

- [ ] 1. **Enhance POST /api/import/students** — extend per-row field extraction and optionally create a StudentFee.
      - Add `StudentFeeModel` to the import in `app/api/import/students/route.ts`.
      - Extract additional fields per row: `guardianName`, `guardianPhone`, `admissionNumber`, `batchName`, `courseName`, `totalFees` (parseFloat), `paidAmount` (parseFloat).
      - When `admissionNumber` is non-empty: check `StudentModel.findOne(withInstituteScope(ctx, { admissionNumber }))` and skip with error if duplicate; otherwise use it as-is instead of auto-generating.
      - After successful `StudentModel.create(...)`, if `totalFees > 0`: call `StudentFeeModel.create({ instituteId: resolveInstituteId(ctx), studentId: createdStudent._id, academicYear: ..., totalAmount: totalFees, discountAmount: 0, netPayable: totalFees, paidAmount: paidAmount||0, dueAmount: totalFees-(paidAmount||0), status: ..., createdBy: resolveUserId(ctx), updatedBy: resolveUserId(ctx) })`.
      - Files: `app/api/import/students/route.ts`
      - Verify: `npm run build` — no TS errors, route still appears in build output.

- [ ] 2. **Create POST /api/import/ai-photo** — multipart route that calls Gemini.
      - Create `app/api/import/ai-photo/route.ts` using `withApiHandler` + `requireAuthWithOnboarding`.
      - Accept `image` field from `req.formData()`. Guard: if no file or not an image type, throw `ApiError.BadRequest`.
      - Convert to base64: `Buffer.from(await file.arrayBuffer()).toString("base64")`.
      - Build Gemini request body with `inline_data` and the extraction prompt.
      - `fetch(url + process.env.GEMINI_API_KEY)`, check response status, parse JSON.
      - Extract `candidates[0].content.parts[0].text`, strip markdown fences, `JSON.parse`.
      - Return `{ students: parsedArray }` (or `{ students: [] }` on parse failure).
      - Files: `app/api/import/ai-photo/route.ts`
      - Verify: `npm run build` — route appears as `/api/import/ai-photo`.

- [ ] 3. **Add sidebar nav entry + ROLE_NAV update** — two files, one change pattern.
      - In `components/shared/Sidebar.tsx`, add to `ALL_NAV_ITEMS` after the Students entry: `{ label: 'Import Students', href: '/import', icon: <PiUploadSimple size={18} /> }`. Add `PiUploadSimple` to the existing `react-icons/pi` import line.
      - In `lib/auth.tsx`, add `"/import"` to the `ROLE_NAV` arrays for `super_admin`, `institute_owner`, and `admin`. Do not add to other roles.
      - Files: `components/shared/Sidebar.tsx`, `lib/auth.tsx`
      - Verify: `npm run build` — no TS errors.

- [ ] 4. **Create shared types and CSV parser utility** — pure TypeScript, no side effects.
      - Create `app/(dashboard)/import/types.ts` with `ImportStudentRow`, `ColumnMapping`, `ValidationError`, `ImportResult` as defined in the type plan above.
      - Create `app/(dashboard)/import/csv-parser.ts` exporting `parseCSV(text: string): string[][]` (RFC 4180 quoted-field parser) and `detectColumnMapping(headers: string[]): ColumnMapping` (case-insensitive header matching to canonical field names).
      - Files: `app/(dashboard)/import/types.ts`, `app/(dashboard)/import/csv-parser.ts`
      - Verify: `npm run build` — files compile without errors.

- [ ] 5. **Create the import page with four tabs** — the main UI deliverable.
      - Create `app/(dashboard)/import/page.tsx` as `'use client'`.
      - Tab structure: `@radix-ui/react-tabs` with four tabs: CSV Import | Download Template | WhatsApp Import | AI Photo Import.
      - **CsvImportTab** (Step 1→4 wizard): drag-drop upload → column mapping dropdowns with preview table → validation table with inline edit → POST + progress bar + result.
      - **TemplateDownloadTab**: static instructions card + "Download Sample Template" button (Blob download, no fetch).
      - **WhatsAppImportTab**: .txt upload → regex parse → deduplicated preview table with checkboxes → POST selected → result.
      - **AiPhotoImportTab**: image upload + preview → POST `/api/import/ai-photo` → editable result table → POST `/api/import/students` → result.
      - Use `Card`, `Button`, `Input` from existing UI components. Use `PiXxx` icons from `react-icons/pi`. Use `framer-motion` `AnimatePresence` for step transitions in the CSV wizard.
      - Files: `app/(dashboard)/import/page.tsx`
      - Verify: `npm run build` — route `/(dashboard)/import` appears in build output with no TS errors.
