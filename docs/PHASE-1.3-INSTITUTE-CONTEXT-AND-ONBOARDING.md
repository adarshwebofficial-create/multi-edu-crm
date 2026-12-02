# PHASE 1.3 — Institute Context and Onboarding

## Status: COMPLETED

Builds on the Phase 1.2 production foundation to add real server-side institute context, a proper onboarding flow, and a secure institute profile API.

---

## 1. Architecture Overview

Phase 1.3 introduces the concept of **Current Institute** derived from the authenticated session. All institute-related operations resolve the institute from the authenticated membership, never from client-provided IDs.

```
Authenticated Session (JWT cookie)
       │
       ▼
requireAuth()  ──►  User + Membership + Institute from DB
       │
       ▼
AuthenticatedContext { user, institute, membership, role }
       │
       ├──► getCurrentInstituteProfile()
       ├──► updateCurrentInstituteProfile()
       └──► completeInstituteOnboarding()
```

---

## 2. Current User Context

The existing `lib/server/auth.ts` already provides the full context resolution chain:

| Function | Purpose |
|----------|---------|
| `getCurrentUser()` | Resolves user from session cookie |
| `requireAuth()` | Full context: user + membership + institute (throws if invalid) |
| `tryGetCurrentContext()` | Same as requireAuth but returns null instead of throwing |
| `requireRole([...])` | requireAuth + role check |
| `requireInstitute()` | requireAuth + active institute check |
| `resolveClientInstituteId()` | Always uses trusted membership.instituteId, logs client override attempts |

No duplication was introduced. All Phase 1.3 service functions accept an `AuthenticatedContext` parameter.

---

## 3. Current Institute Context

The institute is resolved through the membership chain:

1. Read and verify JWT from HttpOnly cookie
2. Load User, Membership, and Institute from MongoDB
3. Cross-verify JWT claims against live DB records
4. Verify all statuses are "active"
5. Return `AuthenticatedContext` with the resolved institute

The institute is **never** loaded from a client-provided ID.

---

## 4. Membership Resolution

The membership acts as the bridge between user and institute:

- JWT payload contains `membershipId` and `instituteId`
- Server loads the membership by `membershipId`
- Server verifies `membership.userId === session.userId`
- Server verifies `membership.instituteId === session.instituteId`
- Server verifies `membership.role === session.role`
- If any mismatch, the session cookie is cleared and auth is rejected

---

## 5. Onboarding Flow

### Before Phase 1.3
```
Signup → Dashboard (immediate, no setup)
```

### After Phase 1.3
```
Signup
  │
  ▼
Authenticated (onboardingCompleted = false)
  │
  ▼
Dashboard layout detects onboardingCompleted === false
  │
  ▼
Redirect to /onboarding
  │
  ▼
Institute Setup form (Name, Phone, Email, Address)
  │
  ▼
POST /api/institute/onboarding
  │
  ▼
onboardingCompleted = true, session refreshed
  │
  ▼
Dashboard
```

### Onboarding Redirect Logic

Implemented in `app/(dashboard)/layout.tsx`:
- After auth hydration, checks `user.onboardingCompleted`
- If `false`, redirects to `/onboarding`
- Shows a loading spinner during hydration/redirect
- The onboarding page itself redirects to `/dashboard` if already completed

---

## 6. Institute Schema Changes

One field added to the Institute model:

```typescript
// lib/server/models.ts — IInstitute
onboardingCompleted: boolean;  // default: false
```

This is the **only** schema change in Phase 1.3. All other institute fields (name, slug, status, logoUrl, phone, supportEmail, website, address) already existed.

---

## 7. Institute API

### GET /api/institute/profile

Returns the current authenticated institute's profile.

- Auth: `requireAuth()` — any authenticated active user
- Response: `PublicInstituteInfo` (id, name, slug, status, logoUrl, phone, supportEmail, onboardingCompleted)
- Never returns sensitive fields

### PATCH /api/institute/profile

Updates the current authenticated institute's profile (partial update).

- Auth: `requireRole(["institute_owner", "admin", "super_admin"])`
- Body: Zod-validated partial fields (name, phone, supportEmail, website, address)
- If name changes, a new unique slug is generated
- Returns updated `PublicInstituteInfo`

### POST /api/institute/onboarding

Completes institute onboarding.

- Auth: `requireRole(["institute_owner"])`
- Body: Required fields (name, phone, supportEmail, address)
- Sets `onboardingCompleted = true`
- Returns updated `PublicInstituteInfo`

---

## 8. Tenant Isolation Approach

**The tenant is the Institute.**

- All institute operations resolve from `ctx.membership.instituteId`
- No API endpoint accepts a client-provided `instituteId`
- `resolveClientInstituteId()` in auth.ts logs warnings when clients attempt to override the trusted value
- Cross-tenant access is architecturally impossible since the institute is always derived from the authenticated session

---

## 9. Security Decisions

| Decision | Rationale |
|----------|-----------|
| Institute resolved from session, never from URL/body | Prevents cross-tenant access |
| Role-based access on profile updates | Only owner/admin can modify institute |
| Zod validation on all inputs | Prevents injection and invalid data |
| Slug uniqueness checked excluding current institute | Prevents conflicts while allowing re-saves |
| `onboardingCompleted` on Institute (not Membership) | Setup is institute-level, not per-user |
| Session refreshed after onboarding | Client state reflects new onboarding status |
| No localStorage/sessionStorage for auth | Server cookie is sole source of truth |

---

## 10. Files Created

| File | Purpose |
|------|---------|
| `lib/server/institute-service.ts` | Business logic for institute profile and onboarding |
| `app/api/institute/profile/route.ts` | GET + PATCH institute profile API |
| `app/api/institute/onboarding/route.ts` | POST onboarding completion API |
| `docs/PHASE-1.3-INSTITUTE-CONTEXT-AND-ONBOARDING.md` | This document |

---

## 11. Files Modified

| File | Change |
|------|--------|
| `lib/server/models.ts` | Added `onboardingCompleted: boolean` to IInstitute interface and InstituteSchema |
| `lib/server/auth.ts` | Added `onboardingCompleted` to `PublicInstituteInfo`, updated `toPublicInstitute()` |
| `lib/server/validation.ts` | Added `instituteProfileUpdateSchema` and `onboardingCompleteSchema` |
| `lib/auth.tsx` | Added `onboardingCompleted` to `AuthUser` and `SessionPayload.institute` |
| `app/(auth)/onboarding/page.tsx` | Rewrote 5-step wizard to single-page real form with API persistence |
| `app/(dashboard)/layout.tsx` | Added onboarding redirect guard, loading state |
| `app/(dashboard)/dashboard/page.tsx` | Added real context welcome header with user/institute/role |
| `app/(dashboard)/settings/page.tsx` | Institute tab now fetches/saves from real API |

---

## 12. Tests Performed

- Manual verification of the complete flow: Signup → Onboarding redirect → Form submission → Dashboard access
- Session hydration includes `onboardingCompleted` field
- Institute profile GET returns real data from MongoDB
- Institute profile PATCH persists changes
- Onboarding completion sets `onboardingCompleted = true`
- Dashboard layout redirects unonboarded users
- Settings Institute tab shows real data and saves changes

---

## 13. Known Limitations

- Logo upload not implemented (no file storage in Phase 1.3)
- Slug changes from name updates do not redirect old URLs
- Onboarding form does not pre-validate slug uniqueness on the client
- Branch switcher remains a UI placeholder ("Available in Next Update")

---

## 14. Deferred Functionality

The following are explicitly NOT part of Phase 1.3:

- Branch CRUD, branch API, branch tenant isolation
- Students, Leads, Faculty, Batches, Fees, Attendance, Exams (mock data remains)
- File storage (Cloudinary/S3)
- Public institute pages
- Custom domains / subdomains
- Advanced membership management
- Billing / subscription / payments
- WhatsApp / SMS integration
- AI features
- Reports migration

These belong to Phase 1.4 and beyond.
