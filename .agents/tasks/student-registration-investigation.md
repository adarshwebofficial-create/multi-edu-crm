# Student Registration Investigation Report

**Task:** Understand the current student registration/onboarding flow end-to-end before planning Google Sign-In with auto-fill.  
**Status:** Complete — read-only investigation, no changes made.

---

## Summary Answers (Quick Reference)

| Question | Answer |
|---|---|
| Auth provider | Custom JWT sessions over MongoDB (jose library). **Google OAuth is already configured and live** (GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET in `.env`). |
| Google OAuth currently serves | **Institute owners only** — the callback always routes new users through `institute_owner` signup flow. Students cannot currently use Google OAuth to register. |
| Student registration endpoint | `POST /api/auth/register-student` → creates `User` (status: pending) + `Membership` (role: student, status: pending) + `Student` document (status: pending_approval). |
| Fields required at registration | instituteId, firstName, lastName, email, phone, password (min 6 chars in UI; API enforces strong password ≥8 chars + uppercase + lowercase + digit + special char). |
| Fields optional at registration | gender, dateOfBirth, address, guardianName, guardianPhone, guardianRelation, requestedBatchId, stream, board. |
| Auto-fillable from Google | firstName + lastName (from `name`/`given_name`), email, photoUrl (profile picture). |
| Must be manually entered | instituteId (required), phone (required), password NOT needed if Google auth, gender (optional), DOB (optional), guardian info (optional), address (optional). |
| Post-registration UX | Shows a "pending approval" confirmation screen. Student **cannot log in** until admin approves. After approval → `/portal`. |
| Separate onboarding step? | **No student-specific onboarding page exists.** The `/onboarding` route is only for institute owners setting up their workspace. After approval, students land directly at `/portal`. |
| Database | MongoDB via Mongoose. Three models involved: `User`, `Membership`, `Student`. |
| Google Sign-In on login page? | **Yes** — `Continue with Google` button exists in `/login` and `Sign up with Google` in `/signup`. Neither is on `/register/student`. |

---

## 1. Auth Provider & Google OAuth Configuration

**Provider:** Custom JWT session system using `jose`. No NextAuth. No Supabase.

**How it works:**
- Sessions are signed JWTs stored in an HttpOnly cookie, created by `lib/server/session.ts`.
- `AuthProvider` in `lib/auth.tsx` hydrates via `GET /api/auth/session` on mount.
- `signInWithGoogle()` in `lib/auth.tsx` redirects to `GET /api/auth/google` → Google consent screen → `GET /api/auth/google/callback`.

**Google OAuth status:** Fully implemented and live.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set in `.env` (real credentials present).
- Initiation: `app/api/auth/google/route.ts` — builds the Google OAuth URL with scopes `openid email profile`.
- Callback: `app/api/auth/google/callback/route.ts` — exchanges code for token, calls `loginWithGoogle()` from `lib/server/auth-service.ts`.

**Critical gap for students:** `loginWithGoogle()` in `auth-service.ts` lines 490–537 creates any **new** user as `institute_owner` with a fresh institute. If a student tries Google sign-in with an email that has no existing active membership, they hit `E_NO_ACTIVE_MEMBERSHIP` and are redirected to `/login?error=google_no_membership`. There is **no path** for a student to authenticate or register via Google today.

---

## 2. All Fields in Student Registration

### Form: `app/(auth)/register/student/page.tsx`

| Field | UI Label | Required in UI | Required in API | Auto-fill from Google? |
|---|---|---|---|---|
| `instituteId` | Coaching Institute | ✅ Yes | ✅ Yes | ❌ No — must pick from dropdown |
| `requestedBatchId` | Preferred Batch / Course | No (Optional) | No | ❌ No |
| `firstName` | First Name | ✅ Yes | ✅ Yes | ✅ Yes — from `profile.given_name` or first word of `profile.name` |
| `lastName` | Last Name | ✅ Yes | ✅ Yes | ✅ Yes — from last word(s) of `profile.name` |
| `email` | Email Address (Used for Login) | ✅ Yes | ✅ Yes | ✅ Yes — from `profile.email` |
| `phone` | Mobile Number | ✅ Yes | ✅ Yes | ❌ No — Google does not expose phone |
| `gender` | Gender | No (defaults to "male") | No (defaults to "prefer_not_to_say") | ❌ No |
| `dob` | Date of Birth | No | No | ❌ No |
| `password` | Portal Login Password | ✅ Yes (min 6 in UI) | ✅ Yes (min 8 + strong rules) | ✅ **Not needed** if using Google OAuth |
| `confirmPassword` | Confirm Password | ✅ Yes | — (UI-only check) | ✅ **Not needed** if using Google OAuth |
| `guardianName` | Parent / Guardian Name | No | No | ❌ No |
| `guardianPhone` | Guardian Phone | No | No | ❌ No |
| `guardianRelation` | Relation | No (defaults to "Father") | No | ❌ No |
| `address` | Residential Address | No | No | ❌ No |

**Note:** `stream` and `board` are accepted by the API but not shown in the current form.

**Password strength mismatch:** The UI validates ≥6 characters (line 137 of `page.tsx`), but the API enforces ≥8 chars + uppercase + lowercase + digit + special character (lines 50–77 of `route.ts`). This is a bug — registration will fail if a student sets a 6-7 character password with no special char.

---

## 3. Fields Auto-fillable from Google Profile

Google's `openid email profile` scope returns the `GoogleUserInfo` object (defined in `auth-service.ts` line 400):

```ts
interface GoogleUserInfo {
  sub: string;          // Google UID
  email: string;        // ✅ auto-fill email field
  email_verified: boolean;
  name: string;         // ✅ split into firstName + lastName
  given_name?: string;  // ✅ firstName (more reliable than splitting name)
  picture?: string;     // ✅ auto-fill photoUrl (stored in Student.photoUrl)
}
```

**What can be pre-filled automatically:** email (verified by Google), first name, last name, profile photo.

**What Google does NOT provide:** phone number, date of birth, gender, address, guardian info, coaching institute preference.

---

## 4. Fields That Must Be Manually Entered

After Google sign-in, the student still needs to supply:

| Field | Why Manual |
|---|---|
| **Coaching Institute** (required) | Business logic — student must choose which coaching to apply to |
| **Phone number** (required) | Google doesn't expose phone |
| **Gender** (optional but captured) | Privacy — Google doesn't expose this |
| **Date of Birth** (optional but captured) | Google doesn't expose this |
| **Guardian Name / Phone / Relation** (optional) | Personal info Google doesn't have |
| **Residential Address** (optional) | Google doesn't expose this |
| **Preferred Batch** (optional) | Business-specific selection |
| ~~Password~~ | **Eliminated** when using Google OAuth |

---

## 5. Post-Registration Flow

### Current flow (email/password):
```
/register/student  →  POST /api/auth/register-student
                   →  Creates User (status: pending) + Membership (pending) + Student (pending_approval)
                   →  Shows "Registration Submitted" success screen (no session created)
                   →  Admin approves in dashboard → Membership status → active, User status → active
                   →  Student logs in at /login → /portal
```

**Key point:** Registration does NOT create a session. The student gets a request ID and waits for admin approval. Only after approval can they log in.

### After login (approved student):
- `landingRouteFor()` in `lib/auth.tsx` line 125: `if (user.role === "student") return "/portal"`
- `auth-utils.ts` line 16 (server-side): same logic
- Student lands at `/portal` — the student portal dashboard.

### No student-specific onboarding:
- `/onboarding` is exclusively for institute owners (it sets up institute profile, logo, contact, address).
- There is no `/student-onboarding` or equivalent page.
- After approval, students go straight from login → `/portal`.

---

## 6. Database Schema for Student Profiles

Three collections are involved per student registration:

### `User` document (created at registration time)
```
name, email, emailNormalized, passwordHash, status ("pending" until approved),
phone, photoUrl, avatarInitials, lastLoginAt
```
Source: `lib/server/models.ts` `IUser` interface.

### `Membership` document
```
userId → User._id
instituteId → Institute._id
role: "student"
status: "pending" (until approved by admin → "active")
```

### `Student` document (the main profile record)
```
instituteId, userId (links back to User)
admissionNumber (auto-generated "REQ-XXXXXX" at registration)
firstName, lastName, phone, email
gender, dateOfBirth, address
guardianName, guardianPhone, guardianRelation
requestedBatchId, stream, board
photoUrl (and avatar / avatarUrl / profileImage / profilePictureUrl — 4 redundant photo fields)
portalAccess, registeredOnline
status: "pending_approval" → "active" after admin approves
```

**Note:** `IStudent` has four separate photo URL fields (`photoUrl`, `avatar`, `avatarUrl`, `profilePictureUrl`) — these appear to be legacy/redundant. Any Google photo should be written to `photoUrl` (the one the portal uses) and also to the `User.photoUrl`.

---

## 7. Existing Google Sign-In Buttons

| Page | Has Google button? | Purpose |
|---|---|---|
| `/login` (`app/(auth)/login/page.tsx`) | ✅ Yes — "Continue with Google" | Sign in existing users (institute owners and staff only effectively) |
| `/signup` (`app/(auth)/signup/page.tsx`) | ✅ Yes — "Sign up with Google" | Register new institute owners |
| `/register/student` (`app/(auth)/register/student/page.tsx`) | ❌ **No** | Student registration — no Google option at all |

Both existing buttons call `signInWithGoogle()` from `useAuth()`, which redirects to `/api/auth/google`. The callback at `/api/auth/google/callback` only knows how to create `institute_owner` memberships for new users. If a student (pending or active) tries to use Google login, they get `E_NO_ACTIVE_MEMBERSHIP` → `?error=google_no_membership`.

---

## 8. Current UX Flow Diagram

```
NEW STUDENT
    │
    ▼
/register/student
    │  Fills: institute (required), name, email, phone, password (required)
    │  Optionally: gender, DOB, guardian info, address, batch preference
    │
    ▼
POST /api/auth/register-student
    │  Creates: User (pending) + Membership (pending) + Student (pending_approval)
    │  NO session cookie set
    │
    ▼
Success Screen: "Application Submitted — REQ-XXXXXX"
(Student must wait — cannot log in yet)
    │
    ▼  [Admin approves in /students dashboard]
    │
    ▼
/login  →  POST /api/auth/login
        →  OTP verification (if SMTP configured)
        →  Session cookie set
        →  landingRouteFor(user) = "/portal"
    │
    ▼
/portal (Student Portal Dashboard)
```

---

## 9. Conclusions & Recommendations for Google Sign-In Plan

### What needs to be built

**A. New API endpoint: `POST /api/auth/google/student-register`**  
After Google OAuth, instead of creating an institute owner, this endpoint should:
1. Accept the Google auth code (or use a temporary token from the callback).
2. Create/find the `User` with `photoUrl` from Google.
3. NOT create any membership or student record yet — that requires institute selection.
4. Return Google profile data (name, email, photo) as a session or temporary state for the onboarding form to consume.

**Better approach** — reuse the existing callback with a `mode=student` query parameter:  
`/api/auth/google?mode=student` → callback reads `mode` from state, routes accordingly.

**B. New page: `/register/student/google-onboarding`** (or modify existing registration page)  
A streamlined, 2-step form shown after Google sign-in:
- **Step 1 (pre-filled, read-only or editable):** Name (from Google), email (from Google, read-only), profile photo.
- **Step 2 (manual entry only):** Coaching institute (required), phone (required), preferred batch (optional), gender (optional), DOB (optional), guardian info (optional), address (optional). **No password fields.**

**C. Modify `loginWithGoogle()` in `auth-service.ts`**  
Currently creates `institute_owner` for all new users. Add a `mode: "student"` path that:
- Creates the `User` record and sets a session with no membership yet (a "partial" state).
- Redirects to the student onboarding form with the profile pre-populated.
- Or: returns profile data without creating a session, stores it in a short-lived token/cookie for the onboarding form.

**D. Modify `POST /api/auth/register-student`**  
Add an optional `googleToken` parameter. When present:
- Skip password creation/validation.
- Set `passwordHash = "google_oauth_no_password"` (matches the pattern used for institute owner Google sign-in).
- Set `User.status = "pending"` as normal.

**E. Password strength bug (fix regardless of Google feature)**  
The UI validates ≥6 chars; the API requires ≥8 chars + complexity rules. Align the UI validation to match the API (or loosen the API for students — a deliberate choice to make).

### Fields classification for the new flow

| Group | Fields | Treatment |
|---|---|---|
| **Auto-filled from Google** | firstName, lastName, email, photoUrl | Pre-filled, locked (email) or editable (name) |
| **Required, manual** | instituteId, phone | Always shown as required inputs |
| **Optional, manual** | gender, DOB, guardianName, guardianPhone, guardianRelation, address, requestedBatchId | Show in a collapsible "optional details" section or second step |
| **Eliminated for Google path** | password, confirmPassword | Hidden entirely when registering via Google |

### Suggested UX flow (target state)

```
/register/student
    │
    ├── [Email/Password path — existing, unchanged]
    │
    └── [Google Sign-In button]
            │
            ▼
        /api/auth/google?mode=student
            │  (Google consent screen)
            ▼
        /api/auth/google/callback?mode=student
            │  Creates User (no membership), sets short-lived "pending-student" cookie
            ▼
        /register/student/complete (new page)
            │  Step 1: Name pre-filled (editable), email pre-filled (locked), photo shown
            │  Step 2: Institute (required), Phone (required), optional fields
            ▼
        POST /api/auth/register-student  (with googleLinked: true, no password)
            │  Creates Membership (pending) + Student (pending_approval)
            ▼
        "Application Submitted" success screen (same as today)
            │
            ▼  [Admin approves]
            ▼
        /login  → /portal
```

### No data is dropped

Every existing field in the `Student` model is preserved. Google only pre-fills name/email/photo. All other fields remain collectible in the onboarding step — just organized smarter (required fields prominent, optional fields grouped or collapsible).

---

*Investigation completed. No code was changed.*
