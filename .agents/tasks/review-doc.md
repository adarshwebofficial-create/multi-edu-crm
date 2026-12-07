# Google Sign-In with Auto-Fill for Student Registration (pass 3)

This pass re-reviews the working-tree diff after the iteration-2 fixes. Both blocking findings from the previous review are resolved by a single root change: the Google callback no longer creates a `User` shell at all, deferring user creation to the register API's upsert on actual submit. The plain-path pre-existing-user branch now `$set`s the freshly bcrypt-hashed `passwordHash` (verified in `register-student/route.ts` — the new `else` branch), so a second-institute registration stores the chosen password; the abandoned-consent owner-signup lockout is gone because an abandoned consent leaves no database trace. The cross-institute gap was closed by letting pending students re-enter the completion form with a notice claim on the carrier JWT, restoring parity with the plain path. The cookie clear now reuses `pendingStudentCookieOptions(0)`, so the `secure` flag matches the set path. The coder's recorded evidence is present and specific: `npm run build` passing, live-server runs against the real database covering the plain-path password overwrite (bcrypt.compare P2 true / P1 false), owner-signup returning 422 rather than `E_EMAIL_TAKEN`, the 403/400/200 guard matrix, cross-institute 200/409, and test-record cleanup.

**Watch for:** nothing blocking. What remains: the unrelated super-admin changes are still bundled in this working tree (confirmed — they cannot be split while uncommitted, but they must not ride along into this feature's commit), the real interactive Google consent handshake has still never been exercised end-to-end, and there is one deliberate user-visible behavior change — a pending student signing in with Google now lands back on the completion form with an "already pending" notice instead of a login-page banner — which the implementer flagged for the user to veto.

**Verdict**: APPROVED

## High-level view

The shell removal is the load-bearing fix and it is clean. `loginWithGoogleStudent` now ends in two possibilities for non-session outcomes: sign the 15-minute carrier JWT and redirect to the completion form, or return a redirect to a login message. No `User` document is written until the student actually submits, which is what unblocks both the plain path's password storage and the owner signup for an abandoned email.

The register API's three-way user branch is now coherent: new user (upsert with `$setOnInsert`, including the Google photo and initials), pre-existing user on the Google path (`$set` name/phone/photo/initials, password untouched), and pre-existing user on the plain path (`$set` including `passwordHash`). The anti-spoofing chain is intact: `googleLinked: true` requires a valid signed cookie whose email matches the submitted email, and the cookie is cleared with the same options used to set it.

The student OAuth routing, the four-case dispatch, the completion form's required-field set (institute, mobile, guardian trio), the editable name with locked email and photo preview, and the strong-password UI alignment are all unchanged since the previous pass and verified there; a re-read of the current diff shows no regression in any of them.

<details>
<summary>Issues (3)</summary>

1. **Unrelated super-admin changes bundled** (confirmed, non-blocking) — the discounts expired-state UI, the super-admin users avatar work, and their API tweaks are still in this working tree and absent from the plan. Since nothing is committed, the split is a commit-time concern: commit the Google-student feature and the super-admin work as separate commits.
2. **Real Google consent handshake untested** (confirmed, non-blocking) — both the owner and student consent round-trips remain code-traced only; every downstream outcome was verified with forged-but-valid signed cookies and a live server. Walk the real consent flow once in dev for both modes before shipping.
3. **Pending-student UX change needs a user nod** (confirmed, informational) — a student with a pending application who signs in with Google now re-enters the completion form (with the blue notice banner) instead of seeing the login-page "pending approval" notice. This restores multi-institute parity, but it is a deliberate behavior change the user has not explicitly approved; confirm they want it, or gate it behind "no active session only".

</details>

<details>
<summary>Details</summary>

### Shell removal and the two former blocking bugs

The callback's student branch (`loginWithGoogleStudent`) no longer touches `UserModel` except to read, activate-and-save an already-active student, or backfill a photo on an eligible non-owner. For the new-user case it only computes the name split and signs the carrier token. On the register side, the pre-existing-user plain branch now writes the freshly computed `passwordHash` via `$set`, which is exactly the fix the first pass called for; the coder's trace confirmed the hash actually rotates (old password fails compare, new one passes). Because no shell exists, an abandoned consent leaves the email free for `/signup` — the recorded 422 (OTP validation) instead of 409 `E_EMAIL_TAKEN` confirms it. Both fixes are confirmed at the code level, not just by the traces.

### Cross-institute re-entry and the notice claim

A pending student is no longer dead-ended: the service detects a non-active student membership, sets a human-readable `pendingNotice`, and routes to the completion form carrying it as a `notice` claim on the signed JWT. The GET endpoint surfaces it, and the form renders a blue banner. Choosing the same institute again hits the existing 409 "already pending" branch; a different institute creates a second pending membership and a second `Student` record, mirroring what the plain path has always allowed. One asymmetry worth knowing: the pending branch does not backfill `user.photoUrl` the way the eligible-non-owner branch does, but the register API's Google branch `$set`s the photo on submit, so nothing is lost (confirmed).

### Anti-spoofing chain, re-checked

The carrier JWT is HS256 under `AUTH_SECRET`, issuer-checked, 15-minute exp with `nbf`, HttpOnly, sameSite lax, secure in production. The register API verifies the cookie before trusting `googleLinked`, compares the normalized emails (403 on mismatch), requires the guardian trio with a 10-digit phone check on the Google path only, and clears the cookie with `pendingStudentCookieOptions(0)` — the `secure` inconsistency from the last pass is fixed. A cross-site form POST cannot carry the lax cookie, and the completion form's email is read-only display of the cookie value, so the server-side match cannot be dodged from the UI.

### Register and login pages, middleware

The register page's client-side password rules now match the API's (min 8, upper, lower, digit, special) with per-rule messages and helper text, closing the 6-vs-8 mismatch. `/register/student/complete` sits in PUBLIC_PATHS, which is safe only because the page is inert without the signed cookie — it redirects on the 401 — but it also means anyone with the URL sees the loading flash before the redirect; harmless.

### What is still not exercised

The two consent handshakes (owner and student) require an interactive Google approval screen and remain the only untested code, as acknowledged in the plan's verification record. Everything downstream of the token exchange has a recorded live-server trace, including the guard matrix, record shapes in MongoDB, cookie clearing, and the plain-path regressions. If the consent redirect param handling (`state` echo) were to fail, it would surface immediately in that walkthrough.

</details>

<details>
<summary>Files</summary>

- `app/api/auth/google/route.ts` — `mode=student` → OAuth `state` encoding; owner default unchanged.
- `app/api/auth/google/callback/route.ts` — routes by `state`; student branch consumes the service result; owner branch unchanged.
- `lib/server/auth-service.ts` — extracted `exchangeGoogleCode`; new `loginWithGoogleStudent` (four-case dispatch, no User shell, pending-notice claim).
- `lib/server/pending-student.ts` (new) — jose-signed 15-min pending-profile cookie: sign/verify/read/cookie-options helpers.
- `app/api/auth/google/pending-student/route.ts` (new) — GET returns the pending profile or 401.
- `app/api/auth/register-student/route.ts` — `googleLinked` branch (cookie verification, guardian required, sentinel hash, photo, secure cookie clear); plain path now `$set`s password on pre-existing users.
- `app/(auth)/register/student/complete/page.tsx` (new) — completion form (required institute/mobile/guardian, editable name, locked email, photo, optional section, notice banner, REQ success screen).
- `app/(auth)/register/student/page.tsx` — Continue-with-Google button, strong-password UI validation + helper text.
- `app/(auth)/login/page.tsx` — `owner_account` error message and `application_pending` info banner.
- `lib/auth.tsx` — `signInWithGoogle(mode?)`, backward compatible.
- `middleware.ts` — `/register/student/complete` added to public paths.
- `app/(super-admin)/super-admin/payments/page.tsx`, `app/(super-admin)/super-admin/users/page.tsx`, `app/api/super-admin/discounts/route.ts`, `app/api/super-admin/users/route.ts` — unrelated super-admin changes (Issue 1).

Full diff: working tree vs `HEAD` (`git diff`).

</details>
