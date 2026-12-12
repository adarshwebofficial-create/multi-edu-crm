# Result publish gating for student portal

This change adds a two-step publish flow for exam results. Previously, `getPortalResults()` returned full score data to students for every exam regardless of `showResultsImmediately`. Now, when an owner creates an exam with `showResultsImmediately=false`, students see a placeholder row ("Pending") until the owner explicitly publishes results via a new dashboard button, which also fires WhatsApp notifications to the student and guardian.

**Watch for:** `notifiedCount` in the API response always returns 0 (confirmed) — not a functional defect since the UI doesn't show this count, but it could mislead anyone calling the API programmatically.

**Verdict**: APPROVED

---

## High-level view

The model gains `resultsPublished` (Boolean, default false) and `resultsPublishedAt` (Date) on `ExamSchema`, propagated through `IExam` and `PublicExam`. The gating logic in `getPortalResults()` is a single boolean: `showResultsImmediately !== false || Boolean(resultsPublished)` — if false, the student gets a shape-only object with `published: false` and no score fields. The portal UI branches on `r.published === false` to render `—` / `—` / `Pending` without touching the existing score-display paths.

The publish endpoint follows the codebase conventions: `withApiHandler`, `requireAuthWithOnboarding`, `withInstituteScope`, idempotent early-return when already published. WhatsApp notifications are fire-and-forget inside a `void` IIFE, which is correct for the pattern used elsewhere — a notification failure never aborts the publish. The `notifiedCount` variable is declared in the synchronous scope but mutated inside the IIFE, so the response always returns 0 regardless of how many messages were sent; this is harmless since the dashboard only shows a toast and doesn't display the count.

The dashboard button appears only when `isPublished && showResultsImmediately === false && !resultsPublished`, converting to a disabled `Results Published ✓` badge after the action completes. The condition is correct and the state transition is one-way (no un-publish path, by design).

---

<details>
<summary>Issues (1)</summary>

1. **notifiedCount always 0 in API response** — `notifiedCount` is incremented inside a fire-and-forget `void` IIFE but the `return { resultsPublished: true, notifiedCount }` statement executes before the IIFE resolves, so the response always reports `0`. Not user-facing (the dashboard ignores this field), but misleading for any future API consumer. Fix: either move the WhatsApp loop before the return (awaiting it), or remove `notifiedCount` from the response shape and document that notifications are async.

</details>

<details>
<summary>Details</summary>

### Result visibility gating in `getPortalResults()`

The gating condition `ex.showResultsImmediately !== false || Boolean(ex.resultsPublished)` correctly handles three states: default exams (`showResultsImmediately` is `true` or unset) always show results; exams explicitly set to `false` are hidden until `resultsPublished` flips to `true`. The `!== false` check rather than `=== true` is intentional — it treats `undefined` (pre-existing exams with no field) as "show immediately", which is the safe migration default.

### `notifiedCount` race with fire-and-forget IIFE

```ts
let notifiedCount = 0;          // synchronous scope
void (async () => {
  // ...
  if (sent) notifiedCount++;    // runs after return
})();
return { resultsPublished: true, notifiedCount };  // always 0
```

The IIFE is detached before `notifiedCount` accumulates any value. The notifications themselves fire correctly — this only affects the returned integer. No user-facing impact since the client only shows a success toast.

### Portal UI `published` field handling

The portal results page branches cleanly on `r.published === false` (strict equality, not falsiness), so rows where `published` is omitted — which can't happen with the current service shape but could in a stale cache — would fall through to normal rendering. Acceptable defensive posture.

### Idempotency of publish endpoint

The early-return on `resultsPublished === true` returns `{ resultsPublished: true, notifiedCount: 0 }` without re-firing notifications. This is correct behavior — re-publishing would spam students.

</details>

---

<details>
<summary>Files changed</summary>

| File | Change |
|---|---|
| `lib/server/models.ts` | Added `resultsPublished` and `resultsPublishedAt` to `IExam` interface and `ExamSchema` |
| `lib/server/portal-service.ts` | Gated score data in `getPortalResults()` on `showResultsImmediately` / `resultsPublished` |
| `lib/server/exam-service.ts` | Added `resultsPublished` to `PublicExam` interface and `toPublicExam()` return |
| `app/api/exams/[id]/publish-results/route.ts` | New POST endpoint: sets `resultsPublished=true`, fires WhatsApp to student + guardian |
| `app/(portal)/portal/results/page.tsx` | Renders `—` / `—` / `Pending` badge for rows with `published === false` |
| `app/(dashboard)/exams/page.tsx` | Added `Publish Results` button and `Results Published ✓` badge to exam summary card |

</details>
