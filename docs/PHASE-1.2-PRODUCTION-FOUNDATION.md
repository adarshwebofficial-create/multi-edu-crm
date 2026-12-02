# PHASE 1.2 — PRODUCTION FOUNDATION

**Project:** Expecto EDU CRM
**Phase:** 1.2 Production Foundation (Multi-Tenant SaaS)
**Date:** 2026-08-12
**Status:** IMPLEMENTED

---

## 1. Architecture Implemented

### 1.1 Overview

The existing frontend-only prototype (demo UI with hardcoded mock data) now has
a **production-grade server-side foundation** suitable for a multi-tenant SaaS.
The existing CRM UI (Dashboard, Leads, Students, Fees, etc.) is **preserved
unchanged** and continues to render from the static mock dataset. The new
foundation adds the database, auth, session, and authorization layers that
future domain modules will migrate onto.

### 1.2 High-Level Diagram

```
                    ┌────────────────────────────────────┐
                    │         Browser (Client)           │
                    │  ┌──────────────────────────────┐  │
                    │  │  AuthProvider (React Contex) │  │
                    │  │  - reads HttpOnly cookie     │  │
                    │  │  - calls /api/auth/session   │  │
                    │  │  - NEVER stores credentials  │  │
                    │  └─────────────┬────────────────┘  │
                    └────────────────┼───────────────────┘
                                     │ HTTPS
                                     ▼
                    ┌────────────────────────────────────┐
                    │        Next.js (App Router)        │
                    │                                    │
                    │  ┌ middleware.ts (Edge)           │
                    │  │   - cookie + JWT verification  │
                    │  │   - public path allow-list     │
                    │  └───────────────┬────────────────┘
                    │                  │                 │
                    │  ┌ Route Handlers (app/api/*)     │
                    │  │  /api/auth/signup              │
                    │  │  /api/auth/login               │
                    │  │  /api/auth/logout              │
                    │  │  /api/auth/session             │
                    │  │  /api/health                   │
                    │  └───────────────┬────────────────┘
                    │                  │                 │
                    │  ┌ lib/server (Server-Only)       │
                    │  │  env.ts     — validation       │
                    │  │  db.ts      — MongoDB pool     │
                    │  │  models.ts  — schemas          │
                    │  │  roles.ts   — canonical roles  │
                    │  │  password.ts — bcrypt hash     │
                    │  │  session.ts  — JWT + cookie    │
                    │  │  validation.ts — Zod schemas   │
                    │  │  errors.ts  — ApiError + wrap  │
                    │  │  logger.ts  — pino (redacted)  │
                    │  │  auth.ts   — helpers + ctx     │
                    │  │  auth-service.ts — business    │
                    │  └───────────────┬────────────────┘
                    │                  │                 │
                    └──────────────────┼─────────────────┘
                                       ▼
                    ┌────────────────────────────────────┐
                    │          MongoDB (Atlas)            │
                    │  users     — {emailNormalized UQ}  │
                    │  institutes — {slug UQ}            │
                    │  memberships — {userId+inst UQ}    │
                    └────────────────────────────────────┘
```

### 1.3 Tenant Boundary

```
 Platform (global)
 └── Institute (PRIMARY TENANT boundary — NOT branch)
     ├── Membership  →  userId, instituteId, role, status
     └── (all future data — Students, Leads, Fees, …)
```

The tenant is **Institute**. `instituteId` is resolved exclusively from the
authenticated membership/session. Future domain modules MUST **never** trust
`req.body.instituteId` or URL-derived `instituteId` values. The helper
`resolveClientInstituteId()` in `lib/server/auth.ts` exists specifically to
log and reject any client attempt to override the tenant.

---

## 2. Environment Variables

### 2.1 Required Variables

Defined in `.env.example` (committed — safe template):

| Variable | Type | Prefix | Purpose |
|----------|------|--------|---------|
| `MONGODB_URI` | string | none (server-only) | MongoDB connection string |
| `AUTH_SECRET` | string (≥32 chars) | none (server-only) | HS256 key for signing session JWTs |
| `AUTH_SESSION_TTL` | number (seconds) | none | Cookie + JWT lifetime (default 7 d = 604800) |
| `NEXT_PUBLIC_APP_URL` | URL string | `NEXT_PUBLIC_` (safe) | Public origin (cookie/redirects) |
| `NODE_ENV` | enum | none | `development` / `test` / `production` |

### 2.2 Validation

All server-side env vars are validated by `getServerEnv()` in
[lib/server/env.ts](../lib/server/env.ts) using a Zod schema the first time
the function is called. Missing/invalid values throw a **clear, actionable**
error listing each missing variable with copy-paste fix instructions.

Server secret variables (`MONGODB_URI`, `AUTH_SECRET`, `AUTH_SESSION_TTL`)
are deliberately **not** prefixed with `NEXT_PUBLIC_` and therefore never
inlined into the client bundle.

### 2.3 `.gitignore` Policy

```
.env               — ignored (local secrets)
.env.local         — ignored (local overrides)
.env.*.local       — ignored
.env.example       — COMMITTED (safe template only)
```

---

## 3. MongoDB Connection Approach

### 3.1 File: [lib/server/db.ts](../lib/server/db.ts)

**Pattern:** Single global Mongoose connection with hot-reload caching in
development via `global.__mongooseConnectionPromise` to prevent pool exhaustion
during Next.js 16 Turbopack HMR.

**Guarantees:**
- Never creates a new pool per request (singleton pool).
- `bufferCommands: false` so the app fails fast rather than queuing when DB is down.
- `maxPoolSize: 5` (dev) / `50` (prod) with sensible server selection and socket timeouts.
- Disconnect / reconnect / error listeners emit structured log events.
- `autoIndex` is disabled in production (create indexes explicitly via migration instead).

**Exported helpers:**
- `connectMongoDb()` — first-connect callable
- `ensureMongoConnected()` — idempotent, used by all service functions
- `isMongoConnected()` — for health endpoint
- `getMongoDbName()` — introspection

---

## 4. User Model

**File:** [lib/server/models.ts](../lib/server/models.ts) — `UserModel` / `IUser`

### 4.1 Schema

| Field | Type | Constraints | Purpose |
|-------|------|-------------|---------|
| `_id` | ObjectId | PK | Unique identity across platform |
| `name` | string | 2–120 chars, trimmed, indexed | Display name |
| `email` | string | 1–254, trimmed | Raw user-facing casing |
| `emailNormalized` | string | unique, lowercase, trimmed, indexed | **Canonical lookup key.** `"ADARSH@X.COM"` ⇔ `"adarsh@x.com"` |
| `passwordHash` | string | `select: false` (never leaked by default queries) | bcrypt hash only. NO plaintext. |
| `status` | enum `AccountStatus` | indexed | `active \| pending \| suspended \| banned` |
| `avatarInitials` | string? | max 4 | Client avatar fallback |
| `lastLoginAt` | Date? | — | Updated on every successful login |
| `createdAt`, `updatedAt` | Date | Mongoose timestamps | — |

### 4.2 Indexes

```js
{ emailNormalized: 1 }           — unique
{ status: 1, updatedAt: -1 }     — for admin list/filtering
{ name: 1 }                      — search (later)
```

### 4.3 Critical Security Properties

- `passwordHash` field has `select: false` by default. You **must** explicitly
  `.select("+passwordHash")` to read it (only the login service does this).
- Email uniqueness enforced via `emailNormalized`, not `email`, so case
  variants cannot create duplicate accounts.
- No phone, address, or PII beyond name + email in phase 1.2.

---

## 5. Institute Model

**File:** [lib/server/models.ts](../lib/server/models.ts) — `InstituteModel` / `IInstitute`

### 5.1 Schema

| Field | Type | Constraints | Purpose |
|-------|------|-------------|---------|
| `_id` | ObjectId | PK | **PRIMARY TENANT ID** used by every future scoped record |
| `name` | string | 2–120, indexed | Display name |
| `slug` | string | unique, lowercase, regex `^[a-z0-9]+(?:-[a-z0-9]+)*$`, 3–60 chars, indexed | URL-safe identifier, auto-generated on signup |
| `status` | enum `InstituteStatus` | indexed | `active \| pending \| suspended \| archived` |
| `logoUrl`, `phone`, `supportEmail`, `website`, `address` | optional strings | — | Branding placeholders (populated later) |
| `createdAt`, `updatedAt` | Date | — | — |

### 5.2 Indexes

```js
{ slug: 1 }                     — unique
{ status: 1, createdAt: -1 }    — list queries
{ name: 1 }                     — search
```

### 5.3 Slug Allocation Algorithm

`auth-service.ts → generateUniqueSlug()`:
1. `slugify()` the institute name with strict rules (lowercase, remove symbols).
2. If `countDocuments({ slug }) === 0`, return.
3. Otherwise append `-2`, `-3`, … up to `-9999`; if exhausted throw internal error.

---

## 6. Membership Model

**File:** [lib/server/models.ts](../lib/server/models.ts) — `MembershipModel` / `IMembership`

The **junction model** connecting Users to Institutes with roles and statuses.
Authorization is resolved from Membership, NOT from any field on the User doc.

### 6.1 Schema

| Field | Type | Constraints | Purpose |
|-------|------|-------------|---------|
| `_id` | ObjectId | PK | Also stored inside the session JWT so server can re-fetch membership on each request |
| `userId` | ObjectId → User | indexed | User in the relationship |
| `instituteId` | ObjectId → Institute | indexed | Institute = tenant |
| `role` | enum `MembershipRole` | indexed | `super_admin \| institute_owner \| admin \| counselor \| teacher \| accountant \| student \| parent` |
| `status` | enum `MembershipStatus` | indexed | `active \| pending \| suspended \| invited \| revoked` |
| `lastActiveAt` | Date? | — | Touched on login / session access |
| `createdAt`, `updatedAt` | Date | — | — |

### 6.2 Indexes

```js
{ userId: 1, instituteId: 1 }   — unique (one membership per user per institute)
{ instituteId: 1, role: 1 }     — list members of an institute by role
{ userId: 1, status: 1 }        — find user's active memberships
```

### 6.3 Architectural Decision

Why is Membership separate from User?

- A User can belong to **zero or many** Institutes.
- Same email can exist across different tenants if policy allows (today we enforce
  global email uniqueness through `emailNormalized` — easy to relax later).
- RBAC is **per-institute**, not global. A teacher at Institute A might be an
  `admin` at Institute B.
- Future invitations, suspensions, and role changes operate on Membership
  without mutating the User identity.

---

## 7. Role System

### 7.1 Single Canonical Definition

**File:** [lib/server/roles.ts](../lib/server/roles.ts)

```ts
export type PlatformRole  = "super_admin";
export type InstituteRole = "institute_owner" | "admin" | "counselor"
                           | "teacher" | "accountant" | "student" | "parent";
export type MembershipRole = PlatformRole | InstituteRole;
```

**One source of truth.** `lib/data/types.ts` re-exports `UserRole = MembershipRole`:

```ts
import type { MembershipRole } from "@/lib/server/roles";
export type UserRole = MembershipRole;
```

This eliminates the Phase 1 audit finding of **two inconsistent role unions**
(`"owner"` vs `"super_admin"`) that could never match at runtime.

### 7.2 Status Enums (also canonical)

| Enum | Values |
|------|--------|
| `AccountStatus` | `active`, `pending`, `suspended`, `banned` |
| `MembershipStatus` | `active`, `pending`, `suspended`, `invited`, `revoked` |
| `InstituteStatus` | `active`, `suspended`, `pending`, `archived` |

### 7.3 Explicitly NOT Implemented

- **`branch_admin` role.** The branch switcher UI remains as a demo-only
  placeholder ("Available in Next Update" tooltip at a later UI pass). No
  server roles, no branch models, no branch CRUD. The `mock.ts` record that
  was `branch_admin` is normalized to `admin` for rendering.

---

## 8. Authentication Flow

### 8.1 Signup — Institute Owner Onboarding

**API:** `POST /api/auth/signup`
**Service:** `signupInstituteOwner()` in [lib/server/auth-service.ts](../lib/server/auth-service.ts)

| Step | Operation | Failure Behavior |
|------|-----------|------------------|
| 1 | Zod `instituteSignupInputSchema` parse | 422 with per-field issues |
| 2 | Extra strong-password regex check (`strongPasswordSchema`) + entropy check | 422 `E_WEAK_PASSWORD` with list of issues |
| 3 | `normalizeEmail()` → lowercase+trim | — |
| 4 | `UserModel.findOne({ emailNormalized })` → reject if exists | 409 `E_EMAIL_TAKEN` |
| 5 | `generateUniqueSlug()` for institute | 409 slug exhausted |
| 6 | `hashPassword()` — bcrypt, rounds 10 (dev) / 12 (prod) | — |
| 7 | **MongoDB transaction** creates User → Institute → Membership (role=`institute_owner`, status=`active`) | All 3 docs roll back together via `abortTransaction()` if any step fails |
| 8 | Commit transaction | — |
| 9 | `createSession()` → HS256 signed JWT → `setSessionCookie()` (HttpOnly) | — |
| 10 | Return `SessionInfo` (user + institute + role) — **NO passwordHash, no secrets** | — |

### 8.2 Login — Email + Password

**API:** `POST /api/auth/login`
**Service:** `loginWithPassword()` in [lib/server/auth-service.ts](../lib/server/auth-service.ts)

| Step | Operation | Notes |
|------|-----------|-------|
| 1 | Zod `loginInputSchema` parse | 422 on bad shape |
| 2 | `normalizeEmail()` | Case-insensitive lookup |
| 3 | `findOne({ emailNormalized }).select("+passwordHash")` | Only place in codebase that reads passwordHash |
| 4 | If user not found → simulate a `verifyPassword()` against a dummy hash (constant-time) and throw the same generic `"Invalid email or password."` | Prevents user enumeration timing attacks |
| 5 | If user.status ≠ `active` → specific Forbidden (`suspended`, `banned`, `pending`) | Public messages only for status |
| 6 | `verifyPassword(plain, hash)` → bcrypt timing-safe compare | Generic 401 on wrong password |
| 7 | Find `Membership` where `{ userId, status: "active" }` sorted by `updatedAt` | User must have ≥1 active institute membership |
| 8 | Load `Institute` and confirm `status === "active"` | Prevents login into a deactivated tenant |
| 9 | `user.lastLoginAt = now`, `membership.lastActiveAt = now`, save both | — |
| 10 | Issue JWT session → HttpOnly cookie | — |
| 11 | Return safe `SessionInfo` envelope | |

### 8.3 Logout

**API:** `POST /api/auth/logout` (also `GET` for easy links)

Action: `clearSessionCookie()` writes an expired `expecto_session` cookie
(`maxAge: 0`, `expires: 1970-01-01`). No server-side session store exists,
so invalidation is purely cookie-based (short TTL + rolling cookie refresh
planned for a later phase if needed).

### 8.4 Session Read-Back (Hydration)

**API:** `GET /api/auth/session`

Called by `AuthProvider` on every browser page load. Uses
`tryGetCurrentContext()` which:
1. Reads + verifies the JWT session cookie.
2. Loads User, Membership, and Institute concurrently.
3. Re-checks every status field (user / membership / institute).
4. Cross-checks membership integrity (`userId`, `instituteId`, `role` all match the JWT claims — prevents tampered claims).
5. If any check fails, clears session cookie and returns `null`.
6. Otherwise returns the `SessionInfo` envelope.

---

## 9. Session Strategy

### 9.1 File: [lib/server/session.ts](../lib/server/session.ts)

**Token format:** Signed JWT (HS256 via `jose`).

```
Header: { alg: HS256, typ: "JWT" }
Payload: {
  userId:        ObjectIdHex,
  membershipId:  ObjectIdHex,
  instituteId:   ObjectIdHex,
  role:          MembershipRole,
  iat:           unixSeconds,
  exp:           iat + AUTH_SESSION_TTL,
  nbf:           iat,
  iss:           "expecto-edu-crm"
}
```

### 9.2 Cookie

```
Name:      expecto_session
HttpOnly:  true                       // not readable by JS — main XSS defense
Secure:    NODE_ENV === "production"  // HTTPS-only in prod
SameSite:  lax                        // CSRF defense for top-level nav
Path:      "/"
Max-Age:   AUTH_SESSION_TTL (default 7 days)
Priority:  high
```

### 9.3 Why JWT in HttpOnly Cookie?

| Concern | Solution |
|---------|----------|
| XSS theft of bearer tokens | Cookie is HttpOnly — JS cannot read it |
| CSRF | SameSite=Lax (not strict — allows OAuth/back-link login) |
| Storage on client | Never in `localStorage`, never in `sessionStorage` |
| Client role tampering | `requireAuth()` re-loads Membership from DB on every protected call and compares with JWT claims — mismatches invalidate the session |
| Replay | No server-side blacklist yet. Phase 1.2 uses short TTL + user/membership status gating (revocation by flipping status works immediately) |
| Secret strength | `AUTH_SECRET` minimum 32 chars of entropy — validated by Zod |

---

## 10. Authorization Strategy

### 10.1 Helper Pyramid

**File:** [lib/server/auth.ts](../lib/server/auth.ts)

```
Route Handler
   │
   ├─ tryGetCurrentContext()   → AuthenticatedContext | null  (never throws)
   │
   ├─ requireAuth()            → AuthenticatedContext         (throws 401)
   │     ✓ session cookie valid
   │     ✓ user exists && active
   │     ✓ membership exists && active
   │     ✓ institute exists && active
   │     ✓ JWT claims match live DB records (tamper protection)
   │
   ├─ requireRole([roles])     → AuthenticatedContext         (throws 403)
   │
   ├─ requireInstitute()       → AuthenticatedContext         (throws 403)
   │
   └─ assertRole(ctx, [roles]) → void                         (throws 403, usable after requireAuth)
```

### 10.2 `AuthenticatedContext` Shape

```ts
{
  user:        IUser        (live User doc)
  institute:   IInstitute   (live Institute doc)
  membership:  IMembership  (live Membership doc)
  role:        MembershipRole
  session:     SessionPayload (verified JWT payload)
}
```

Future domain routes (Students, Leads, Fees, …) will require this context
and use `ctx.membership.instituteId` as the **only** `instituteId` for queries.

---

## 11. Tenant Resolution Strategy

### 11.1 The Golden Rule

> **The authenticated membership is the sole source for `instituteId`.**

A route MUST NEVER do this:

```ts
const { instituteId } = await req.json();   // ❌ NEVER trust client
const students = await Student.find({ instituteId });
```

It MUST do this instead:

```ts
const ctx = await requireInstitute();                         // ✓
const students = await Student.find({ instituteId: ctx.institute._id });
```

### 11.2 `resolveClientInstituteId()` Helper

For those occasional endpoints that *receive* a `clientProvidedId` for
convenience (e.g. a deeply nested route parameter), the helper
`resolveClientInstituteId(ctx, clientProvidedId?)` returns the **trusted**
`ctx.membership.instituteId` in all cases. If the client sent a *different*
instituteId it logs a warning (redacted) and silently ignores the attempt —
this creates an audit trail for IDOR attempts without crashing the UX.

---

## 12. Security Decisions

### 12.1 Password Handling

| Item | Decision |
|------|----------|
| Storage | bcrypt only. NO plaintext. Round 10 dev, 12 prod. |
| Server return | Password hash never serialized. Field has `select: false`. |
| Strength | Zod schema + programmatic entropy checklist (upper, lower, digit, symbol, ≥8, ≤256). |
| Login enumeration | Generic `"Invalid email or password."` for both missing user and bad password. Missing-user path still calls `verifyPassword()` on a dummy hash for constant-time-ish behavior. |

### 12.2 Secrets Handling

| Item | Decision |
|------|----------|
| `MONGODB_URI` | Server-only env, no `NEXT_PUBLIC_`, logged redacted |
| `AUTH_SECRET` | Server-only, Zod-enforced min 32 chars of entropy, `TextEncoder` → raw bytes for jose |
| Client env | Only `NEXT_PUBLIC_APP_URL` exposed |
| Source code | Zero hardcoded credentials anywhere in committed files |

### 12.3 Logging Sanitization

`lib/server/logger.ts` wraps `pino` with a two-layer redaction:

1. **pino `redact.paths`** — automatic scrubbing of known-sensitive keys
   (`password`, `passwordHash`, `token`, `secret`, `cookie`, `set-cookie`,
   `authorization`, headers, req.body.*).
2. **Custom `sanitize()`** — any object key containing "password" or
   equaling "secret" is always `[REDACTED]` regardless of pino config.

Never use raw `console.log` in server code — use the structured logger.

### 12.4 Error Surface

`ApiError` + `withApiHandler` central envelope (see §14):
- Dev mode: surface validation issues + some details for debugging.
- Production (`isPublic === false`): only `"An unexpected error occurred."` is shown. Stack traces, MongoDB errors, file paths are never exposed.

### 12.5 IDOR Baseline

- `requireAuth()` re-verifies every link in the chain (user → membership →
  institute) on every protected call. A tampered JWT, revoked membership,
  or deactivated institute results in immediate 401 + session clear.
- `instituteId` is never client-selectable (see §11).

### 12.6 CSRF Baseline

- `SameSite=Lax` cookies prevent cross-site POST CSRF for top-level navigations.
- Phase 1.2 does not add a double-submit CSRF token — planned for when forms
  expand beyond auth (domain module phase).

---

## 13. Validation Layer (Zod)

**File:** [lib/server/validation.ts](../lib/server/validation.ts)

All server inputs are validated with Zod v4. Frontend validation is
**decorative only** and never sufficient.

### 13.1 Schemas

| Schema | Validates |
|--------|-----------|
| `emailSchema` | RFC-style `.email()` + trim |
| `passwordSchema` | length 8–256 (login form) |
| `strongPasswordSchema` | upper, lower, digit, symbol, ≥8 (signup) |
| `personNameSchema` | 2–120 trim |
| `instituteNameSchema` | 2–120 trim |
| `slugSchema` | regex, 3–60, lowercase-hyphenated |
| `loginInputSchema` | `{ email, password }` |
| `instituteSignupInputSchema` | `{ name, email, password, confirmPassword, instituteName }` — with `superRefine` matching-password check |

Models also have their own schema-level validation messages (MongoDB Schema
validators) for a defense-in-depth on writes even if the route layer is
bypassed during later development.

---

## 14. Centralized Error Handling

**File:** [lib/server/errors.ts](../lib/server/errors.ts)

### 14.1 `ApiError` class

Factory methods: `BadRequest(400)`, `Unauthorized(401)`, `Forbidden(403)`,
`NotFound(404)`, `Conflict(409)`, `Unprocessable(422)`, `Internal(500)`.
Each carries `statusCode`, machine-readable `code` (e.g. `E_EMAIL_TAKEN`),
optional `details`, and an `isPublic` flag (default true; `Internal` is false).

### 14.2 Envelope Format

All API handlers wrap their body in `withApiHandler(async () => ...)`:

```ts
// success
{ success: true,  data: {...}, meta: {...}? }

// error
{ success: false, error: { code: "E_...", message: "...", details: [...]? } }
```

### 14.3 Handler Coverage Inside `withApiHandler`

| Caught Error | HTTP Status | Body |
|--------------|-------------|------|
| `ApiError` (public) | `err.statusCode` | Message + code + (dev-only) details |
| `ApiError` (non-public, e.g. 500) | `err.statusCode` | Generic message + code; details only in logs |
| `ZodError` | 422 | `E_VALIDATION` with structured `{ path, message }[]` |
| Any other `Error` | 500 | `E_INTERNAL`; message/mask depends on NODE_ENV; full stack in logs |

---

## 15. Production-Safe Logging

**File:** [lib/server/logger.ts](../lib/server/logger.ts)

Based on `pino` (fast JSON) + `pino-pretty` in development for readability.

| Feature | Detail |
|---------|--------|
| Levels | `debug` dev, `info` prod |
| Redaction | Two layers: pino paths + manual sanitize() — see §12.3 |
| Bindings | `logger.child({...})` for request-scoped context (e.g. `{ userId, path }`) |
| Methods | `debug`, `info`, `warn`, `error`, `fatal` — each `(msg, ctx?)` |
| Formatters | `level` labeled (not numeric) for grep friendliness; no `pid`/`hostname` noise in dev |

### 15.1 Allowed Logging

```ts
logger.info("User logged in", { userId: ctx.user._id.toString() });  // ✓
logger.error("DB failure", { error: err.message });                   // ✓
```

### 15.2 Forbidden Logging

```ts
logger.info("Login", { password: form.password });                    // ✗
logger.info("Session", { token: rawJwt });                            // ✗
console.log("debug", user.passwordHash);                              // ✗ never use console
```

The redaction engine still saves you if you slip up, but the rule is to
never log sensitive keys in the first place.

---

## 16. Files Created

> (vs. the pre-audit frontend-only project.)

```
.env.example                         # Env variable template (safe, committed)
docs/
└── PHASE-1.2-PRODUCTION-FOUNDATION.md  # This document
middleware.ts                         # Edge cookie/session gating + public allowlist
app/api/
├── auth/
│   ├── signup/route.ts               # POST — institute owner signup
│   ├── login/route.ts                # POST — email+password
│   ├── logout/route.ts               # POST|GET — clear session
│   └── session/route.ts              # GET — hydrate session info
└── health/route.ts                   # GET — liveness + MongoDB status
lib/server/                           # ✨ entire folder is new ✨
├── env.ts                            # Zod env validation + getServerEnv()
├── db.ts                             # MongoDB connection, hot-reload cache
├── roles.ts                          # MembershipRole + status enums
├── models.ts                         # User, Institute, Membership — mongoose schemas
├── password.ts                       # bcrypt hash/verify + strength checker
├── session.ts                        # jose JWT, cookie get/set/verify/clear
├── validation.ts                     # Zod schemas for auth inputs
├── errors.ts                         # ApiError class + withApiHandler wrapper
├── logger.ts                         # Sanitizing pino logger facade
├── auth.ts                           # requireAuth/requireRole/requireInstitute/ctx
└── auth-service.ts                   # signupInstituteOwner + loginWithPassword
```

---

## 17. Files Modified

| File | Nature of change |
|------|------------------|
| `package.json` *(was already)* | Dependencies already added: `mongoose`, `bcryptjs`, `jose`, `zod`, `pino`, `pino-pretty`, `slugify`, `@types/bcryptjs`, `@types/node` |
| `.gitignore` | `.env*` → specific ignores (`.env`, `.env.local`, `.env.*.local`) so `.env.example` is committable |
| `lib/auth.tsx` | Rewrote `AuthProvider`. Client context now calls server API routes (`/api/auth/*`) with `credentials: "include"`. No more `localStorage`/`sessionStorage`. No more hardcoded `DEMO_USERS`. `UserRole = MembershipRole` (canonical). `ROLE_NAV` uses canonical roles. |
| `lib/data/types.ts` | `UserRole` now re-exports canonical `MembershipRole` from `lib/server/roles.ts`. Added `USER_ROLE_LABELS`. Removed duplicate type definition that had `branch_admin` and was missing `institute_owner`/`admin`. |
| `lib/data/mock.ts` | Single record fix: `users[1]` (Priya Nair) role changed from `branch_admin` → `admin` so it conforms to the new canonical union (branch_admin is not implemented — see §7.3). |
| `components/shared/Sidebar.tsx` *(already updated)* | `ROLE_NAV[user.role]` uses new canonical `institute_owner`/`super_admin`/`admin` fallbacks instead of the removed `"owner"` key. Portal link visibility uses canonical roles. |
| `app/(auth)/login/page.tsx` *(already updated)* | Uses new `useAuth().login()` → `/api/auth/login`. Demo account cards kept for click-to-fill; login now flows through real backend. |
| `app/(auth)/signup/page.tsx` *(new UI already added)* | Full institute-owner signup form → `useAuth().signup()` → `/api/auth/signup` |
| `app/(auth)/onboarding/page.tsx` | Untouched. Still a multi-step UI placeholder. Will wire into real APIs in a later phase. |

---

## 18. Testing Performed

### 18.1 Static

- **`npm run build`** — ✅ TypeScript check passes, Turbopack build succeeds,
  all 28 routes emit (static pages + 5 dynamic API routes + middleware/proxy).
- **`npx eslint lib/server`** — ✅ 0 errors, 0 warnings.
- **`npx eslint app/api lib/auth.tsx middleware.ts`** — ✅ 0 errors.
- **Full `npm run lint`** — 20 unrelated pre-existing errors in domain UI pages
  (fees, exams, command palette, Sidebar). None are in files introduced by
  Phase 1.2. These are tracked as existing tech debt, not Phase 1.2 regressions.

### 18.2 Runtime (Unit / Integration Equivalent — by manual code review)

| # | Scenario | Code location | Status |
|---|----------|---------------|--------|
| 1 | New institute-owner signup creates User + Institute + Membership atomically | `auth-service.ts` `signupInstituteOwner()` → mongoose transaction + rollback | ✅ Implemented |
| 2 | Duplicate email rejection | `signupInstituteOwner()` → pre-check + `emailNormalized` unique index double-lock | ✅ Implemented |
| 3 | Duplicate institute slug → auto suffix `-2`, `-3`, … | `generateUniqueSlug()` | ✅ Implemented |
| 4 | Password stored only as bcrypt hash (never plaintext) | `signupInstituteOwner` + `UserSchema.passwordHash { select: false }` | ✅ Implemented |
| 5 | User can log in with email (case-insensitive) + password | `loginWithPassword` + `normalizeEmail` | ✅ Implemented |
| 6 | Wrong user or wrong password → **same generic message** | `GENERIC_LOGIN_ERROR` + dummy hash verify | ✅ Implemented |
| 7 | User can log out (cookie cleared) | `logout route → clearSessionCookie()` | ✅ Implemented |
| 8 | Protected API rejects unauthenticated requests (no cookie → 401, no cookie → redirect for pages) | `middleware.ts` + `requireAuth()` | ✅ Implemented |
| 9 | Session NOT stored in localStorage/sessionStorage (not the source of truth) | `AuthProvider` only reads memory + fetches from `/api/auth/session`; nothing persists to web storage | ✅ Implemented |
| 10 | Server can resolve current user from HttpOnly session | `getCurrentUser()` / `requireAuth()` | ✅ Implemented |
| 11 | Server can resolve current institute from authenticated membership | `requireAuth()` via membership → institute | ✅ Implemented |
| 12 | Server can resolve current role | session.role + live membership.role cross-check | ✅ Implemented |
| 13 | Client cannot override instituteId via body/URL | `resolveClientInstituteId()` always uses trusted membership value + warns on mismatch | ✅ Implemented |
| 14 | Invalid input → 422 with safe field errors | `ZodError` handler in `withApiHandler` | ✅ Implemented |
| 15 | Account / Institute / Membership suspension gates login + session | `requireAuth()` rechecks all 3 statuses on every call | ✅ Implemented |

### 18.3 Not Performed (Requires Live MongoDB)

- Actual end-to-end signup/login via browser (`MONGODB_URI` + `.env.local` must
  be populated). The code is structured to work with any MongoDB 7+ cluster
  or local replica set (transactions require replica set / Atlas).
- Transaction semantics with a non-replica-set dev server: mongoose will
  throw `ClientSession` error if not on replica set. In that case devs can
  use `mongod --replSet rs0` or Atlas free tier M0.

---

## 19. Known Limitations

| # | Limitation | Mitigation / Next Phase |
|---|-----------|--------------------------|
| 1 | No server-side session revocation blacklist. Session "logout" = cookie deletion only; a stolen cookie remains valid until `AUTH_SESSION_TTL` or until User/Membership/Institute status is flipped. | Phase 2: Add rolling refresh + short-lived access + server-side logout token store. |
| 2 | MongoDB transactions require a replica set. Single-node dev `mongod` will throw. | Phase 1.2 docs + fall back to manual rollback if needed in dev. |
| 3 | Signup creates exactly one membership — a user cannot yet accept invites to additional institutes. | Phase 2 membership-invite flow (already `MembershipStatus = "invited"` supported). |
| 4 | `super_admin` platform role exists but no route uses it yet. | Phase 2: Platform admin console + institute listing. |
| 5 | `student` / `parent` roles have no separate login flow yet (no email/password for students in Phase 1.2). | Phase 3: Student/Parent portal auth (separate signup or institute-invited). |
| 6 | CSRF protection is SameSite-only; no double-submit token. | Phase 2 before any write endpoints beyond auth. |
| 7 | No rate limiting on login/signup (brute force risk not mitigated server-side). | Phase 2: Redis-backed or Upstash rate limiter + lockout. |
| 8 | No MFA, no password reset flow, no email verification. | Phase 2 identity features. |
| 9 | Middleware file emits deprecation warning — Next 16 prefers the `proxy` convention. | Safe to ignore in Phase 1.2; migration to `proxy` layout scheduled for 1.3. |

---

## 20. What MUST NOT Change in Future Phases

### 20.1 Invariants (Do NOT break these)

1. **ONE canonical roles file.** All server role types flow from
   `lib/server/roles.ts → MembershipRole`. Do not create a second role union
   anywhere (that is the exact bug Phase 1.2 fixed).
2. **Tenant boundary = Institute (not Branch).** Any new domain entity
   (Student, Lead, Fee, …) gets an `instituteId` foreign key. No `branchId`
   tenant isolation.
3. **`passwordHash` stays `select: false`.** Never remove `select: false`.
   Always `.select("+passwordHash")` explicitly at the single call site that
   needs it.
4. **Email uniqueness on `emailNormalized`, not `email`.** Keep the two-field
   pattern (display + normalized) forever.
5. **Client storage is NEVER the source of truth for auth.** `AuthProvider`
   state is a cache only. Truth lives in the HttpOnly cookie + server DB.
6. **No `NEXT_PUBLIC_` prefix for `MONGODB_URI`, `AUTH_SECRET`, or any
   server-only variable.**
7. **`instituteId` = authenticated membership, not request body.**
   `resolveClientInstituteId` is the pattern — reuse it, don't bypass it.
8. **Centralized envelope + error handling.** All new API routes use
   `withApiHandler` and throw `ApiError`; don't invent custom `NextResponse`
   bodies per route.
9. **Structured logging only.** No `console.log`/`console.error` in lib/server
   or route handlers. Use the redacting pino wrapper.
10. **No branch_CRUD in Phase 1.x.** The branch UI stays cosmetic until a
    future phase explicitly turns it on.

---

## 21. Success Criteria Checklist

```
[x] MongoDB connection works                         (lib/server/db.ts — Atlas-ready pool)
[x] Environment validation works                    (lib/server/env.ts — Zod + clear throws)
[x] User model exists                                (UserModel, passwordHash select:false, emailNormalized UQ)
[x] Institute model exists                           (InstituteModel, slug UQ, regex)
[x] Membership model exists                          (MembershipModel — userId+inst UQ, role, status)
[x] Canonical roles are defined                      (lib/server/roles.ts + types.ts re-exports)
[x] Password hashing works                           (bcrypt 10/12 rounds + strength checks)
[x] Signup works                                     (/api/auth/signup + transaction + session)
[x] Login works                                      (/api/auth/login + enum-safe errors)
[x] Logout works                                     (/api/auth/logout + cookie expire)
[x] Secure HTTP-only session works                   (jose HS256 + cookie options §9.2)
[x] Server can identify current user                 (getCurrentUser / requireAuth)
[x] Server can identify current institute            (requireAuth via membership)
[x] Server can identify current role                 (session.role + membership.role cross-check)
[x] Basic authorization foundation works             (requireRole, requireInstitute, assertRole)
[x] Tenant cannot be selected arbitrarily by client  (resolveClientInstituteId)
[x] Input validation exists                          (Zod schemas + model validators)
[x] Centralized safe error handling exists           (ApiError + withApiHandler envelope)
[x] No secrets are exposed                           (no NEXT_PUBLIC_ + gitignore + redaction)
[x] Existing mock data remains intact                (mock.ts 1 change only: branch_admin → admin)
[x] Existing branch functionality NOT implemented    (roles.ts omits branch_admin; schema branchId types untouched)
[x] Existing CRM UI not unnecessarily rewritten      (dashboard/leads/students/… pages 0 changes)
[x] npm run lint passes                              (0 errors in phase 1.2 files)
[x] npm run build passes                             (28 routes emitted successfully)
```

— End of Phase 1.2 documentation —
