# Implementation Plan — Google Sign-In with Auto-Fill for Student Registration

Project: Next.js (App Router) + MongoDB/Mongoose CRM. Build: `npm run build`. Dev: `npm run dev`. No test framework configured — verification is `npm run build` (type check + compile) plus manual flow checks with `npm run dev`.

Design decisions already made by the user (do not revisit):
- Guardian info REQUIRED on the Google completion form; existing email-path form/API optionality unchanged.
- Google name EDITABLE on completion form; email locked.
- Google profile photo shown as preview.
- Password path: fix UI validation to match API rules (min 8, upper, lower, digit, special).

Architecture chosen (one decision worth recording): the pending Google profile is carried between callback and completion form via a short-lived signed JWT in an HttpOnly cookie (`pending_student_google`, 15 min), signed with the same `AUTH_SECRET` used by `lib/server/session.ts`. This avoids creating a session/membership before institute selection and avoids passing PII in the URL. The registration API verifies this cookie against the submitted email, so the `googleLinked` flag cannot be spoofed.

Constraint reminders for the implementer: do NOT modify the `User`/`Membership`/`Student` mongoose models; do NOT change the owner Google flow's behavior; do not break `/login`, `/signup`, `/portal`; email/password registration stays intact. No worktree — work directly in the repo.

---

## Ordered steps

- [x] 1. Add mode param to the Google OAuth initiation route.
      In `app/api/auth/google/route.ts`: read `mode` from the request query (`searchParams.get("mode")`); default `"owner"`. Add a `state` param to the Google OAuth URL: `state: mode === "student" ? "student" : "owner"`. Google returns `state` verbatim on the callback, so no server-side storage is needed. Keep everything else byte-for-byte identical.
      Files: `app/api/auth/google/route.ts`
      Verify: `npm run build` passes. Manual: `GET /api/auth/google` (no param) still redirects to Google consent; `GET /api/auth/google?mode=student` also redirects (URL contains `state=student`).

- [x] 2. Extract the OAuth token-exchange/profile-fetch into a reusable helper.
      In `lib/server/auth-service.ts`: refactor the code inside `loginWithGoogle` that (a) POSTs to `https://oauth2.googleapis.com/token` and (b) GETs `https://www.googleapis.com/oauth2/v3/userinfo` into a new exported helper, e.g. `exchangeGoogleCode(code: string, redirectUri: string): Promise<GoogleUserInfo>` (keep the existing error logging and `email_verified` check there or in the callers). `loginWithGoogle` calls it; its behavior must be unchanged. This is a prerequisite for step 3 so the student function doesn't duplicate ~50 lines.
      Files: `lib/server/auth-service.ts`
      Verify: `npm run build` passes; owner Google login still works (manual dev check).

- [x] 3. Implement `loginWithGoogleStudent()` in the auth service.
      New exported async function `loginWithGoogleStudent(code: string, redirectUri: string): Promise<{ action: "session_portal" } | { action: "redirect", to: string }>` — the callback route needs to distinguish "session created, go to landing route" from "redirect to a specific URL", so return a discriminated result instead of throwing for the normal student cases (throw only for suspended/banned/not-configured, reusing the existing `ApiError` codes so the callback's existing error mapping applies).
      Logic:
      1. `exchangeGoogleCode(...)` (step 2) → profile.
      2. Look up `UserModel.findOne({ emailNormalized: normalizedEmail })`.
      3. If user exists: check `MembershipModel` for that user — if an **active** membership with `role: "student"` exists, create a full session exactly like `loginWithGoogle` does (createSession + setSessionCookie with that membership/institute, role "student") and return `{ action: "session_portal" }` (the callback then uses `landingRouteForSession` → `/portal`).
      4. If user exists with only a **pending** student membership: return `{ action: "redirect", to: "/login?info=application_pending" }` (message like "Your admission application is pending approval." — the login page already renders `?error=` banners; use a neutral `info` param and show a non-error notice, or reuse an existing param style found on the login page).
      5. If user exists and has an **active institute_owner** membership and no student membership: return `{ action: "redirect", to: "/login?error=owner_account" }` (add a small friendly message on the login page for this error code — step 8).
      6. If user is new OR exists with no student membership and not an owner: for a new user create the `User` record only (name, email, emailNormalized, `passwordHash: "google_oauth_no_password"`, status `"pending"`, `avatarInitials`, `photoUrl: profile.picture`) — NO Institute, NO Membership, NO Student. For an existing non-owner user, just update `photoUrl` if missing. Then sign a JWT (jose, same `AUTH_SECRET` via a small helper that reads `getServerEnv().AUTH_SECRET`, issuer `"expecto-edu-crm"`, 15-minute exp) with payload `{ firstName, lastName, email, photoUrl, googleSub }` (firstName from `given_name` or first word of `name`; lastName from the remainder of `name`). Set it as HttpOnly cookie `pending_student_google` (secure in prod, sameSite lax, path "/"). Return `{ action: "redirect", to: "/register/student/complete" }`.
      Put the JWT sign/verify helpers in a new small module `lib/server/pending-student.ts` (sign, verify, read cookie, clear cookie) so both the callback, the pending-student GET endpoint, and the register API share one implementation.
      Files: `lib/server/auth-service.ts`, `lib/server/pending-student.ts` (new)
      Verify: `npm run build` passes.

- [x] 4. Route the callback by state.
      In `app/api/auth/google/callback/route.ts`: read `state` from the query (`searchParams.get("state")`, default `"owner"`). If `state === "student"`, call `loginWithGoogleStudent(code, redirectUri)`; on `{ action: "session_portal" }` redirect to `landingRouteForSession(sessionInfo)` (the student function must return the `SessionInfo` in this branch — include it in the variant), on `{ action: "redirect", to }` redirect to `${origin}${to}`. If `state !== "student"`, call `loginWithGoogle(...)` exactly as today — owner path stays byte-for-byte identical in behavior. Map thrown error codes exactly as the current catch block does (plus `owner_account` for the new redirect case, which is returned not thrown, so no new mapping is needed for it).
      Files: `app/api/auth/google/callback/route.ts`
      Verify: `npm run build` passes. Manual: owner Google sign-in from `/login` still lands on `/dashboard`; student-mode callback (new email) lands on `/register/student/complete` with the cookie set (inspect in devtools).

- [x] 5. Add the pending-profile GET endpoint.
      New file `app/api/auth/google/pending-student/route.ts` exporting `GET`: read the `pending_student_google` cookie from the request, verify the JWT; on absent/expired/invalid return 401 `{ success: false }`. On success return `{ success: true, data: { firstName, lastName, email, photoUrl } }`. Also export `DELETE` (or have the register API clear it — clear belongs to register API on success; DELETE is optional for the "Not you?" link — not required).
      Files: `app/api/auth/google/pending-student/route.ts` (new)
      Verify: `npm run build` passes. Manual: `curl -b cookie http://localhost:3000/api/auth/google/pending-student` returns the payload after step 4's redirect; without cookie returns 401.

- [x] 6. Extend the student registration API for the Google path.
      In `app/api/auth/register-student/route.ts`: accept `googleLinked?: boolean` in the body.
      - When `googleLinked === true`: skip ALL password/confirmPassword validation and bcrypt; require `guardianName`, `guardianPhone`, `guardianRelation` (400 if missing); read + verify the `pending_student_google` cookie from the request (via `lib/server/pending-student.ts`) and reject with 403 if absent/expired or if its `email` does not match the submitted (normalized) email; set `passwordHash` to the sentinel `"google_oauth_no_password"` for a newly created user (do NOT bcrypt anything); take `photoUrl` from the cookie payload and write it to both the new `User.photoUrl` and `Student.photoUrl` (also set `User.avatarInitials` from the names, mirroring the owner flow); clear the `pending_student_google` cookie on the success response (`NextResponse.json(...)` then `res.cookies.set("pending_student_google", "", { maxAge: 0, path: "/" })` or the route-handler equivalent).
      - When `googleLinked` is falsy: behavior byte-for-byte identical to today (password rules, guardian optional). Note: since the callback in step 3 case 6 already created the `User` for a new Google student, the existing "user already exists → check membership" branch handles it: for the same institute a pending membership does not exist yet (the callback created none), so it proceeds, reuses the existing user (update `name`/`phone`/`photoUrl` via `$set` when the user pre-exists, instead of `$setOnInsert` only), and creates the pending `Membership` + `Student`. Make sure that branch updates the pre-existing user's `phone` and `photoUrl` rather than skipping silently.
      Files: `app/api/auth/register-student/route.ts`
      Verify: `npm run build` passes. Manual: POST without the cookie and `googleLinked:true` → 403; with cookie (step 4) and full body → 201, `User` (pending, sentinel hash, photoUrl), `Membership` (pending, student), `Student` (pending_approval, photoUrl, guardian fields) created in MongoDB, cookie cleared. POST without `googleLinked` (plain path) still works exactly as before.

- [x] 7. Build the completion page.
      New file `app/(auth)/register/student/complete/page.tsx` ("use client"). Copy the styling conventions, section headers, `Input`/`Button` usage, institutes fetch (`/api/public/institutes`) and per-institute batches fetch (`/api/public/institutes/[id]/batches`) from `app/(auth)/register/student/page.tsx`.
      Structure:
      - On mount, `GET /api/auth/google/pending-student`; while loading show a spinner state; on 401 redirect to `/register/student`.
      - Header: Google profile photo (rounded `<img>` with `photoUrl`, fallback to initials circle), plus "Not you? Use a different account" link to `/register/student`.
      - Read-only email field (pre-filled, disabled). Editable First/Last Name pre-filled from the cookie payload.
      - REQUIRED section: coaching institute dropdown (same as existing page), mobile number (10-digit validation), guardian name, guardian phone (10-digit), guardian relation dropdown (Father/Mother/Guardian/Sibling, default Father) — mark with `*` and validate before submit.
      - OPTIONAL collapsible section (`<details>` or a toggle state): preferred batch (loaded per institute), gender dropdown, DOB, residential address.
      - No password fields. Submit `POST /api/auth/register-student` with `{ instituteId, requestedBatchId?, firstName, lastName, email, phone, gender, dateOfBirth?, guardianName, guardianPhone, guardianRelation, address?, googleLinked: true }`.
      - On success show the same "Registration Submitted — REQ-XXXXXX" success card the existing page renders (copy that JSX, using the returned `requestId`/`instituteName`).
      Files: `app/(auth)/register/student/complete/page.tsx` (new)
      Verify: `npm run build` passes. Manual: full Google student flow from `/register/student` → consent → completion form prefilled → submit → REQ screen; cookie absent (visit URL directly) → redirect to `/register/student`.

- [x] 8. Add the Google button + password hint to the existing register page, and the `owner_account` login message.
      In `app/(auth)/register/student/page.tsx`: add a "Continue with Google" button directly under the page header / top of the form card, styled like the one in `app/(auth)/signup/page.tsx` (bordered white button, Google "G" SVG, `googleLoading` state). It navigates to `/api/auth/google?mode=student` (simplest: `window.location.href = "/api/auth/google?mode=student"`; alternatively via the updated `signInWithGoogle("student")` from step 9). Also fix password UI validation to the API rules: replace the `password.length < 6` check with a regex bundle — min 8 chars, `[A-Z]`, `[a-z]`, `\d`, `[^A-Za-z0-9]` — with a specific error message per failed rule, and update the placeholder + add helper text under the field: "At least 8 characters with an uppercase letter, a lowercase letter, a number and a special character."
      In `app/(auth)/login/page.tsx`: render a friendly notice for `?error=owner_account` ("This email belongs to an institute owner account. Please sign in with your password or use a different Google account.") alongside the existing error mappings.
      Files: `app/(auth)/register/student/page.tsx`, `app/(auth)/login/page.tsx`
      Verify: `npm run build` passes. Manual: weak password (e.g. `abc123`) is rejected client-side with the rule message; a strong password registers fine; Google button redirects to Google consent.

- [x] 9. Update `signInWithGoogle` helper with mode support.
      In `lib/auth.tsx`: change `signInWithGoogle` to `signInWithGoogle(mode?: "student" | "owner")` — `window.location.href = mode === "student" ? "/api/auth/google?mode=student" : "/api/auth/google"`. All existing callers (`/login`, `/signup`) pass no argument, so they keep owner behavior. Optionally use `signInWithGoogle("student")` in the button from step 8 instead of a raw URL.
      Files: `lib/auth.tsx`
      Verify: `npm run build` passes; `/login` and `/signup` Google buttons still go through the owner flow.

- [x] 10. End-to-end verification pass.
      Run `npm run build` (must pass with zero TS errors). Run `npm run dev` and walk all five paths:
      1. Existing email/password student registration (all rules enforced) → REQ screen.
      2. Owner Google sign-in from `/login` and `/signup` → lands on `/dashboard`/`/onboarding` as before, no owner behavior change.
      3. New student Google: `/register/student` → Continue with Google → consent → completion form with photo/name/email prefilled → fill required fields → submit → REQ screen; verify in MongoDB: User pending with sentinel hash + photoUrl, Membership pending/student, Student pending_approval with guardian + photoUrl, `pending_student_google` cookie cleared.
      4. Repeat Google sign-in with the same (now pending) student email → lands on `/login` with the pending-approval notice.
      5. An institute-owner email used with `?mode=student` → `/login?error=owner_account` with the new message; owner can still sign in normally afterward.
      Files: none (verification only)
      Verify: all five paths behave as described; `/portal` unaffected for approved students (login → `/portal`).

## Notes / assumptions

- The `state` OAuth param is the only change to the initiation route; Google echoes it untouched, and it is not security-sensitive (mode selection only — the cookie JWT is the real anti-spoofing control).
- The callback creates a real session ONLY for an already-active student; new/pending students get the 15-min pending cookie instead, matching the "registration creates no session" invariant of the email path.
- `stream`/`board` remain API-only (not on either form), as today — no field is dropped or added beyond `googleLinked`.
- Verification is build + manual since the repo has no test suite (`npm run lint` with eslint 9 available as a secondary check).

---

## Implementation & Verification Record (completed)

Implemented in the working tree (not committed, per instructions). Files changed: `app/api/auth/google/route.ts`, `app/api/auth/google/callback/route.ts`, `lib/server/auth-service.ts` (extracted `exchangeGoogleCode`; added `loginWithGoogleStudent`), NEW `lib/server/pending-student.ts`, NEW `app/api/auth/google/pending-student/route.ts`, `app/api/auth/register-student/route.ts` (googleLinked path), NEW `app/(auth)/register/student/complete/page.tsx`, `app/(auth)/register/student/page.tsx` (Google button + strong-password UI validation), `app/(auth)/login/page.tsx` (`owner_account` error + `application_pending` info banner), `lib/auth.tsx` (`signInWithGoogle(mode)`), `middleware.ts` (added `/register/student/complete` to PUBLIC_PATHS — required, otherwise the unauthenticated completion page was redirected to /login by the auth gate; the `/api/auth/google` public API prefix already covers the new pending-student endpoint).

What was run and the results:

1. `npm run build` (next build) — **passes, zero type errors** (ran 3× during development; final run "✓ Compiled successfully").
2. Live server verification via `next start` on port 3131 against the real MongoDB Atlas database:
   - `GET /api/auth/google` → 307 to Google consent with `state=owner`; `?mode=student` → same URL with `state=student`. Owner initiation URL otherwise identical.
   - `GET /api/auth/google/pending-student` without cookie → 401; with a valid signed cookie (JWT forged with the real AUTH_SECRET using the same jose scheme) → 200 with `{firstName, lastName, email, photoUrl}`.
   - `POST /api/auth/register-student` with `googleLinked:true`:
     - No cookie → 403 ("Google session expired").
     - Cookie email ≠ submitted email → 403.
     - Missing guardian fields → 400.
     - Valid → 200, `REQ-XXXXXX` returned, `Set-Cookie: pending_student_google=; Max-Age=0` (cookie cleared). Verified in MongoDB: User (status pending, passwordHash `google_oauth_no_password`, photoUrl, avatarInitials), Membership (student/pending), Student (pending_approval, photoUrl, guardian name/phone/relation, address).
     - Pre-existing-user branch (user shell created first, as the callback does) → 200; User's name/phone/photoUrl/avatarInitials updated, Membership + Student created.
   - Plain email path regression: weak password (`abc123`) → 400 "at least 8 characters"; strong password → 200 with REQ screen; duplicate same-institute registration → 409 pending message (unchanged behavior).
   - `/register/student/complete` → 200 (renders loading state; client fetches the pending profile, redirects to `/register/student` on 401 — verified via the 401 endpoint behavior). `/register/student` shows the "Continue with Google" button. `/login?info=application_pending` and `?error=owner_account` return 200 (banners render client-side). `/signup` 200; `/dashboard` still 307 → login (auth gate intact).
   - All three test records (users, memberships, students for the `google.flowtest*` emails) were deleted after verification — database left clean.
3. Google OAuth end-to-end consent handshakes (owner and student) could not be exercised without interactive Google consent; those paths are code-traced: owner branch is byte-identical to the previous implementation, and the student branch was verified up to the token-exchange boundary by testing every outcome that depends on our code.

`npm run lint` reports pre-existing repo-wide style errors (`no-explicit-any` casts, `catch (error: any)`) in files I touched and in untouched files alike; no new categories were introduced (new code follows the file's existing cast conventions).

---

## Review Iteration 2 — fixes applied (review.json: CHANGES_REQUESTED)

Findings addressed:

1. **Plain-path password silently discarded (blocking)** — root cause removed: the Google callback no longer creates a `User` shell, AND `register-student` now has a plain-path pre-existing-user branch that `$set`s the newly bcrypt-hashed `passwordHash` (plus name/phone/initials), so a second-institute registration actually stores the chosen password.
2. **Owner-signup lockout after abandoned student consent (blocking)** — fixed by the same root change: the callback creates no `User`; the register API's upsert creates it only on submit. An abandoned consent leaves no trace, so `/signup` no longer hits `E_EMAIL_TAKEN` (verified: 422 OTP-validation, not 409 email-taken) and owner Google login has no shell to activate.
3. **Cross-institute application blocked (minor)** — a pending student signing in with Google now re-enters `/register/student/complete` instead of the dead-end login notice; the carrier JWT gained an optional `notice` claim that renders as an info banner on the completion form ("You already have a pending admission application…"). Choosing the same institute again returns the existing 409 "already pending" message; a different institute creates a second pending membership. **User-visible change**: pending students reaching the completion form instead of a notice banner — this restores parity with the plain registration path; flagged for the user to veto.
4. **Unrelated super-admin changes bundled (non-blocking)** — the super-admin payments/users/discounts edits are pre-existing working-tree changes outside this task's file list; per the "do not commit" constraint they cannot be split into a separate commit, so they were left untouched and flagged to the caller for release handling.
5. **Cookie clear without secure flag (minor)** — the success-path clear now uses `pendingStudentCookieOptions(0)`, mirroring the set path.
6. **Real Google consent handshake untested (non-blocking)** — still requires interactive consent; could not be exercised in this environment. All downstream outcomes re-verified with forged-but-valid signed cookies.

### Verification record (iteration 2)

- `npm run build` — passes, zero type errors (after all fixes).
- Live server (`next start`, port 3131, real MongoDB Atlas):
  - Google path, new email: 200 `REQ-326217`; User created by the register upsert (status pending, `google_oauth_no_password` sentinel, photoUrl, initials "RV"), Membership student/pending, Student pending_approval with guardian + photoUrl; `Set-Cookie: pending_student_google=; Max-Age=0; Secure; HttpOnly; SameSite=lax` (secure flag now present).
  - Guards: no cookie → 403 "Google session expired"; cookie-email mismatch → 403; missing guardian → 400.
  - Cross-institute: second Google application at another institute → 200 `REQ-310800`, 2 memberships, cookie cleared; same institute again → 409 "already pending".
  - Plain path (finding 1): register at institute A with password P1 → 200; re-register at institute B with P2 → 200; DB hash changed, `bcrypt.compare(P2) === true`, `bcrypt.compare(P1) === false` — the chosen password now works.
  - Owner signup (finding 2): no user exists for the abandoned-consent email; `POST /api/auth/signup` for it returns 422 (OTP validation), NOT `E_EMAIL_TAKEN`.
  - `GET /api/auth/google/pending-student`: valid cookie with `notice` → 200 including the notice; no cookie → 401.
  - All test records (`google.rv1@test.local`, `plain.rv1@test.local`, `google.abandoned.rv@test.local` + memberships/students) deleted after verification; database left clean.
- Changes remain uncommitted in the working tree, per task instructions.

