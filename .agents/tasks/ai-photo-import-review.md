# AI Photo Import — bulletproof JSON parsing and full review UI

One commit on top of `origin/main` rebuilds two parts of the import system: the Gemini OCR backend route gets a richer prompt and a four-stage JSON fallback parser, and the `AiPhotoImportTab` front-end component is rewritten with a drag-drop upload zone, animated loading state, full-screen modal review table, smart column visibility, inline cell editing, row color-coding by phone validity, delete/add row, and an include-incomplete toggle. The other three tabs (`CsvImportTab`, `TemplateDownloadTab`, `WhatsAppImportTab`) are unchanged except for the addition of `PiTrash` to the import list. `dueAmount` is added to `ImportStudentRow` to match what the route now returns.

**Watch for:** The `as any` on the Gemini response traversal (confirmed, two call sites) was flagged in the previous review pass and is still present and unchanged. The header-only modal import button says "Import All (N)" regardless of the include-incomplete toggle, which contradicts the footer button that correctly says "Import M" — a confirmed label mismatch. The build log at the specified path does not exist; build status cannot be verified from the artifact.

**Verdict**: NEEDS_CHANGES

---

## High-level view

The `parseGeminiJson` function implements the four requested fallback strategies in order: direct parse → trailing-comma strip then reparse → first-`[`-to-last-`]` extraction then parse → line-by-line object accumulation. The logic is sound for the first three stages. The line-by-line stage has a depth-tracking gap that can silently drop multi-line objects spanning more than one physical line, though in practice Gemini rarely emits that format.

The rewritten `AiPhotoImportTab` correctly replaces the previous flat-list approach with a phase state machine (`upload → loading → review → done`). All the requested UI features are present: drag-drop, animated cycling loading messages, full-screen overlay modal, smart column filtering, inline editing, row color-coding, delete, add row, include-incomplete checkbox, and success state. The image object URL is revoked on file replacement and on `resetAll`, which prevents the most common memory leak in preview flows.

The `as any` casts on the Gemini response traversal were flagged in the previous review and are carried forward unfixed — two in the candidates extraction block and one more in the normalization map.

The modal has two import buttons: the header button hardcodes `rows.length` ("Import All (N)") while the footer button correctly uses `importCount` which respects the include-incomplete toggle. Both call the same `handleImport`, so behavior is correct, but the header label misleads the user when the toggle is off.

---

<details>
<summary>Issues (4)</summary>

1. **Build log missing** — The build log at `.agents/tasks/ai-photo-import-build.log` does not exist. Build status cannot be confirmed from artifacts. Someone should run `npm run build` and verify there are no TypeScript or Next.js build errors before shipping.

2. **`as any` on Gemini response — carried forward unfixed** — `(geminiJson as any)?.candidates` and `(geminiJson as any)?.promptFeedback?.blockReason` on lines 201 and 203 were flagged in the previous review pass and are unchanged. Replace with a narrow inline interface (e.g. `{ candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; promptFeedback?: { blockReason?: string } }`) and optional chaining. The surrounding try/catch means a shape mismatch degrades silently rather than surfacing a useful error.

3. **Modal header "Import All (N)" label ignores the include-incomplete toggle** — The header button in the review modal reads `Import All ({rows.length})` unconditionally. When the toggle is off and 3 of 10 rows have invalid phones, it shows "Import All (10)" but only imports 7. The footer button correctly shows "Import 7 Students". Fix the header label to use `importCount` and the same conditional phrasing as the footer button.

4. **Line-by-line parser drops multi-line JSON objects** — In `parseGeminiJson` Step 2d, the buffer reset happens only when `depth === 0 && trimmed.startsWith("{")`. When `depth > 0` and a new `{` starts on a fresh line (a nested or multi-line object), the existing buffer is not reset and the new content is concatenated to the stale buffer. For well-formed single-line-per-object output from Gemini this is harmless, but it means the fallback is not truly general. If this stage is reached at all, it will likely produce `JSON.parse` failures for any object spanning multiple lines. This is a confirmed logic gap but low practical severity given the prompt instructs Gemini to return flat objects.

</details>

<details>
<summary>Details</summary>

## Four-stage JSON parser

The `parseGeminiJson` function covers the four strategies:

1. **Direct parse** — works if Gemini behaves.
2. **Trailing-comma fix + reparse** — `/,(\s*[}\]])/g → $1` correctly handles the most common malformed-JSON pattern from LLMs.
3. **Array extraction** — slices from first `[` to last `]` and reparses. This catches responses with preamble or postamble text that survived markdown-fence stripping.
4. **Line-by-line accumulation** — walks lines, tracks `{`/`}` depth, assembles buffers.

The line-by-line stage has a structural gap. When `depth === 0` and the current line starts with `{`, it resets `buffer = ""` and `depth = 0` before processing — but the depth-tracking `for (const ch of trimmed)` runs on the same line immediately after the reset. This means the first line of a new object is processed correctly. The problem is what happens when a prior object's buffer is non-empty and `depth` has drifted negative (can happen if Gemini emits `}` lines without a matching `{` in context). In that case the guard `depth === 0 && trimmed.startsWith("{")` fires and silently discards the incomplete prior buffer without pushing it. For the expected Gemini output — flat single-line objects separated by commas — Stages 1–3 will almost always succeed, so Stage 4 is a last-resort safety net more than a production path. **Confidence: confirmed.**

## `as any` on Gemini response traversal — not fixed

The previous review flagged this at lines 84 of the prior version. After the rewrite, the candidates traversal appears at lines 201 and 203:

```ts
const candidates = (geminiJson as any)?.candidates;
const blockReason = (geminiJson as any)?.promptFeedback?.blockReason;
```

Both are still `as any` casts. The normalization step at line 228 also uses `(students as any[]).map((s: any) => ...)`. The try/catch around the traversal means a structurally unexpected response returns an empty-array result with a user-facing error message rather than a 500, so there is no crash risk. The type gap means TypeScript cannot catch a property rename or structural drift in the Gemini API response. **Confidence: confirmed.**

## Modal header import button label mismatch

The header area of the full-screen review modal:

```tsx
<Button ...onClick={handleImport}>
  Import All ({rows.length})
</Button>
```

The footer:

```tsx
<Button ...onClick={handleImport}>
  Import {importCount} Student{importCount !== 1 ? "s" : ""}
</Button>
```

`importCount` is `includeIncomplete ? rows.length : validCount`. When `includeIncomplete` is false and `warningCount > 0`, the header button claims to import all rows but `handleImport` will silently skip phone-invalid rows. The user sees "Import All (10)" and gets "7 students imported". **Confidence: confirmed.**


</details>

---

<details>
<summary>File map</summary>

| File | Change |
|---|---|
| `app/api/import/ai-photo/route.ts` | Richer EXTRACT_PROMPT; new `parseGeminiJson` function with four fallback stages; inline Markdown-fence stripping moved into the function |
| `app/(dashboard)/import/page.tsx` | `AiPhotoImportTab` fully rewritten with phase state machine, drag-drop, loading animation, full-screen modal, smart columns, inline edit, delete/add row, include-incomplete toggle; other three tabs unchanged except `PiTrash` import |
| `app/(dashboard)/import/types.ts` | `dueAmount?: string` added to `ImportStudentRow` |

Full diff: `git diff 175c9e9 HEAD`

</details>
