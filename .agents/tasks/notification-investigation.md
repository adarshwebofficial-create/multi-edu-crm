# Notification System Investigation

## Summary (answers first)

1. **No persisted Notification model exists in MongoDB.** `lib/server/models.ts` defines ~24 schemas (User, Institute, Membership, Student, Batch, StudentFee, Announcement, FollowUp, etc.) — none is a Notification.
2. **A GET /api/notifications endpoint exists** (`app/api/notifications/route.ts`) but it is *derived*, not stored: it runs live `countDocuments` queries (fee defaulters, overdue follow-ups, upcoming exams, announcements < 24h, leads today) per request.
3. **Notification creation logic does not exist.** The bell is a live-computed dashboard summary only. `read` is always `false` and `id` is `Math.random()` — notifications cannot be marked read, are regenerated every fetch (Topbar polls every 60s), and nothing is ever *created* on an event. No "new student onboarding request" item exists even in the derived set, which is why the owner sees nothing after a student registers.
4. **The student portal has NO notification bell and NO announcements backend.** `app/(portal)/PortalLayoutClient.tsx` renders a top nav (logo + sign out) and a tab bar; there is no Topbar/bell. `app/(portal)/portal/announcements/page.tsx` is a static "No announcements yet" placeholder — there is no `/api/portal/announcements` route, so students never see real announcements.
5. **No real-time mechanism.** Pure REST + client polling (60s interval in `components/shared/Topbar.tsx`). No SSE, websockets, or push anywhere (grep for `EventSource|text/event-stream|socket.io|WebSocket` = 0 hits).

## Evidence

### 1. The bell component
`components/shared/Topbar.tsx` (rendered only by `app/(dashboard)/DashboardLayoutClient.tsx`):
- `fetchNotifications()` GETs `/api/notifications`, `setInterval` 60s (lines ~55–74).
- `unreadCount = notifications.filter(n => !n.read).length` — always all-unread, since the API never persists read state.
- Empty state: "No notifications right now." (line ~209) — exactly what the user sees.
- Roles allowed by the API: `institute_owner, admin, counselor, teacher, accountant, super_admin` (route.ts `READ_ROLES`). **Students are excluded.**

### 2. The derived notification service
`lib/server/notification-service.ts`:
- `getNotifications(ctx)` builds items from counts: fee defaulters (StudentFee `dueAmount > 0, status in overdue/partial/unpaid`), overdue follow-ups, exams in next 7 days, announcements created < 24h ago, new leads today.
- `getNotificationCounts(ctx)` similar, `?counts=true`.
- `NotificationItem.id = Math.random().toString(36)...`, `read: false`, `createdAt: new Date()` every call — items have no stable identity.

### 3. Student registration (event that SHOULD notify the owner — doesn't)
`app/api/auth/register-student/route.ts`:
- Creates `User` (or reuses), `Membership` (pending), `Student` with `status: "pending_approval"`, `admissionNumber: "REQ-xxxxx"`, `registeredOnline: true`, `portalAccess: true`, optional `requestedBatchId`.
- Returns only a message; no owner notification, no email to owner. (Email infra exists — `lib/server/email.ts` has `sendOtpEmail`, `sendPaymentReceiptEmail`, `sendFreeTrialEmail` via nodemailer/SMTP.)

### 4. Student approval (event that SHOULD notify the student — doesn't)
`app/api/students/approvals/route.ts` POST:
- `action: "approve"` → student `status: "active"`, real admission number, `batchHistory` entry, `BatchModel.$inc enrolledCount`, `User.status = "active"`, `Membership.status = "active"`.
- `action: "reject"` → `status: "rejected"`, `rejectionReason`, `Membership.status = "revoked"`.
- No notification, no email to the student. The student finds out only by trying to log in / seeing the portal.

### 5. Other event sources found (none notify anyone)
- **Fees**: `lib/server/fee-service.ts` — `assignFeePlan` (creates StudentFee + installments with `dueDate`), `recordPayment` (updates paid/due). `StudentFeeSchema` has `dueAmount`, `status`, `installments[]` (each with `dueDate`, `status` overdue/partial/unpaid). Fee payment receipt email already exists (`sendPaymentReceiptEmail`).
- **Batch assignment/transfer**: `lib/server/batch-transfer-service.ts` `transferStudent` — moves student between batches, updates batchHistory. No student notification.
- **Announcements**: `lib/server/announcement-service.ts` `createAnnouncement` — full targeting model already exists (`target: all|batch|students|users`, `targetBatchId`, `targetStudentIds`, `targetUserIds`, `priority`, `isPinned`, `expiresAt`). Announcements are created but there is **no student-facing read path** and no per-user notification.
- **Exam results**: `ExamModel`/`ExamResultSchema`; portal `getPortalResults` exists. Publishing a result notifies nobody.
- **Attendance**: `AttendanceModel` + portal percent. Low attendance exists as an *owner-side* derived notification only.
- **Subscription payments**: super-admin approve/reject (`app/api/super-admin/payments/[id]/route.ts`) — institute owner gets no in-app notification.

### 6. Student portal structure
- Layout: `app/(portal)/PortalLayoutClient.tsx` — brand header + sign out, student identity bar (photo, admission no, attendance %, score), tab nav (Overview, Attendance, My Fees, Results, Documents, Materials, Announcements), mobile bottom bar. **No bell, no Topbar.**
- Portal API: `/api/portal/{me,attendance,fees,results,documents,materials}` (service in `lib/server/portal-service.ts`, keyed by `getOwnStudent(ctx)` = Student where `userId = ctx.user._id`). No announcements endpoint.
- Portal overview page (`app/(portal)/portal/page.tsx`) already surfaces "next due installment" and fee status inline, but no event feed.

### 7. Targeting fields available
- `IUser`: `emailNormalized`, `status`, `photoUrl`, `phone`.
- `IMembership`: `userId`, `instituteId`, `role`, `status` — the natural way to find all owner/admin users of an institute (role `institute_owner`).
- `IStudent`: `instituteId`, `userId`, `status`, `admissionNumber`, `requestedBatchId`, `batchHistory`, `email`, `phone`, `guardianPhone`.
- Auth: `requireAuth()` / `requireAuthWithOnboarding()` (`lib/server/auth.ts`) supply `ctx.user`, `ctx.institute`, `ctx.role`; `withInstituteScope` in `lib/server/tenant.ts` scopes queries.

## Conclusions & recommendations

**Root cause:** the notification "system" is a stateless dashboard aggregator. There is no persistence, no event-emission points, no per-recipient targeting, no read tracking, and no student-side surface at all. The Google signup flow (already present: `app/api/auth/google/*`, `lib/server/pending-student.ts`, register-student, approvals) is fully wired but silent.

**Recommended architecture (for the follow-up plan):**

1. **Add a persisted `Notification` model** in `lib/server/models.ts`: `{ instituteId, recipientUserId (or recipientStudentId), type, title, message, severity, link, readAt?, createdAt }`, indexed `{ recipientUserId, readAt }` and `{ instituteId, createdAt }`. This gives stable IDs, unread counts, and mark-as-read.
2. **Emit points (owner-side)** — a small `createNotification()` helper called at:
   - register-student success → notify all `Membership` users with role `institute_owner` (and admin) of that institute: "New admission request REQ-xxxxx — Name (batch)".
   - new lead, follow-up overdue (can stay derived or be backfilled by a cron), fee payment recorded, subscription approved/rejected (recipient: institute owner).
3. **Emit points (student-side)**:
   - Approval → "Your admission is approved, Admission No X, batch Y" (+ rejection → reason).
   - Fee installment due/overdue, batch transfer, new announcement targeted to them, exam result published.
4. **Rework GET /api/notifications** to read the persisted collection (paginated, `?unread=true`), add `PATCH /api/notifications` (or `/api/notifications/read`) to mark read, and allow role `student` (resolve recipient via `getOwnStudent`).
5. **Portal**: add a bell to `PortalLayoutClient.tsx` header (poll same endpoint), and build `/api/portal/announcements` resolving the existing targeting model (target all / student's batch / this student) — this also makes the placeholder announcements page real.
6. **Keep polling** (30–60s) — no need for SSE/websockets at this scale; the 60s pattern already exists in Topbar.
7. **Optional**: reuse `lib/server/email.ts` to also email the owner on new admission request and the student on approval, since SMTP infra already exists.

**Full event → notification list:**

Owner/staff POV: new admission request (pending_approval), student approved/rejected action-needed none (staff did it), new lead, fee payment recorded, follow-up overdue, exam upcoming, subscription payment approved/rejected, batch capacity full.

Student POV: application approved (admission no + batch), application rejected (reason), fee installment due soon / overdue, payment received (receipt), batch assigned/transferred, announcement targeted to them, exam result published, low-attendance warning.

No tests exist for any of this (project has only shell-based test scripts; `npm run lint` / `npm run build` are the verification commands), so the implementation should be verified via `npm run build` and manual flow testing.
