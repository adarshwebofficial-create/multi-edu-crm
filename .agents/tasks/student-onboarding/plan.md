# Implementation Plan — Student Import Onboarding Flow

## Codebase Findings (read during planning)

**Models (`lib/server/models.ts`)**
- `IUser`: `name`, `email`, `emailNormalized`, `passwordHash`, `phone`, `status`, `avatarInitials`, `photoUrl`, `tokenVersion`
- `IStudent`: `instituteId`, `userId` (optional ObjectId), `firstName`, `lastName`, `phone`, `email`, `admissionNumber`, `status`, `portalAccess`, `createdBy`, `updatedBy`
- `IMembership`: `userId`, `instituteId`, `role`, `status`
- No `googleId` field on User — Google users get `passwordHash = "google_oauth_no_password"` as sentinel

**Current import route (`app/api/import/students/route.ts`)**
- Requires `firstName` + `phone`; rejects rows missing either
- Does NOT create User or Membership records — students are imported as raw Student documents with no portal link
- Already imports `email` field into Student but never creates a User for it

**Google OAuth flow (`lib/server/auth-service.ts` → `loginWithGoogleStudent`)**
- Looks up User by `emailNormalized` → finds active student Membership → creates session
- If no student Membership exists: issues `pending_student_google` cookie, redirects to `/register/student/complete` (manual form)
- Imported students (no User record) cannot log in via Google at all

**WhatsApp (`lib/server/whatsapp-alerts.ts`)**
- `triggerInstituteWhatsAppAlert({ instituteId, ruleKey, phone, message })` — fire-and-forget, never throws
- Rule keys: `"absentAlert" | "resultAlert" | "feeReceiptAlert" | "feeOverdueAlert" | "leadWelcomeAlert"` — no `importAlert` rule exists yet; will add `"importWelcomeAlert"` to the alerts schema

**Password utilities (`lib/server/password.ts`)**
- `generateRandomPassword()` — crypto-secure, 8-char with upper/lower/digit/special
- `hashPassword(plain)` — bcrypt

**Super admin student count (`app/api/super-admin/stats/route.ts`)**
- Uses `StudentModel.countDocuments({ status: "active" })` — this counts all institutes, so the count IS correct globally
- Super admin Users page (`app/api/super-admin/users/route.ts`) queries `UserModel` with optional role/institute filter via Membership — imported students (no User) are invisible here because they have no User record
- Root cause: no User + no Membership = invisible to super-admin User Management

**Portal auth (`lib/server/portal-service.ts`)**
- `getOwnStudent` finds student by `userId` first, falls back to `email` match — this works once User is linked

**Import page (`app/(dashboard)/import/page.tsx`)**
- CSV Step 3 validates: `firstName` required, `phone` required — email is optional
- AI Photo tab: flags rows with missing/invalid phone as warnings; email is not checked at all
- Both tabs send to the same `POST /api/import/students`

**Types (`app/(dashboard)/import/types.ts`)**
- `ImportStudentRow` has `email?: string` — optional field, present in schema

---

## Implementation Plan

- [ ] 1. **Add `importWelcomeAlert` rule to WhatsApp alerts schema and default config**

  The existing WhatsApp alert system has 5 rule keys; `triggerInstituteWhatsAppAlert` only fires when the rule is `enabled`. Add a 6th key `"importWelcomeAlert"` so the import route can call it without abusing an unrelated rule.

  Files:
  - `lib/server/whatsapp-alerts.ts` — add `"importWelcomeAlert"` to `WhatsAppAlertRuleKey` union, `DEFAULT_WHATSAPP_ALERTS`, and `normalizeWhatsAppAlerts`
  - `lib/server/models.ts` — add `importWelcomeAlert` sub-document inside `InstituteSchema.whatsappAlerts` with defaults `{ enabled: true, delayMinutes: 0, delayDays: 0 }`

  Verify: `npm run build` — no TypeScript errors (exhaustive switch patterns will catch missing enum members).

---

- [ ] 2. **PART 2 — Auto User + Membership creation in the import API route**

  When a row has `email` or `phone`, auto-provision a User account and link it to the Student. Order:
  1. Normalize email to lowercase.
  2. `UserModel.findOne({ emailNormalized })` — if found, use existing user (avoid duplicate).
  3. If not found: `UserModel.create({ name, email, emailNormalized, passwordHash: await hashPassword(generateRandomPassword()), phone, status: 'active', avatarInitials })`. Use `status: 'active'` so the student can log in immediately after Google connects.
  4. Check `MembershipModel.findOne({ userId, instituteId })` — only create if absent to handle the already-exists case.
  5. `MembershipModel.create({ userId, instituteId, role: 'student', status: 'active' })`.
  6. `StudentModel.findByIdAndUpdate(student._id, { $set: { userId: user._id, portalAccess: true } })`.
  7. Wrap steps 3–6 in try/catch per-row — a failed User creation should not block the Student import; push an error entry and continue.

  Files:
  - `app/api/import/students/route.ts` — add imports for `UserModel`, `MembershipModel`, `hashPassword`, `generateRandomPassword`; add the provisioning block after `StudentModel.create` succeeds

  Verify: `npm run build` — TypeScript compiles cleanly.

---

- [ ] 3. **PART 1 — Validate email OR phone in import API and CSV wizard**

  **API layer:** In `app/api/import/students/route.ts`, change the current check `if (!firstName || !phone)` to also allow rows without phone as long as email is provided. Add a new reject condition: if neither `email` nor `phone` is present, push `{ row: i+1, message: 'Row X: either email or phone number is required' }` and skip.

  Also update the duplicate-phone check to only run when `phone` is non-empty (avoid false 404 on phone-less rows).

  **CSV wizard (Step 3):** In `app/(dashboard)/import/page.tsx`, in the `updateCell` re-validation and `proceedToValidate` builder, replace the `if (!row.phone?.trim()) errors.push("Phone is required")` check with:
  ```
  if (!row.phone?.trim() && !row.email?.trim())
    errors.push("Email ya phone number zaroori hai");
  ```
  Rows that fail only this check highlight in red. The Import button's disabled condition is already `validCount === 0`; no additional block is needed because invalid rows are excluded from `validRows`.

  **AI Photo tab (review modal):** In the `AiPhotoImportTab` review phase, add email to the missing-data condition. The current `phoneStatus` helper returns `"missing"` when phone is blank — extend it: if phone is missing but email is present, treat the row as a warning (yellow), not an error. Only rows with neither email nor phone get the red `border-red-400` border. Add a warning count badge in the modal footer: `{noEmailOrPhone} rows missing both email & phone`.

  Files:
  - `app/api/import/students/route.ts`
  - `app/(dashboard)/import/page.tsx`

  Verify: `npm run build` — no TypeScript errors.

---

- [ ] 4. **PART 3 — Google OAuth connect for imported students**

  Imported students now have a User record with `status: 'active'` and an active Membership. When they sign in via Google, `loginWithGoogleStudent` in `lib/server/auth-service.ts` already handles the happy path: finds the user by `emailNormalized`, finds the active student Membership, and creates a session. No code change is needed for the basic login.

  What needs adding is a **welcome screen** for first-time login (when the User was created by import, not by the student themselves). Detection: `user.lastLoginAt` is `null` (never logged in before) AND the user was created by the system (not by the student — we can store a marker). The simplest approach: set `avatarInitials` to a detectable sentinel is fragile; instead, add an optional `importedByInstitute: boolean` flag to the User document as a lightweight marker field (Mongoose schema uses `strict: false` so this doesn't require a schema change — but add it explicitly for clarity).

  **Decision:** Rather than add a schema field, use the existing `lastLoginAt === null` check at the portal dashboard level. On first portal load after import, the portal page shows a welcome banner if `me.student.importedAccount === true` (a flag we set on the Student record during import).

  Steps:
  1. In `app/api/import/students/route.ts` (as part of step 2 above), when creating the Student, also set a field `importedAccount: true` on the Student document. The Student schema has `strict: false`, so this persists without a schema change.
  2. In `lib/server/portal-service.ts` → `getPortalMe`, include `importedAccount` in the returned student object.
  3. In `app/api/portal/me/route.ts`, verify `importedAccount` is included in the response (check the existing handler and add it if the portal-service or route strips it).
  4. In `app/(portal)/portal/page.tsx`, if `me.student.importedAccount === true` and `me.student.firstLogin !== false` (or simply check on mount), render a dismissible welcome banner:
     ```
     "Welcome to [Institute Name]! Your account has been set up by your institute.
      Login kar liya — ab aap apna portal dekh sakte hain."
     ```
     After the user dismisses the banner, call `PATCH /api/portal/me` or update a local cookie so it doesn't reappear. Simplest approach: store dismissal in `localStorage` keyed by `student._id`.
  5. In `lib/server/auth-service.ts` → `loginWithGoogleStudent`, after creating the session for an active student, check if `user.lastLoginAt === null` — if so, set `user.lastLoginAt = new Date()` and save. This resets the "first login" condition after the first successful Google sign-in.

  Files:
  - `app/api/import/students/route.ts` (set `importedAccount: true` on Student — done in step 2 block)
  - `lib/server/portal-service.ts` (expose `importedAccount` in returned object)
  - `app/api/portal/me/route.ts` (verify field passes through)
  - `app/(portal)/portal/page.tsx` (welcome banner with localStorage dismissal)
  - `lib/server/auth-service.ts` (set `lastLoginAt` on first Google login)

  Verify: `npm run build` — no TypeScript errors.

---

- [ ] 5. **PART 4 — Welcome WhatsApp notification on import**

  After the User + Membership creation block in the import route (step 2), and only when `phone` is non-empty, fire a WhatsApp alert:

  ```typescript
  if (phone) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "";
    const emailLine = student.email ? ` — Registered email: ${student.email}` : "";
    triggerInstituteWhatsAppAlert({
      instituteId: resolveInstituteId(ctx).toString(),
      ruleKey: "importWelcomeAlert",
      phone,
      message: `Namaste ${firstName}! Aapko ${ctx.institute.name} ke portal mein add kar diya gaya hai. Login karne ke liye Google account use karein: ${appUrl}/login${emailLine}`,
    }).catch(() => {/* fire-and-forget */});
  }
  ```

  `triggerInstituteWhatsAppAlert` already never throws (see source), but the `.catch(() => {})` makes the fire-and-forget intent explicit and prevents any unhandled promise rejection in edge cases.

  Files:
  - `app/api/import/students/route.ts` — add import of `triggerInstituteWhatsAppAlert` from `@/lib/server/whatsapp-alerts`; add the alert call after the student + user provisioning block

  Verify: `npm run build` — no TypeScript errors.

---

- [ ] 6. **PART 5 — Super admin visibility fix for imported students**

  **Root cause confirmed:** Imported students before this fix have no `User` record, so they don't appear in Super Admin → User Management (which queries `UserModel`). After step 2, all newly imported students will have User records and will appear there.

  For students imported before this fix (legacy, no User), the super-admin User Management page does not show them — this is acceptable because the "Users" view is for accounts, not for all students. The super-admin overview dashboard (`/api/super-admin/stats`) uses `StudentModel.countDocuments({ status: 'active' })` which counts ALL students regardless of User link — so the student count on the stats page is already correct.

  However, the super-admin institutes detail page (`app/api/super-admin/institutes/[id]/route.ts` or similar) may query students. Check and confirm it uses `StudentModel` directly.

  Specific fix needed: In `app/api/super-admin/users/route.ts`, the existing query already works for users-with-memberships. Add a note in the response or a separate endpoint is not needed.

  What IS needed: When searching for students by `role: "student"` in the super-admin Users page filter, the query runs:
  ```
  MembershipModel.find({ role: "student" }) → userId → UserModel.find({ _id: { $in: userIds } })
  ```
  This only returns students with User records. After step 2, this correctly returns imported students. No structural query change needed.

  The stats route's `totalStudents` = `StudentModel.countDocuments({ status: 'active' })` is correct and global. The description "Platform Users" count (`totalUsers = UserModel.countDocuments()`) will increase as import creates User records — this is correct behavior.

  Files:
  - No query changes needed. The fix is structural: steps 1–2 ensure User records exist for imported students going forward.
  - Optionally, add a super-admin endpoint `GET /api/super-admin/students` that queries `StudentModel` directly (bypassing the User join) to show ALL students including legacy ones without accounts. This is an enhancement beyond the original bug fix — include it only if the super-admin page explicitly has a "Students" listing that is broken. The current super-admin page has no dedicated Students tab; it shows aggregate counts only.

  Verify: `npm run build` — no TypeScript errors; `npm run dev` → navigate to `/super-admin/users?role=student` and confirm imported student users appear.

---

## Dependency Order

Steps must be executed in this exact order:
1. Step 1 (WhatsApp rule) — required by step 5's `triggerInstituteWhatsAppAlert` call
2. Step 2 (auto User provisioning) — foundation for all other parts
3. Step 3 (validation) — independent but reads step 2's context (email-or-phone rule)
4. Step 4 (portal welcome) — depends on step 2 setting `importedAccount: true`
5. Step 5 (WhatsApp notification) — depends on step 1 (rule key) and step 2 (fires after User creation)
6. Step 6 (super admin) — structural verification, depends on steps 1–2

## Build & Lint Commands

```bash
# TypeScript check + build
npm run build

# Development server (do NOT restart if already running on :3000)
npm run dev

# Lint
npm run lint
```

No test runner is configured (no vitest, jest, or test scripts in package.json). Verification is via `npm run build` (TypeScript type-check passes) plus manual smoke-test in the running dev server.
