# PHASE 1 — CODEBASE AUDIT
## Expecto EDU CRM

**Date:** 2026-08-12
**Audit Mode:** Read-only (no files modified)
**Objective:** Deep technical audit of the existing single-tenant demo CRM to prepare for multi-tenant SaaS conversion.

---

# 1. Executive Summary

Expecto EDU CRM is a **frontend-only demo/prototype** coaching institute management system built with Next.js 16, React 19, and TypeScript. There is **no backend, no database, no API routes, no middleware, and no real authentication**. All data is static mock data imported directly into client-side components from `lib/data/mock.ts`.

**Architecture pattern:** Static SPA-style demo. Every page is a client component (`"use client"`) that imports mock arrays and renders them with Framer Motion animations. State is component-local `useState`, with the only cross-component state being the `AuthProvider` React Context that stores a user object in `sessionStorage`.

**Role system:** 7 roles defined in types (`super_admin`, `branch_admin`, `counselor`, `teacher`, `accountant`, `parent`, `student`) but the **actual auth logic in `lib/auth.tsx` only implements 5 roles** (`owner`, `branch_admin`, `counselor`, `teacher`, `accountant`). Note: `owner` in auth.tsx maps to `super_admin` in types.ts — naming is **inconsistent**.

**Branch logic exists but is entirely UI/demo:** The Topbar contains a branch switcher dropdown that changes local state (`selectedBranch`) but no data is actually filtered by branch. All mock data has `branchId: "b1"` hardcoded.

**Multi-tenancy gap:** There is **zero** concept of an institute/tenant. All entity IDs are simple short strings (`u1`, `s1`, `bt1`) scoped to one fictional "Expecto Coaching Institute." Every model will need `instituteId` added.

**Security posture:** DEMO SECURITY ONLY. Hardcoded credentials in source code, authentication state entirely in client storage (`sessionStorage`), no server-side authorization checks, no API layer at all. This is appropriate for a demo but will require complete re-architecting for production.

---

# 2. Project Structure

```
expecto-edu-crm/
├── app/
│   ├── layout.tsx                      # Root layout, wraps everything in AuthProvider
│   ├── page.tsx                        # Root — redirects to /login
│   ├── globals.css                     # Design tokens (CSS variables + Tailwind v4)
│   ├── (auth)/
│   │   ├── login/page.tsx              # Login UI (password + OTP modes)
│   │   └── onboarding/page.tsx         # 5-step setup wizard UI
│   ├── (dashboard)/
│   │   ├── layout.tsx                  # Sidebar + Topbar + MobileBottomNav + CommandPalette
│   │   ├── dashboard/page.tsx          # Bento grid: KPIs, revenue chart, funnel, defaulters, dropout radar, batch seats, upcoming tests
│   │   ├── leads/page.tsx              # Kanban + Table views, drag-drop, pipeline flow bar
│   │   ├── students/page.tsx           # Student list with filters (batch/fee/risk), DiceBear avatars
│   │   ├── students/[id]/page.tsx      # Student detail page
│   │   ├── batches/page.tsx            # Batch grid cards with schedule, faculty, occupancy
│   │   ├── batches/[id]/page.tsx       # Batch detail page
│   │   ├── fees/page.tsx               # Tabs: Overview / Collect Payment / Defaulters / Fee Templates
│   │   ├── attendance/page.tsx         # Batch + date picker, Present/Absent/Late pills, auto-WA toggle
│   │   ├── exams/page.tsx              # Exam list + results table + topper card
│   │   ├── faculty/page.tsx            # Faculty cards with rating, subjects, batches, weekly hours
│   │   ├── communication/page.tsx      # Tabs: Templates / Broadcast / Automation Rules
│   │   ├── reports/page.tsx             # 8 report types (Revenue, Lead ROI, Batch Profit, etc.)
│   │   └── settings/page.tsx           # Tabs: Institute / Branches / Roles & Permissions / Integrations / Billing
│   └── (portal)/
│       ├── layout.tsx                  # Portal nav (top tabs + mobile bottom tabs)
│       └── portal/
│           ├── page.tsx                # Student/Parent overview
│           ├── attendance/page.tsx     # Student attendance view
│           ├── fees/page.tsx           # Student fee view
│           ├── results/page.tsx        # Student results view
│           ├── announcements/page.tsx  # Announcements/notifications
│           └── materials/page.tsx      # Study materials
├── components/
│   ├── shared/
│   │   ├── Sidebar.tsx                 # Left nav: logo + user chip + role-filtered items + collapse toggle + logout + portal link
│   │   ├── Topbar.tsx                  # Search trigger + branch switcher + notifications + user menu
│   │   ├── CommandPalette.tsx          # Cmd/Ctrl+K: nav commands + students + leads + batches search
│   │   └── KpiCard.tsx                 # Count-up animated KPI tiles
│   ├── charts/
│   │   ├── RevenueChart.tsx            # Chart.js revenue line chart
│   │   └── LeadFunnelChart.tsx         # Chart.js funnel bar chart
│   └── ui/
│       ├── button.tsx                  # 4 variants, 3 sizes, loading, icon left/right
│       ├── card.tsx                    # Card primitives
│       ├── input.tsx                   # Labeled input with icon slot
│       └── badge.tsx                   # Badge variants + domain badges (FeeStatus, LeadScore, DropoutRisk)
├── lib/
│   ├── auth.tsx                        # AuthProvider + useAuth hook + DEMO_USERS + ROLE_NAV
│   ├── utils.ts                        # cn(), currency/date formatters, avatar URLs, gender detection, color helpers
│   └── data/
│       ├── types.ts                    # ALL domain types (User, Lead, Student, Batch, Fee, Exam, Faculty, etc.)
│       └── mock.ts                     # ALL static demo data arrays
├── public/
│   ├── images/
│   │   ├── login-bg.webp               # Login page background
│   │   └── logo.png                    # Expecto logo
│   └── svg assets (next.svg, vercel.svg, etc.)
├── .next/                              # Build output (Turbopack — Next 16)
├── package.json
├── tsconfig.json
├── next.config.ts                      # Empty config (no rewrites, no headers)
├── postcss.config.mjs                  # Tailwind v4 via @tailwindcss/postcss
├── eslint.config.mjs                   # ESLint 9 flat config: next/core-web-vitals + next/typescript
├── next-env.d.ts
├── README.md
├── IMPLEMENTATION_CHECKLIST.md
├── DESIGN_SYSTEM_V3.md
└── .gitignore
```

**Notable absences:**
- No `middleware.ts` / `middleware.js`
- No `app/api/` directory — **zero API routes**
- No `hooks/` directory
- No `stores/` directory (Zustand is in package.json but **unused**)
- No `.env.local` or `.env` files
- No `lib/db/` or database connection files
- No auth libs beyond the React Context (no NextAuth, Auth.js, JWT, etc.)
- No validation library (no Zod, Yup — package.json has none, code uses none)

---

# 3. Dependencies

**Source:** [package.json](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/package.json#L1-L50)

## Core Framework

| Library | Version | Usage |
|---------|---------|-------|
| `next` | `^16.2.9` | App Router, Turbopack build. Zero configured features (no rewrites, no headers, no middleware). |
| `react` | `^19.2.4` | All pages are `"use client"`. Heavy useState, useRef, useEffect. |
| `react-dom` | `^19.2.4` | Standard. |
| `typescript` | `^5` | Strict mode (`strict: true`), `moduleResolution: "bundler"`, path alias `@/* → ./*`. |

## Styling

| Library | Version | Usage |
|---------|---------|-------|
| `tailwindcss` | `^4` | Zero-JS-config Tailwind v4. Imported via `@import "tailwindcss"` in globals.css. Design tokens are CSS variables in `:root`, not Tailwind config. |
| `@tailwindcss/postcss` | `^4` | PostCSS plugin for Tailwind v4. |
| `clsx` | `^2.1.1` | Class composition helper. |
| `tailwind-merge` | `^3.6.0` | Dedupe conflicting Tailwind classes. Used with `clsx` in `cn()` utility. |
| `class-variance-authority` | `^0.7.1` | Installed but **UNKNOWN — REQUIRES VERIFICATION** (grep for it in components — not found in button/badge/ui files read). |

## UI Primitives

| Library | Version | Usage |
|---------|---------|-------|
| `@radix-ui/react-avatar` | `^1.2.0` | Installed — usage not verified in files read. |
| `@radix-ui/react-checkbox` | `^1.3.5` | Installed — usage not verified. |
| `@radix-ui/react-dialog` | `^1.1.17` | Installed — likely for modals. |
| `@radix-ui/react-dropdown-menu` | `^2.1.18` | Installed — branch switcher uses custom dropdown, not Radix (custom absolute div). |
| `@radix-ui/react-label` | `^2.1.10` | Installed — Input component uses native `<label>`, not Radix. |
| `@radix-ui/react-popover` | `^1.1.17` | Installed — usage not verified. |
| `@radix-ui/react-progress` | `^1.1.10` | Installed — usage not verified. |
| `@radix-ui/react-scroll-area` | `^1.2.12` | Installed — usage not verified. |
| `@radix-ui/react-select` | `^2.3.1` | Installed — pages use native `<select>` instead. |
| `@radix-ui/react-separator` | `^1.1.10` | Installed — usage not verified. |
| `@radix-ui/react-slot` | `^1.3.0` | Used in Button component for forwardRef pattern. |
| `@radix-ui/react-switch` | `^1.3.1` | Installed — custom switcher divs used instead (e.g., Automation Rules toggle). |
| `@radix-ui/react-tabs` | `^1.1.15` | Installed — pages use custom state+button tabs instead. |
| `@radix-ui/react-tooltip` | `^1.2.10` | Installed — usage not verified. |

## Icons

| Library | Version | Usage |
|---------|---------|-------|
| `lucide-react` | `^1.21.0` | **Deprecated version** (current is 0.x/1.x but `^1.21.0` appears new). UNKNOWN — REQUIRES VERIFICATION: Not seen used in any file read; all files use `react-icons/pi` (Phosphor icons). Possibly unused. |
| `react-icons` | `^5.6.0` | **Primary icon library.** Every component imports from `"react-icons/pi"` (Phosphor Regular). Heavy dependency for Sidebar, Topbar, all module pages. |

## Charts & Data Viz

| Library | Version | Usage |
|---------|---------|-------|
| `chart.js` | `^4.5.1` | Chart engine. |
| `react-chartjs-2` | `^5.3.1` | React wrapper. Used in `RevenueChart.tsx` and `LeadFunnelChart.tsx`. |

## State & Navigation

| Library | Version | Usage |
|---------|---------|-------|
| `zustand` | `^5.0.14` | **Installed but unused.** No `stores/` directory, no `create()` calls found. All state is React Context (`AuthProvider`) or local `useState`. |
| `framer-motion` | `^12.40.0` | Page transitions, stagger animations, Kanban drag visual (Leads page: `motion`, `AnimatePresence`, `Reorder`). |
| `cmdk` | `^1.1.1` | Command palette primitive. Used in `CommandPalette.tsx`. |

## Auth / Database / Validation / Security

**None present.**
- No NextAuth / Auth.js
- No JWT / bcrypt / argon libraries
- No MongoDB / Prisma / Drizzle / ORM
- No Zod / Yup / Valibot
- No helmet / csrf / rate-limit

## Dev

| Library | Version | Usage |
|---------|---------|-------|
| `eslint` | `^9` | Flat config with `eslint-config-next` core-web-vitals + typescript presets. |
| `@types/node` | `^20` | Types. |
| `@types/react` | `^19` | Types. |
| `@types/react-dom` | `^19` | Types. |

---

# 4. Routes

## 4.1 Public Routes

| Path | File | Purpose | Protected? | Notes |
|------|------|---------|------------|-------|
| `/login` | [login/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(auth)/login/page.tsx) | Demo login form | No | Explicitly public. Shows all demo creds for click-to-fill. |
| `/onboarding` | [onboarding/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(auth)/onboarding/page.tsx) | 5-step setup wizard UI | No | Purely UI — no form submission, no API call, no state persistence. 5 steps: Institute Basics, Branches, Classes/Streams, First Batch, Invite Team. |
| `/` (root) | [page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/page.tsx) | Redirects to `/login` | No | Server redirect, no auth check. |

## 4.2 Authentication Routes

There are **no real auth routes**:
- No `/api/auth/*` API routes
- No callback / signout / session route
- No middleware-based auth interception

The login page is entirely client-side and calls `useAuth().login()`.

## 4.3 Admin/Dashboard Routes

All inside `(dashboard)` route group. **None are actually protected by server checks.** If you type the URL directly, you see the page but it may crash/hang if `useAuth().user` is null since `ROLE_NAV[user.role]` will throw. Actual protection is accidental JS error behavior + the fact that the Sidebar hides links.

| Path | File | Purpose |
|------|------|---------|
| `/dashboard` | [dashboard/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/dashboard/page.tsx) | Bento grid KPIs, revenue chart, lead funnel, fee defaulters, dropout radar, batch occupancy, upcoming exams. |
| `/leads` | [leads/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/leads/page.tsx) | Lead Kanban + table, drag-drop status, pipeline flow bar, search/filter. |
| `/students` | [students/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/students/page.tsx) | Student list with filters, WhatsApp quick-link, detail link. |
| `/students/[id]` | [students/[id]/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/students/%5Bid%5D/page.tsx) | Student detail view (content not fully read — **UNKNOWN — REQUIRES VERIFICATION**). |
| `/batches` | [batches/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/batches/page.tsx) | Batch cards grid: schedule, faculty, occupancy %, date range. |
| `/batches/[id]` | [batches/[id]/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/batches/%5Bid%5D/page.tsx) | Batch detail view (content not fully read — **UNKNOWN — REQUIRES VERIFICATION**). |
| `/fees` | [fees/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/fees/page.tsx) | Tabs: Overview, Collect Payment, Defaulters, Fee Templates. WhatsApp fee reminder builders. |
| `/attendance` | [attendance/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/attendance/page.tsx) | Batch+date picker, Present/Absent/Late pills, mark-all actions, save button (ephemeral), auto-WA absent alert toggle. |
| `/exams` | [exams/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/exams/page.tsx) | Exam list + results table with rank, topper badge, score bars. Mobile: list/detail toggle. |
| `/faculty` | [faculty/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/faculty/page.tsx) | Faculty cards with rating, subject badges, weekly hours, assigned batches. |
| `/communication` | [communication/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/communication/page.tsx) | Templates tab (list + WhatsApp preview + variables). Automation Rules tab (IF/THEN toggle list). Broadcast tab placeholder. |
| `/reports` | [reports/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/reports/page.tsx) | 8 report types: Revenue, Lead ROI, Batch Profit, Exam Perf, Attendance, Faculty Load, Dropout, Fee Collection. |
| `/settings` | [settings/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/settings/page.tsx) | Tabs: Institute, Branches, Roles & Permissions (detailed role permission matrix UI), Integrations, Billing. |

## 4.4 Student/Parent Portal Routes

Inside `(portal)` route group. **Hardcoded single student identity**: All portal pages use `students[0]` (Aarav Sharma, id=s1) as the "logged-in" student. No actual student/parent login exists. No role in auth.tsx supports `student` or `parent`.

| Path | File | Purpose |
|------|------|---------|
| `/portal` | [portal/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(portal)/portal/page.tsx) | Student overview: 4 KPI tiles (Att/Score/Fees/Notif), batch schedule, recent results. |
| `/portal/attendance` | [portal/attendance/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(portal)/portal/attendance/page.tsx) | **UNKNOWN — REQUIRES VERIFICATION** — content not read. |
| `/portal/fees` | [portal/fees/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(portal)/portal/fees/page.tsx) | **UNKNOWN — REQUIRES VERIFICATION** |
| `/portal/results` | [portal/results/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(portal)/portal/results/page.tsx) | **UNKNOWN — REQUIRES VERIFICATION** |
| `/portal/announcements` | [portal/announcements/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(portal)/portal/announcements/page.tsx) | **UNKNOWN — REQUIRES VERIFICATION** |
| `/portal/materials` | [portal/materials/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(portal)/portal/materials/page.tsx) | **UNKNOWN — REQUIRES VERIFICATION** |

## 4.5 Other Protected Routes

**NONE.** No middleware, no route guards, no `getServerSideProps` or server components with auth checks.

---

# 5. Authentication

**Source:** [lib/auth.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/lib/auth.tsx#L1-L82)

## 5.1 Precise Answers

**1. How is a user currently authenticated?**
Client-side only. On login form submit, the client calls `useAuth().login(email, password)`, which performs an in-memory array scan of `DEMO_USERS` for a matching email+password pair. If found, the user object (minus password) is put into React state AND serialized to `sessionStorage`.

**2. Where is authentication state stored?**
- Primary: React `useState` in `AuthProvider` component (memory).
- Persistence: `sessionStorage.getItem("expecto_user")` (stringified JSON). Restored on first mount via `useEffect`.
- **No cookies.**
- **No HttpOnly secure cookies.**
- **No JWT / tokens.**

**3. What is trusted by the frontend?**
The entire auth state. Any user who can:
- Open DevTools → Application → Session Storage
- Set `expecto_user` to `{"name":"X","email":"x","role":"owner","roleLabel":"Owner","initials":"XX"}`
...will be treated as a logged-in Owner on next page load. The `ROLE_NAV` object is exported from the same file so any role is trivially spoofable.

**4. What is trusted by the backend/server?**
**There is no backend/server trust.** Zero server components in auth paths. Zero API routes. Zero middleware. `next.config.ts` is empty — no headers, rewrites, or security configuration.

**5. Does a real backend authentication system currently exist?**
**NO.** This is a demo UI with hardcoded in-memory credential matching.

**6. Are passwords handled anywhere?**
Yes. They are:
- **Hardcoded in plaintext** in `DEMO_USERS` array in [auth.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/lib/auth.tsx#L21-L27): all 5 accounts have password `demo1234`.
- **Rendered as plaintext on the login page** in click-to-fill demo account cards: [login/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(auth)/login/page.tsx#L10-L16) — passwords shown alongside each email.
- Plaintext comparison in `login()` function: `u.password === password`.
- **No hashing, no salting, no transport security (no HTTPS enforcement in config).**

**7. Are sessions/tokens used?**
No. The "session" is literally `sessionStorage["expecto_user"]` = JSON blob. No tokens, no expiry, no refresh, no server session ID, no signature.

**8. Are there security weaknesses?**
**EVERYTHING listed in Section 11 (Security Audit).** Summary: client-controlled auth, plaintext credentials, no server checks, no IDOR protection, no data isolation. Appropriate for a demo; catastrophic for production.

---

# 6. RBAC

## 6.1 Where roles are defined

**Dual definitions (INCONSISTENT naming):**

| Location | Type name | Values defined |
|----------|-----------|----------------|
| [types.ts](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/lib/data/types.ts#L5-L12) | `UserRole` (exported union) | `"super_admin"`, `"branch_admin"`, `"counselor"`, `"teacher"`, `"accountant"`, `"parent"`, `"student"` (7 roles) |
| [auth.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/lib/auth.tsx#L4-L4) | `UserRole` (local type, SHADOWS types.ts) | `"owner"`, `"branch_admin"`, `"counselor"`, `"teacher"`, `"accountant"` (5 roles) |
| [auth.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/lib/auth.tsx#L30-L36) | `ROLE_NAV` | Role → route access map for the 5 auth.tsx roles only |
| [settings/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/settings/page.tsx#L15-L141) | `ROLES`, `ROLE_CONFIGS` | 5 roles (Owner, Branch Admin, Counselor, Teacher, Accountant) with per-module view/edit/delete access matrix |
| [mock.ts](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/lib/data/mock.ts#L19-L27) | `users[].role` | Uses types.ts values: `super_admin`, `branch_admin`, `counselor`, `teacher`, `accountant` (no owner) |

**CRITICAL INCONSISTENCY:** `User` in mock.ts has role `"super_admin"`, but the `ROLE_NAV` lookup in Sidebar uses `user.role` as key — since ROLE_NAV has key `"owner"` (not `"super_admin"`), this will fail. However, the `DEMO_USERS` in auth.tsx use role `"owner"` and that's what gets stored as `AuthUser`. **There are effectively two parallel User role systems that never meet.**

## 6.2 Where roles are checked

### Check 1 — Sidebar navigation filter
**File:** [Sidebar.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/components/shared/Sidebar.tsx#L47-L49)
```typescript
const allowedHrefs = user ? ROLE_NAV[user.role] : ROLE_NAV["owner"];
const navItems = ALL_NAV_ITEMS.filter((item) => allowedHrefs.includes(item.href));
```
Falls back to full Owner nav if user is null.

### Check 2 — Sidebar portal link visibility
**File:** [Sidebar.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/components/shared/Sidebar.tsx#L136-L137)
```tsx
{(!user || user.role === "owner" || user.role === "branch_admin") && !collapsed && (
  // Portal link
)}
```
Owner/Branch Admin only.

### Check 3 — Settings page per-role module permissions
**File:** [settings/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/settings/page.tsx#L64-L141)

`ROLE_CONFIGS` array defines per-role per-module `{view, edit, delete}` access. Used for **UI display only** (the permission matrix renderer). **No enforcement — clicking "Edit" or "Delete" buttons elsewhere in the app does not check this matrix.**

## 6.3 Role → Access Summary (based on ROLE_NAV)

| Role | Routes accessible |
|------|------------------|
| **owner** (auth.tsx) | ALL 11: dashboard, leads, students, batches, fees, attendance, exams, faculty, communication, reports, settings |
| **branch_admin** (auth.tsx) | Same 11 as owner (full access per ROLE_NAV) |
| **counselor** (auth.tsx) | dashboard, leads, students (3 routes) |
| **teacher** (auth.tsx) | dashboard, students, batches, attendance, exams (5 routes) |
| **accountant** (auth.tsx) | dashboard, fees, reports (3 routes) |
| **parent** / **student** (types.ts only) | NO ROLE_NAV ENTRIES — would cause crash if used. Portal pages hardcode students[0], no role-based access. |

## 6.4 API/server-side authorization exists?
**NO.**

## 6.5 Authorization is frontend-only?
**100% frontend-only.** Every role check is JS filtering. You can type any URL directly and the page loads. No server gating.

---

# 7. Data Models

**Source:** [lib/data/types.ts](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/lib/data/types.ts#L1-L281)

## 7.1 Branch

| Field | Type | Notes | Tenant impact |
|-------|------|-------|---------------|
| `id` | `string` | b1, b2, b3 in mock | Will need `instituteId` |
| `name` | `string` | Koramangala, Jayanagar, etc. | OK |
| `city` | `string` | | OK |
| `address` | `string` | | OK |
| `phone` | `string` | | OK |
| `headCount` | `number` | Computed/denormalized in mock | Will need recomputation or aggregation |

## 7.2 User

| Field | Type | Notes | Tenant impact |
|-------|------|-------|---------------|
| `id` | `string` | u1–u7 | Institute-scoped: add `instituteId` |
| `name` | `string` | | OK |
| `email` | `string` | rajeev@expecto.online etc. | Unique per platform? Needs cross-institute email policy. |
| `phone` | `string` | | OK |
| `role` | `UserRole` | See RBAC section for inconsistency | |
| `branchId` | `string` | All "b1" in mock | Add `instituteId`; branchId becomes institute-scoped |
| `avatarInitials` | `string` | | OK |
| `joinedAt` | `string` (ISO date) | | OK |
| **MISSING** | | | `password` (not in types.ts), `instituteId` (future) |

## 7.3 Lead

| Field | Type | Notes | Tenant impact |
|-------|------|-------|---------------|
| `id` | `string` | l1–l10 | Add `instituteId` |
| `name` | `string` | | OK |
| `phone` | `string` | | OK |
| `parentPhone` | `string` | | OK |
| `email?` | `string` (optional) | | OK |
| `interestedStream` | `Stream` | Enum-like union | OK |
| `board` | `Board` | CBSE/ICSE/State | OK |
| `currentClass` | `string` | Freeform | OK |
| `source` | `LeadSource` | 7 sources | OK |
| `score` | `LeadScore` | hot/warm/cold | OK |
| `status` | `LeadStatus` | 7-stage pipeline | OK |
| `assignedCounselorId` | `string` | → User.id | Counselor id is not globally unique without tenant scope |
| `daysInStage` | `number` | Computed in mock | OK |
| `createdAt` | `string` | | OK |
| `lastContactedAt` | `string` | | OK |
| `notes` | `string` | | OK |
| `branchId` | `string` | All "b1" | Add `instituteId` |

## 7.4 Batch

| Field | Type | Notes | Tenant impact |
|-------|------|-------|---------------|
| `id` | `string` | bt1–bt6 | Add `instituteId` |
| `name` | `string` | | OK |
| `stream` | `Stream` | | OK |
| `board` | `Board` | | OK |
| `subjects` | `string[]` | | OK |
| `facultyIds` | `string[]` | → Faculty.id[] | Faculty ids need scope |
| `schedule` | `BatchSchedule[]` | {day, startTime, endTime, subject} | OK |
| `capacity` | `number` | | OK |
| `enrolled` | `number` | Denormalized count | OK (or compute from students) |
| `startDate` / `endDate` | `string` | | OK |
| `feeTemplateId` | `string` | → FeeTemplate.id | Template ids need scope |
| `branchId` | `string` | All "b1" | Add `instituteId` |
| `status` | `"active" \| "upcoming" \| "completed"` | | OK |

## 7.5 Student

| Field | Type | Notes | Tenant impact |
|-------|------|-------|---------------|
| `id` | `string` | s1–s12 | Add `instituteId` |
| `rollNumber` | `string` | EXP-2024-001 pattern | Roll number format must be per-institute |
| `name` | `string` | | OK |
| `phone` | `string` | | OK |
| `email?` | `string` | | OK |
| `parentName` | `string` | | OK |
| `parentPhone` | `string` | | OK |
| `address` | `string` | | OK |
| `batchId` | `string` | → Batch.id | Needs scope |
| `stream` | `Stream` | | OK |
| `board` | `Board` | | OK |
| `status` | `StudentStatus` | active/inactive/dropped/alumni | OK |
| `feeStatus` | `FeeStatus` | paid/pending/overdue/partial | OK |
| `attendancePercent` | `number` | 0–100, denormalized | OK (or compute) |
| `lastTestScore` | `number` | Denormalized | OK (or compute from results) |
| `scoreTrend` | `"up" \| "down" \| "flat"` | Derived | OK |
| `dropoutRisk` | `"high" \| "medium" \| "low" \| "none"` | Derived | OK |
| `dropoutScore` | `number` | 0–100, derived | OK |
| `admissionDate` | `string` | | OK |
| `branchId` | `string` | All "b1" | Add `instituteId` |
| `avatarInitials` | `string` | | OK |
| `documents` | `StudentDocument[]` | {id, type, name, uploadedAt} | Files will need storage + institute scoping |

## 7.6 FeeTemplate

| Field | Type | Tenant impact |
|-------|------|---------------|
| `id`, `name`, `totalAmount` | | Add `instituteId` |
| `installments` | `FeeInstallment[]` (number, amount, dueDate, label) | OK |
| `discountRules` | `DiscountRule[]` (type, label, discountType, value) | OK |
| `branchId` | `string` | Add `instituteId` |

## 7.7 StudentFee

| Field | Type | Tenant impact |
|-------|------|---------------|
| `id` | | Add `instituteId` |
| `studentId` | → Student.id | Cross-reference: needs scope |
| `templateId` | → FeeTemplate.id | Cross-reference: needs scope |
| `installments` | `StudentFeeInstallment[]` (number, label, amount, dueDate, paidDate?, status, receiptNumber?, paymentMode?) | OK |
| `totalAmount`, `paidAmount`, `pendingAmount` | `number` | Denormalized OK |
| `branchId` | `string` | Add `instituteId` |

## 7.8 AttendanceRecord

| Field | Type | Tenant impact |
|-------|------|---------------|
| `id`, `studentId`, `batchId`, `date`, `status`, `markedById` | | All entity IDs need tenant scope. Add `instituteId`. |

## 7.9 Exam

| Field | Type | Tenant impact |
|-------|------|---------------|
| `id`, `name`, `batchId`, `subjects`, `date`, `maxMarks`, `weightage`, `chaptersCovers`, `branchId` | | Add `instituteId` to Exam. |

## 7.10 ExamResult

| Field | Type | Tenant impact |
|-------|------|---------------|
| `id`, `examId`, `studentId`, `marksObtained`, `rank`, `percentile` | | Note: no `branchId`. Add `instituteId`. |

## 7.11 Faculty

| Field | Type | Tenant impact |
|-------|------|---------------|
| `id`, `name`, `phone`, `email`, `subjects`, `batchIds[]`, `weeklyHours`, `joinedAt`, `branchId`, `avatarInitials`, `rating` | | Add `instituteId`. Note: Faculty ids (f1–f4) are separate from User ids (u1–u7) — Dr. Mohan appears as both u5 and f1 with same name/email. This may be intentional separate records or will need to be linked to User records. |

## 7.12 CommunicationTemplate

| Field | Notes | Tenant impact |
|-------|-------|---------------|
| `id`, `name`, `category`, `channel`, `body`, `variables[]` | No `branchId` here! | Add `instituteId`. |

## 7.13 Notification

| Field | Notes | Tenant impact |
|-------|-------|---------------|
| `id`, `title`, `body`, `type`, `read`, `createdAt` | No branchId, no userId, no instituteId | Add: `userId`, `instituteId`, audience filter |

## 7.14 KpiMetric / FeeDefaulter

Dashboard-only view types. KpiMetric has `link` field (URL). FeeDefaulter has `studentId` reference. Neither needs DB storage as-is.

## 7.15 Summary: Entities that will need `instituteId`

EVERY domain entity:
- Branch, User, Lead, Student, Batch, Faculty, FeeTemplate, StudentFee, AttendanceRecord, Exam, ExamResult, CommunicationTemplate, Notification, StudentDocument

## 7.16 Branch assumptions today

13 of 13 typed entities have `branchId` (exceptions: `ExamResult`, `CommunicationTemplate`, `Notification`, dashboard types). In mock data, ALL values are `"b1"` (Koramangala) — no data actually spans branches. Branch field is a **future-proofing skeleton only**, not an active feature.

---

# 8. Mock Data

**Source:** [lib/data/mock.ts](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/lib/data/mock.ts#L1-L166)

## 8.1 Entities

| Entity | Count | ID range | Branch scope |
|--------|-------|----------|-------------|
| `branches` | 3 | b1–b3 | b1=Koramangala, b2=Jayanagar, b3=Malleshwaram. All Bengaluru. |
| `users` | 7 | u1–u7 | ALL branchId=b1 |
| `faculty` | 4 | f1–f4 | ALL branchId=b1 |
| `batches` | 6 | bt1–bt6 | ALL branchId=b1 |
| `leads` | 10 | l1–l10 | ALL branchId=b1 |
| `students` | 12 | s1–s12 | ALL branchId=b1 |
| `feeTemplates` | 4 | ft1–ft4 | ALL branchId=b1 |
| `studentFees` | 4 | sf1, sf2, sf3, sf6 | ALL branchId=b1 (only 4 of 12 students have fee records) |
| `feeDefaulters` | 5 | (no id field) | Derived |
| `exams` | 4 | e1–e4 | ALL branchId=b1 |
| `examResults` | 7 | er1–er7 | No branchId |
| `communicationTemplates` | 4 | ct1–ct4 | No branchId |
| `notifications` | 5 | n1–n5 | No branchId/userId |
| `revenueChartData` | 6 months | | No id |
| `leadFunnelData` | 5 stages | | No id |
| `attendanceTrendData` | 4 weeks × 4 batches | | No id |
| `scoreDistributionData` | 5 bins | | No id |

## 8.2 Relationships

- users[0] u1 (Rajeev, super_admin) ↔ auth.tsx DEMO_USERS[0] "owner" → **role mismatch**
- users[4] u5 Dr. Mohan Pillai (teacher) ↔ faculty[0] f1 same person → **duplicate ID systems**
- faculty[].batchIds ↔ batches[].id (many-to-many)
- batches[].facultyIds ↔ faculty[].id (inverse of above, duplicate relationship tracking)
- students[].batchId → batches[].id (many-to-one)
- leads[].assignedCounselorId → users[].id (many counselors have leads assigned)
- feeTemplates[].id → batches[].feeTemplateId
- studentFees[].studentId → students[].id AND templateId → feeTemplates[].id
- exams[].batchId → batches[].id
- examResults[].examId → exams[].id AND studentId → students[].id

## 8.3 Hardcoded assumptions

| Item | Assumption |
|------|-----------|
| Currency | All amounts ₹ (INR). `utils.ts` formatters hardcode INR. |
| Institute | Always "Expecto Coaching Institute". Hardcoded name in WhatsApp message builders in [fees/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/fees/page.tsx#L29-L129). |
| Phone country | All phones Indian format + 91 prefix. `wa.me/91{phone}` in links. |
| Contact | Institute phone "080-41234567" in WhatsApp messages. |
| Streams/Board | 9 streams (types.ts Stream) + 3 boards — all defined in mock data. Onboarding step 3 lets you pick, but no save. |
| Dates | All activity dated ~Nov 2024 (dashboard header filter: `new Date("2024-11-10")`). |
| Institute branding | Dashboard subheader: "Koramangala Branch". |

## 8.4 What can be migrated to MongoDB later

**All entity arrays can be directly seeded** (after adding `instituteId`, normalizing role names, removing duplicate User/Faculty, adding password hashes):

- `branches`, `users`, `faculty`, `batches`, `leads`, `students`, `feeTemplates`, `studentFees`, `exams`, `examResults`, `communicationTemplates`, `notifications`

Chart/funnel/trend/score-distribution data should be **computed** in production (not stored as static objects). FeeDefaulters is a derived view.

---

# 9. Existing Branch Logic

## 9.1 Where branch logic exists

### Component: Topbar — Branch Switcher
**File:** [Topbar.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/components/shared/Topbar.tsx#L21-L23, L75-L117)
```typescript
const [selectedBranch, setSelectedBranch] = useState(branches[0]);
```
Dropdown renders all 3 branches from mock.ts. Changes `selectedBranch` state locally. **Does NOTHING else.** No callback, no prop pass, no data re-querying.

### Dashboard page: hardcoded branch in subheader
**File:** [dashboard/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/dashboard/page.tsx#L36)
```typescript
"Koramangala Branch · {date}"
```
Hardcoded string, doesn't even read from Topbar state.

### Data layer: types.ts branchId field
Every entity type (except ExamResult, CommunicationTemplate, Notification, dashboard view types) has `branchId: string`. **Not used anywhere for filtering.**

### Data layer: mock.ts branchId values
All = `"b1"` except the 3 branch entities themselves (b1–b3).

### Settings page — "Branches" tab
**File:** [settings/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/settings/page.tsx#L13)
```typescript
const TABS = ["Institute", "Branches", "Roles & Permissions", "Integrations", "Billing"];
```
Branches tab exists in tab bar. **Tab content not read — UNKNOWN — REQUIRES VERIFICATION.**

### Onboarding step 2 — Branches
**File:** [onboarding/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(auth)/onboarding/page.tsx#L11, L99-L110)
Step "Branches" renders an input form for "Branch 1" (name, address) + "Add Another Branch" button. No persistence.

### Sidebar user chip + user data
**No branch visibility logic** — user has `branchId` in types but it's never displayed or used in permission checks.

## 9.2 Does branch logic affect actual data flow?

**NO.** The branch switcher is a **purely cosmetic UI component** that changes a single `useState` variable inside Topbar with zero consumers. All pages import `from "@/lib/data/mock"` directly and render the full (all-b1) dataset regardless of any branch selection.

## 9.3 Files/components that depend on branch state

| File | Depends on actual branch logic? |
|------|--------------------------------|
| Topbar.tsx | `selectedBranch` state is local UI only; dropdown label only |
| **All module pages** | ❌ Import mock data directly, no branch filtering |
| types.ts | Branch type exists, branchId field on types — no runtime use |
| mock.ts | 3 branch records, all data branchId=b1 — no runtime filtering |

**Conclusion:** Safe to treat branch logic as a scaffold/placeholder for future. Zero data-flow dependency today. Exactly aligns with product decision ("not implementing branches in current version").

---

# 10. Module Audit

## 10.1 Dashboard

| Item | Detail |
|------|--------|
| Route | `/dashboard` |
| Main components | `KpiCard` × 4, `RevenueChart`, `LeadFunnelChart`, plus inline bento sections: FeeDefaulters, DropoutRadar, BatchSeats, UpcomingExams |
| Data source | Imported directly from `mock.ts`: `students`, `feeDefaulters`, `batches`, `exams`, `revenueChartData`, `leadFunnelData` |
| Mock dependency | 100% mock. Kpi values (197, 73, 48, 84) are **hardcoded literals**, not computed. |
| Role restrictions | All roles include `/dashboard` in ROLE_NAV. |
| Important deps | Framer Motion stagger, react-chartjs-2 |
| Backend complexity later | **HIGH.** Every KPI + chart needs aggregation queries. Revenue by month, lead funnel counts, dropout risk algorithm, batch occupancy, upcoming exams per branch. |

## 10.2 Leads

| Item | Detail |
|------|--------|
| Route | `/leads` |
| Main components | Kanban columns (Framer Motion Reorder), Pipeline Flow Bar (inline SVG arrows), Table view (partial), search/filter bar |
| Data source | `initialLeads` from mock.ts → local state `leadData` for drag-drop status changes |
| Mock dependency | Status changes to leads are **ephemeral in useState** only — resets on reload. |
| Role restrictions | owner, branch_admin, counselor |
| Important deps | Framer Motion `Reorder`, `AnimatePresence` |
| Backend complexity later | **HIGH.** Drag-drop → PATCH status + timestamps. Counselor assignment + audit log. Source attribution. Search across fields. Filters. |

## 10.3 Students

| Item | Detail |
|------|--------|
| Route | `/students`, `/students/[id]` |
| Main components | Table (filters: search/batch/fee/risk), DiceBear avatars, WhatsApp quicklinks. Detail page: UNKNOWN — REQUIRES VERIFICATION. |
| Data source | `students`, `batches` from mock.ts. Local filter state only. |
| Mock dependency | 12 students, all b1. |
| Role restrictions | owner, branch_admin, counselor, teacher, accountant |
| Important deps | `getAvatarUrl()` → DiceBear external API call (privacy/performance note) |
| Backend complexity later | **HIGH.** Student detail sub-tabs: fee history, attendance records, exam results, documents, dropout score algorithm. |

## 10.4 Batches

| Item | Detail |
|------|--------|
| Route | `/batches`, `/batches/[id]` |
| Main components | Card grid, occupancy progress bars, faculty pills, schedule display. Detail: UNKNOWN. |
| Data source | `batches`, `faculty` from mock.ts |
| Mock dependency | 6 batches, all b1. |
| Role restrictions | owner, branch_admin, teacher |
| Backend complexity later | **MEDIUM-HIGH.** Batch roster, attendance by date, schedule CRUD, faculty assignment. |

## 10.5 Fees

| Item | Detail |
|------|--------|
| Route | `/fees` |
| Main components | Tabs (Overview/Collect/Defaulters/Templates). WhatsApp message builder functions: `buildOverviewMessage`, `buildDefaulterMessage`. |
| Data source | `students`, `studentFees`, `feeDefaulters`, `batches`, `feeTemplates` |
| Mock dependency | Only 4 of 12 students have fee data. Totals computed from studentFees array. |
| Role restrictions | owner, branch_admin, accountant |
| Important deps | WhatsApp deep links with encoded message bodies |
| Backend complexity later | **VERY HIGH.** Payment gateway integration, receipt generation (PDF), installment tracking, audit logs, reconciliation, discount application logic, late fees, partial payments. |

## 10.6 Attendance

| Item | Detail |
|------|--------|
| Route | `/attendance` |
| Main components | Batch+date selectors, status pills (Present/Absent/Late), mark-all buttons, auto-WA absent toggle, progress bar. |
| Data source | `students`, `batches` from mock.ts. Local `attendance: Record<string, AttStatus>` state. |
| Mock dependency | `handleSave()` sets `saved=true` for 2.5s — no persistence. |
| Role restrictions | owner, branch_admin, teacher |
| Backend complexity later | **HIGH.** Unique per-student-per-date records, bulk APIs, late-arrival tracking, auto-absent alerts via WA/SMS, history reports. |

## 10.7 Exams

| Item | Detail |
|------|--------|
| Route | `/exams` |
| Main components | Exam list sidebar, Result table with rank colors, percentile, score bars, topper card. |
| Data source | `exams`, `examResults`, `students`, `batches` |
| Mock dependency | 4 exams, only 7 result rows (partial). Avg/top/percentile computed client-side. |
| Role restrictions | owner, branch_admin, teacher |
| Backend complexity later | **HIGH.** Exam creation, bulk result import (CSV), rank recalc on insert, result publishing workflow, student portal publication. |

## 10.8 Faculty

| Item | Detail |
|------|--------|
| Route | `/faculty` |
| Main components | Card grid with ratings, subject badges, weekly hours, assigned batch list. |
| Data source | `faculty`, `batches` from mock.ts |
| Mock dependency | 4 faculty members. DiceBear avatars. |
| Role restrictions | owner, branch_admin |
| Backend complexity later | **MEDIUM.** Faculty scheduling, salary tracking (out of scope?), user linking (User vs Faculty dedup). |

## 10.9 Communication

| Item | Detail |
|------|--------|
| Route | `/communication` |
| Main components | Template list + WhatsApp chat preview + variables display. Automation Rules (IF/THEN switch list). Broadcast: placeholder UI. |
| Data source | `communicationTemplates` from mock.ts. Rules (4) are inline hardcoded array in the component. |
| Mock dependency | 4 templates. |
| Role restrictions | owner, branch_admin |
| Backend complexity later | **VERY HIGH.** WhatsApp Business Platform API integration, template approval WABA flows, SMS gateway, audience segmentation, delivery status, rule engine with triggers. |

## 10.10 Reports

| Item | Detail |
|------|--------|
| Route | `/reports` |
| Main components | Report card grid + inline report views: `RevenueReport()`, `LeadROIReport()`, `BatchProfitReport()`, plus 5 others not fully read. |
| Data source | All mock entities cross-filtered in JS. Revenue uses `revenueChartData`. |
| Mock dependency | Reports compute in-browser from mock arrays. |
| Role restrictions | owner, branch_admin, accountant |
| Backend complexity later | **VERY HIGH.** Aggregation pipelines (by month/source/batch/faculty/term). Export (PDF/XLSX). Date range filters. Permission-aware data. |

## 10.11 Settings

| Item | Detail |
|------|--------|
| Route | `/settings` |
| Main components | 5 tabs. Roles & Permissions: 5 ROLE_CONFIGS × 11 modules grid with AccessPill (view/edit/delete). Branches tab: content UNKNOWN. |
| Data source | `branches` from mock.ts. Roles data is `ROLE_CONFIGS` inline constant. |
| Mock dependency | All display UI, no save handlers. |
| Role restrictions | owner, branch_admin (Settings page listed in ROLE_NAV for both) |
| Backend complexity later | **HIGH.** Role CRUD with permission matrix, institute branding/logo, integrations config (WhatsApp, SMS, payment), billing/subscription (SaaS tier mgmt). |

## 10.12 Portal (Student/Parent)

| Item | Detail |
|------|--------|
| Route | `/portal`, `/portal/attendance`, `/portal/fees`, `/portal/results`, `/portal/announcements`, `/portal/materials` |
| Main components | Student identity card hardcoded "AS" + "Aarav Sharma" in Portal layout. Overview page: 4 KPI cards, batch schedule, recent results. 4 other pages content UNKNOWN. |
| Data source | Portal pages use `students[0]` (s1) + related records. No auth needed to access /portal — no role gating. |
| Mock dependency | 100% mock, hardcoded single-student identity. |
| Role restrictions | NONE — no check. "Student" and "parent" roles don't exist in auth ROLE_NAV. |
| Backend complexity later | **HIGH.** Actual student/parent auth (separate login flow), per-student data scoping, study material file storage (S3/GCS) with signed URLs. |

---

# 11. Multi-Tenancy Readiness

Target hierarchy: Platform → Institute/Tenant → Users → Students/Leads/etc.

## 11.1 Models needing `instituteId`

**All 13 domain entities:**
- Branch, User, Lead, Student, Batch, Faculty, FeeTemplate, StudentFee, AttendanceRecord, Exam, ExamResult, CommunicationTemplate, Notification

Add also to sub-entities with IDs:
- StudentDocument

## 11.2 Models that should NOT have `instituteId`

None. Every record is institute-owned in SaaS model. Even "Platform-level" things like communication templates should be per-institute (templates are custom). If there is ever a Platform Admin role, those records live separately.

## 11.3 Current queries that will need tenant filtering

**EVERY single module page** — every one currently does:
```tsx
import { students, batches, ... } from "@/lib/data/mock";
```
→ Must become server-side `findMany({ where: { instituteId: currentUser.instituteId } })`

Specific filter patterns visible today:
- Dashboard: `students.filter(dropoutRisk)`, `exams.filter(date > today)`, `batches` all
- Leads: `leads.filter(searchMatch)`
- Students: `students.filter(batch/fee/risk/search)`
- Fees: `studentFees.reduce(sum)` cross-tab
- Attendance: `students.filter(batchId === selected)`
- Exams: `examResults.filter(examId)`
- Reports: every report function aggregates mock arrays with no scope

## 11.4 Components assuming one global dataset

All of them:
- [CommandPalette.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/components/shared/CommandPalette.tsx#L78-L100) — slices `students.slice(0,20)` across all institutes.
- Topbar — Notifications, branch switcher assume global.
- Every module page — imports mock directly, no scope parameter.

## 11.5 Potential tenant-isolation risks

1. **ID collisions**: All entity IDs are tiny globals (`s1`, `bt1`, `u1`). Without instituteId prefix or UUID, cross-tenant lookups are trivial bugs/attacks.
2. **URL `/students/[id]` IDOR**: Anyone can change URL to access another tenant's student. No server-side authorization.
3. **Cross-institute email collision**: User model has no uniqueness guarantee — `rajeev@expecto.online` exists today as demo. Need to allow same email across different tenants OR enforce global uniqueness with `+institute` pattern.
4. **Phone/WhatsApp number overlap**: Fine per tenant, but communication templates & fee reminders must scope to tenant.
5. **Hardcoded "Expecto Coaching Institute"** in WhatsApp builders — branding must come from tenant config.
6. **Hardcoded institute phone "080-41234567"** in WhatsApp messages.
7. **Roll number format** `EXP-2024-001` — prefix should be per institute, not EXP-.
8. **Fees page**: `buildOverviewMessage`, `buildDefaulterMessage` hardcode institute name. Move to tenant settings.
9. **Portal branding**: Logo, colors, institute name — all hardcoded "Expecto".
10. **Stream/Board enums**: Currently global unions. Per-institute they might enable/disable streams (Onboarding step 3 picks streams).

---

# 12. Security Audit

## CRITICAL

| # | Issue | Location |
|---|-------|----------|
| 1 | **Hardcoded credentials in source.** All 5 demo emails + password `demo1234` committed in plaintext. | [auth.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/lib/auth.tsx#L21-L27), [login/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(auth)/login/page.tsx#L10-L16) |
| 2 | **Client-only authentication.** Session state = sessionStorage JSON. Spoof any role by editing `sessionStorage.expecto_user`. | [auth.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/lib/auth.tsx#L42-L75) |
| 3 | **No server-side gating at all.** No middleware, no API layer, no route guards. Type URL → page loads. Every data record accessible. | All routes, empty [next.config.ts](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/next.config.ts) |
| 4 | **IDOR everywhere.** `/students/[id]`, `/batches/[id]` — no ownership check. | All detail routes |

## HIGH

| # | Issue | Location |
|---|-------|----------|
| 5 | **Authorization = client-side JS filter.** Sidebar.tsx `.filter()` shows/hides nav links but nothing enforces it. | [Sidebar.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/components/shared/Sidebar.tsx#L47-L49) |
| 6 | **No input validation anywhere.** Forms (onboarding, login OTP, student create, etc.) have zero validation libraries or checks. No Zod, no server validate. | All forms |
| 7 | **Student/Faculty phone numbers & emails sent to DiceBear 3rd party.** `getAvatarUrl()` calls external API with full name as seed on every render. PII leak to 3rd party. | [utils.ts](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/lib/utils.ts#L157-L163) + Students/Faculty pages |
| 8 | **No CSRF, no rate limit, no brute-force protection.** N/A yet because no real API, but login() will need it. | Future API surface |
| 9 | **Role system inconsistent.** `super_admin` in types, `owner` in auth. Student/parent roles have no ROLE_NAV entries → crash on access. | types.ts + auth.tsx mismatch |

## MEDIUM

| # | Issue | Location |
|---|-------|----------|
| 10 | **Role & Permission matrix in Settings is UI-only.** "Can Delete: ✅" is decorative; no enforcement. | [settings/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/settings/page.tsx#L64-L141) |
| 11 | **No environment variables or env.example.** Zero secrets management architecture. | No `.env*` files |
| 12 | **No CSP, no security headers configured.** next.config.ts is blank. | next.config.ts |
| 13 | **Portal pages have zero auth.** Type /portal → Aarav Sharma dashboard without login. Portal layout just links "Sign Out" to /login but that doesn't mean protected. | [portal/layout.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(portal)/layout.tsx#L1-L136) |
| 14 | **OTP login mode does nothing.** `mode === "otp"` → `router.push("/dashboard")` unconditionally — no OTP check. | [login/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(auth)/login/page.tsx#L34) |

## LOW

| # | Issue | Location |
|---|-------|----------|
| 15 | **All modules have non-functional "Add" buttons.** e.g. "Add Lead" button has no handler, no dialog, no API. | Every page header |
| 16 | **Save actions are cosmetic.** Attendance "Save" → setState(saved=true) setTimeout. | [attendance/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(dashboard)/attendance/page.tsx#L93-L96) |
| 17 | **Onboarding wizard purely UI.** No validation, no submission. | [onboarding/page.tsx](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/(auth)/onboarding/page.tsx) |

## INFO

| # | Issue | Location |
|---|-------|----------|
| 18 | **Zustand installed, 0 use.** Unused dependency (adds KB). | package.json |
| 19 | **Lucide-react installed, potentially unused.** All icons are react-icons/pi. | package.json |
| 20 | **Most Radix primitives installed but unused.** Dropdown, Select, Tabs, Switch, Dialog etc. have custom replacements instead. | package.json vs. code |
| 21 | **No logging / monitoring infrastructure.** No Sentry, no Datadog, no server logs framework. | Entire project |

---

# 13. Production Readiness

| Area | Status | Notes |
|------|--------|-------|
| **Error handling** | ❌ None | No error boundaries, no try/catch around data ops (none yet), no global error page observed. No `app/error.tsx`. No `app/not-found.tsx`. |
| **Loading states** | ⚠️ Partial | Button loading spinner exists (`Button.loading`). Login has 600ms fake loading. No skeleton screens for pages/table data. No Suspense boundaries. |
| **Empty states** | ⚠️ Partial | Students table: "No students match your filters." Fees page Broadcast tab has "select audience…" placeholder. Most empty states missing (0 leads, 0 batches, 0 faculty). |
| **Form validation** | ❌ None | No Zod/Yup. HTML5 `required` only on email/password in login. No pattern checks, no phone validation, no email validation. |
| **API error handling** | ❌ N/A | No APIs. Will need full error formatting (Next.js `{error, message, status}` conventions). |
| **Logging** | ❌ None | No client logger, no server logger, no crash reporting. |
| **Environment variables** | ❌ None | No `.env.example`, no env schema, no validation. |
| **Type safety** | ✅ Good foundation | Strict TS enabled. Domain types in types.ts are thorough. No `any` observed in files read. |
| **Accessibility** | ⚠️ Mixed | Focus visible on button. Topbar hamburger has `aria-label`. Missing: form labels on custom selects (uses native `<select>`), branch switcher uses custom div dropdown (no `<select>`, no aria), modals likely missing focus traps. Color contrast unknown. |
| **Responsive behavior** | ✅ Excellent | Dedicated mobile nav (bottom 5-tab bar), Sidebar slide-in, Table→Card mobile transformations (Leads, Exams), viewport `userScalable: false` meta tag. |
| **SEO** | ⚠️ Minimal | Metadata on root layout only. Per-page metadata not observed. All pages `"use client"` — static meta could be added. Admin dashboards are low-SEO priority. |
| **Performance concerns** | ⚠️ Low risk | Small data sizes in mock. Charts re-render no memo observed. DiceBear external HTTP hit per student on render (no cache). No `@next/bundle-analyzer` usage. Turbopack (Next 16) dev-only fast. |
| **Build issues** | UNKNOWN | Not run. `.next/` exists so build succeeded at least once. No build logs. |
| **Lint issues** | UNKNOWN | Not run. ESLint config present (Next 9 flat config). |
| **Duplicated code** | ⚠️ Moderate | Role configs exist 3× (types.ts/auth.tsx/settings.tsx). Tabs pattern re-implemented on every page manually (Leads/Batches no, but Fees/Exams/Comm/Reports/Settings yes — state+buttons). Custom switchers used instead of Radix Switch. |
| **Dead code** | ⚠️ Several | Zustand unused. Lucide-react potentially unused. ~10 Radix packages possibly unused. `discountRules` in FeeTemplate never rendered. User.branchId never read. |

---

# 14. Keep / Modify Later / Rebuild Later

## KEEP (mostly unchanged)

1. **Design system / globals.css CSS tokens** — Professional, complete. [globals.css](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/app/globals.css#L1-L200) — variables only; migrate unchanged.
2. **UI primitive components** — [Button](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/components/ui/button.tsx), [Badge](file:///c:/Users/Adarsh/Desktop/agency/multi-edu-crm/expecto-edu-crm/components/ui/badge.tsx), Card, Input. Minor tweaks (add Radix where custom JS is fragile) but keep API.
3. **`lib/utils.ts` helpers** — cn(), currency formatters, date formatters, relative time, color helpers. Only change: remove/replace DiceBear calls (`getAvatarUrl`, `getGender`) for privacy.
4. **Types in types.ts** — Model field coverage is excellent. Will extend with `instituteId`, timestamps, and password/audit fields but structure stays.
5. **Framer Motion animations / stagger patterns** — Stagger-children bento grid, count-up KPI, Kanban motion — keep for UX quality.
6. **Responsive layouts (Sidebar + Topbar + mobile bottom nav)** — This was clearly well-thought-out. Keep structural patterns.
7. **CommandPalette UX** — Good Cmd+K pattern. Keep UI shell; swap data source to API search.
8. **Portal layout (top tab + mobile bottom tab nav)** — Structure works; only data layer changes.
9. **`RevenueChart` and `LeadFunnelChart` components** — Chart.js integration is clean; just swap static props for fetched data.
10. **`KpiCard.tsx`** — Reusable, well-designed. Keep as-is.

## MODIFY LATER (significant changes but architecture salvageable)

1. **`lib/auth.tsx` — entire auth module** → Keep AuthProvider pattern but replace internals: sessionStorage → HTTP-only cookies with JWT/Session ID, DEMO_USERS → backend User DB fetch, ROLE_NAV → permission API call.
2. **`components/shared/Sidebar.tsx`** → Keep UI; ROLE_NAV fetch from backend per user; route protection middleware-backed.
3. **`components/shared/Topbar.tsx`** → Remove local branch state OR connect to real branch API; Notifications from API.
4. **All 11 dashboard module pages** → Keep JSX / layout; replace `import {x} from mock` with `useSWR`/`useQuery` hooks to API. Filter/search/pagination parameters to backend.
5. **Settings Roles & Permissions panel** → Keep matrix UI; wire to role CRUD API.
6. **Fees page WhatsApp builders** → Keep message templates; move hardcoded "Expecto Coaching Institute" to Institute/Tenant settings.
7. **Onboarding wizard** → Keep 5-step UI; wire to real Institute/Tenant creation + first admin user onboarding API.
8. **Portal sub-pages** → Keep UI; hardcoded `students[0]` → authenticated student ID from session.
9. **mock.ts** → Convert to seed script that populates MongoDB with a Demo Institute (for trial accounts + docs site).
10. **Communication page** → Keep UI; integrate real WhatsApp Business / SMS gateway connectors.

## REBUILD LATER (architecture unsuitable for production — rewrite from scratch but keep UI inspiration)

1. **Entire auth/security layer** — Must be ground-up rebuild: NextAuth/Auth.js, session middleware, route protection, password hashing, email verification, password reset, MFA, rate limit. Session storage 100% server side.
2. **Data access layer** — No data access today. Build: MongoDB + Prisma/Drizzle ORM, per-request instituteId injection via middleware, repo/service layer, NOT direct imports.
3. **API routes layer (`app/api/*`)** — Zero exist. Build full CRUD: `/api/[resource]?instituteId=X` with tRPC or Next.js route handlers + Zod validation + RBAC middleware.
4. **Role & Permission enforcement** — Settings UI is decorative. Build: server-side permission guard (CanCan/CASL-style) that runs on every API handler, not just UI filter.
5. **Student Portal authentication flow** — Currently non-existent (portal is unauthenticated). Needs: separate student login (phone+OTP?), parent linking (one parent → multiple students), invite flows.
6. **Report engine** — Reports currently do `.reduce()` in browser. Real aggregation should be $match/$group MongoDB pipelines or SQL GROUP BY with proper date-range indexes. Keep report UI; rebuild data pipeline.
7. **Fees + payment** — Build: payment gateway, webhook handler, receipt PDF, installment engine, fee calculation, late fee rules. UI is good but backend is zero.
8. **Communication system** — Build: WABA + SMS provider integration, template approval pipeline, async queue (BullMQ), delivery tracking, real automation rule engine (not just UI toggles).
9. **File storage (documents / study materials)** — Student.documents and Portal/Materials need actual storage. S3/GCS + signed URLs + virus scan + CDN.
10. **Audit log / change history** — Nothing exists today. Every CRUD on leads/fees/attendance needs who-did-what-when for institute trust (critical for SaaS).

---

# 15. Recommended Migration Order

**Phase by phase (each phase = shippable):**

**Phase 1.2 — FOUNDATION (highest leverage, lowest risk)**
1. Scaffold `middleware.ts` with route group protection (public/(auth)/(dashboard)/(portal)).
2. Integrate Auth.js (NextAuth) v5 with Credentials provider + proper session model.
3. Set up MongoDB with Prisma/Drizzle schema seeded from types.ts + `instituteId` on all entities.
4. Add env validation (Zod or t3-env) + `.env.example`.
5. Rebuild auth.tsx AuthProvider to use server session (no sessionStorage user JSON).

**Phase 1.3 — INSTITUTE / TENANT CORE**
6. Create first real Institute/Tenant + User (owner) creation via Onboarding submit API.
7. Inject `instituteId` into every DB query via middleware context.
8. Middleware RBAC guard on all `/api/*` routes and dashboard route groups.

**Phase 1.4 — READ MODULES (MVP admin panel works with real data)**
9. Dashboard (KPI + chart aggregation pipelines)
10. Leads list + Filters (read)
11. Students list + Filters (read) + Student detail view
12. Batches list + Batch detail
13. Faculty list

**Phase 1.5 — WRITE MODULES**
14. Leads CRUD + Kanban drag-drop backend
15. Student enrollment CRUD
16. Batches CRUD + faculty assignment
17. Attendance daily marking + save
18. Exams + Results entry

**Phase 1.6 — FINANCIAL**
19. Fee templates CRUD
20. Student fee management + Payment Gateway integration (UAT)
21. Fee collection + Receipt generation
22. Financial Reports

**Phase 1.7 — COMMUNICATIONS**
23. WABA + SMS setup, Templates send
24. Automation rule engine (absent alert, fee reminder)
25. Broadcast (audience segmenting)

**Phase 1.8 — PORTAL**
26. Student/Parent auth flow (separate login)
27. Portal pages with real student-scoped data
28. Study materials file upload (storage bucket)

**Phase 1.9 — REPORTS + SCALE**
29. All 8 report types backend aggregations
30. CSV/PDF exports
31. Cross-institute billing/subscription (SaaS layer)
32. Branch functionality re-activation (if/when approved)

---

# 16. Unknowns / Questions Requiring Verification

1. **Zustand usage** — Installed in package.json. Any stores defined outside `lib/`, `app/`, `components/`? Grep for `create("zustand")`. If unused, remove.
2. **Lucide-react usage** — Potentially unused. Grep for `from "lucide-react"` imports.
3. **Radix UI primitives actual usage** — 15 Radix packages. Which ones are actually imported vs. custom code used (e.g., Radix Select/Tabs/Switch not seen used in read files)?
4. **CVA (class-variance-authority) usage** — Installed. Grep for `cva(` call sites.
5. **`students/[id]/page.tsx` content** — Student detail tab structure, sub-sections.
6. **`batches/[id]/page.tsx` content** — Batch detail view.
7. **Portal sub-pages** (`/attendance`, `/fees`, `/results`, `/announcements`, `/materials`) — Content, data dependencies.
8. **Settings → Branches tab content** — Any branch CRUD UI or empty placeholder.
9. **Fees → "Collect Payment" and "Fee Templates" tabs** — Complexity unknown.
10. **Reports: 5 report views not read** — Attendance Compliance, Exam Performance Trends, Faculty Load, Dropout, Fee Collection reports.
11. **Build + lint passes** — `npm run build` and `npm run lint` execution required to confirm.
12. **Communication page → Broadcast tab** — Remaining content after "Broadcast composer" placeholder line.
13. **Role "owner" vs "super_admin" resolution** — Product decision on canonical name (and whether `parent`/`student` roles remain as types).
14. **Faculty vs User duplication** — Same person (Dr. Mohan) appears in `users[]` (u5, teacher role) AND `faculty[]` (f1). Intentional separation or link via userId? Product call needed.
15. **Branch rollout timing** — Confirmed "NOT implementing in this phase" but branch field is everywhere. Decide: keep fields and ignore, or remove for now (cleaner but re-add later).

---

*End of Phase 1 Audit. All findings based exclusively on code read from the workspace. No files modified.*
