# Implementation Plan — Persisted Notification System

Project: Next.js 16 (App Router) + MongoDB/Mongoose CRM. Build: `npm run build` (type check + compile). No test framework — verification is build + manual flow checks with `npm run dev` against the real MongoDB. All changes stay UNCOMMITTED in the working tree (explicit task requirement; overrides any default commit behavior).

Design decisions (recorded, not open):

1. **New persisted `Notification` model** — added to `lib/server/models.ts` as a NEW model only; no existing schema is touched. Severity enum is `info|success|warning|error` (the derived/legacy service keeps its own `danger` value; the UI maps both).
2. **Announcement target values** — the real enum in the codebase is `all | students | staff | specific_batch | specific_student` (NOT "batch"). Student fan-out covers `all` and `students` (all active student memberships), `specific_batch` (via `targetBatchId` → Batch.studentIds), and `specific_student` (via `targetStudentIds`). "staff" is not a student notification.
3. **Fee "plan name"** — StudentFee has no plan-name field, so the payment message uses "fee" (per spec fallback `feePlanName || 'fee'`).
4. **Emission style** — `register-student` and `approvals` await the notification creation inside `try/catch` (not hot paths; guarantees the insert completes before the response ends). `fee-service`, `batch-transfer-service`, and the announcement fan-out use fire-and-forget (`void ... .catch()`) since they run in hot paths / long flows.
5. **PATCH route** — implemented as `PATCH` in `app/api/notifications/route.ts` (allowed by spec; simpler than a nested route).
6. **Topbar derived items are removed** (spec gives implementer's choice; the persisted feed replaces them). Legacy derived behavior stays reachable via `?mode=legacy` / `?legacy=true` / `?counts=true`.
7. **Shared UI helpers** — one small client module `lib/notification-ui.ts` (timeAgo, severity color/icon map) used by both the owner Topbar and the portal bell.
8. **Workflow decomposition** — the work splits into 3 sequential features: backend foundation (model + service + API), event emissions, and UI surfaces. FEAT artifacts live in `.agents/tasks/task-notification-system/`.

---

## FEAT-001 — Notification model, service, and API (backend foundation)

- [ ] 1. Add the Notification model to `lib/server/models.ts`.
      Export `NOTIFICATION_TYPES_OWNER`, `NOTIFICATION_TYPES_STUDENT`, `NOTIFICATION_SEVERITIES` const arrays (values exactly as in the task spec), an `INotification` interface, a `NotificationSchema` (fields: instituteId ObjectId ref Institute required indexed; recipientUserId ObjectId ref User required indexed; type String enum required; title String required trim maxlength 200; message String required trim maxlength 1000; severity String enum default "info"; link String optional trim; readAt Date default null), timestamps true, and `NotificationModel` registered via the existing `getOrCreateModel` pattern. Indexes: `{ recipientUserId: 1, readAt: 1 }` and `{ instituteId: 1, createdAt: -1 }`. Do NOT modify any existing schema.
      Files: `lib/server/models.ts`
      Verify: `npm run build` passes.

- [ ] 2. Add persisted-notification functions to `lib/server/notification-service.ts` (ADD, keep the existing derived `getNotifications`/`getNotificationCounts` untouched).
      New exports: `CreateNotificationPayload` interface (instituteId, recipientUserId, type, title, message, severity, link?); `createNotification(payload)` (ensureMongoConnected + `NotificationModel.create`); `createNotificationsForInstituteStaff(instituteId, payload)` (find `MembershipModel` docs `{ instituteId, role: { $in: ["institute_owner","admin"] }, status: "active" }`, call `createNotification` per userId); `markNotificationsRead(userId, ids?)` (`updateMany` setting `readAt: new Date()` where `readAt: null`, plus `_id: { $in: ids }` when ids given; return modifiedCount); `getPersistedNotifications(userId, limit=20, unreadOnly=false)` (find sorted `createdAt desc`, lean); `countUnreadNotifications(userId)` (countDocuments `readAt: null`).
      Files: `lib/server/notification-service.ts`
      Verify: `npm run build` passes.

- [ ] 3. Rework `GET /api/notifications` and add `PATCH /api/notifications` in `app/api/notifications/route.ts`.
      GET: add `"student"` to READ_ROLES. Parse `mode` (default "persisted"), `legacy`, `counts`, `unread`, `limit` (default 20). If `counts=true` OR `mode==="legacy"` OR `legacy==="true"` → return the existing derived behavior (`getNotificationCounts` / `getNotifications`) unchanged. Otherwise → persisted mode: fetch `getPersistedNotifications(ctx.user._id, limit, unread)` and `countUnreadNotifications(ctx.user._id)`; return `{ notifications: items, unreadCount }` where each item is `{ id, type, title, message, severity, link, readAt (ISO|null), createdAt (ISO), read }`. Note: students reach this route fine via `requireAuthWithOnboarding` (their membership's institute has completed onboarding).
      PATCH: parse body `{ ids?: string[] }` (validate each as a mongoose ObjectId when present); call `markNotificationsRead(ctx.user._id, ids)`; return `{ updated }`. Allow the same roles incl. "student".
      Files: `app/api/notifications/route.ts`
      Verify: `npm run build` passes. Manual (dev): as owner, `GET /api/notifications` returns `{ notifications: [], unreadCount: 0 }`; `?mode=legacy` still returns the derived array; `?counts=true` unchanged; `PATCH` with empty body returns `{ updated: 0 }`.

## FEAT-002 — Emit notifications at every action point (depends on FEAT-001)

- [ ] 4. `app/api/auth/register-student/route.ts` — after the `StudentModel.create` succeeds, inside a `try/catch`, `await createNotificationsForInstituteStaff(instObjId, { type: "new_admission_request", title: "New Admission Request", message: `${firstName} ${lastName} has applied for admission (${reqNumber})`, link: "/students?tab=approvals", severity: "info" })`. Failure must never alter the 200 response.
      Files: `app/api/auth/register-student/route.ts`
      Verify: `npm run build`; manual: register a student (plain or Google path) → a Notification doc exists for the institute's owner/admin users.

- [ ] 5. `app/api/students/approvals/route.ts` — in the approve branch (capture `batchExists?.name` as `batchName`), after Membership activation, `try/catch await createNotification({ instituteId: instId, recipientUserId: student.userId, type: "admission_approved", title: "Admission Approved 🎉", message: `Your admission to ${ctx.institute.name} has been approved. Admission No: ${finalAdmNumber}${batchName ? ", Batch: " + batchName : ""}`, link: "/portal", severity: "success" })`. In the reject branch, after the Membership revoke: `type: "admission_rejected"`, title `"Application Update"`, message `Your admission application has been reviewed. ${rejectionReason || 'Please contact the institute for details.'}`, severity `"warning"` (no link). Only emit when `student.userId` is set.
      Files: `app/api/students/approvals/route.ts`
      Verify: `npm run build`; manual: approve a pending request → student's userId has an `admission_approved` Notification doc; reject another → `admission_rejected` doc.

- [ ] 6. `lib/server/fee-service.ts` `recordPayment()` — after the successful `findOneAndUpdate` and audit call, fire-and-forget (`void (async () => { ... })().catch(() => {})`): re-fetch the student (`StudentModel.findById(input.studentId).lean()`) for `userId` and full name; then (a) if `student.userId` exists, `createNotification` for the student: type `"payment_received"`, title `"Payment Received"`, message `Payment of ₹${input.amount} received for fee. Remaining: ₹${newDueAmount}`, link `"/portal?tab=fees"`, severity `"success"`; (b) `createNotificationsForInstituteStaff(feeDoc.instituteId, { type: "fee_payment_received", title: "Fee Payment Recorded", message: `${studentName} paid ₹${input.amount}`, link: "/fees", severity: "info" })`.
      Files: `lib/server/fee-service.ts`
      Verify: `npm run build`; manual: record a payment → student Notification + staff Notifications exist; the payment API response is unchanged.

- [ ] 7. `lib/server/batch-transfer-service.ts` `transferStudent()` — after `session.commitTransaction()` (before the return), fire-and-forget: `createNotification` for `student.userId` (the lean student doc has `userId`): type `"batch_transferred"`, title `"Batch Changed"`, message `You have been moved to ${targetBatch.name}`, link `"/portal?tab=attendance"`, severity `"info"`. Guard on `student.userId` existing.
      Files: `lib/server/batch-transfer-service.ts`
      Verify: `npm run build`; manual: transfer a student → notification doc created; transfer still returns the same success message.

- [ ] 8. `lib/server/announcement-service.ts` `createAnnouncement()` — after the announcement is created, launch a fire-and-forget async fan-out (do NOT await it in the response path): resolve recipient userIds per target — `all`/`students`: `MembershipModel.find({ instituteId, role: "student", status: "active" })`; `specific_batch`: `BatchModel.findById(targetBatchId)` then `StudentModel.find({ _id: { $in: batch.studentIds } })`; `specific_student`: `StudentModel.find({ _id: { $in: targetStudentIds } })` — then insert one Notification per recipient userId: type `"announcement"`, title = announcement title, message = content truncated to 120 chars, severity `"info"`, link `"/portal/announcements"`. Use `insertMany` for the fan-out.
      Files: `lib/server/announcement-service.ts`
      Verify: `npm run build`; manual: create announcements with each of the three student-relevant targets → Notification docs exist for exactly the affected students.

## FEAT-003 — UI surfaces + student announcements (depends on FEAT-001; content from FEAT-002)

- [ ] 9. Create `lib/notification-ui.ts` (client-safe helpers): `timeAgo(iso: string): string` ("just now", "5m ago", "2h ago", "3d ago", else `dd-mm-yyyy`), `SEVERITY_STYLES` mapping `info`/`success`/`warning`/`error`/`danger` (danger aliases error) to CSS color vars, and `SEVERITY_ICON_NAMES`. No server imports.
      Files: `lib/notification-ui.ts` (new)
      Verify: `npm run build` passes.

- [ ] 10. Rework `components/shared/Topbar.tsx` (READ the whole file first).
      Poll `GET /api/notifications` (persisted default mode) every 60s; store `{ notifications, unreadCount }`; badge = `unreadCount`. Replace the derived `NotificationItem` with the persisted shape (`readAt`, `createdAt`). On dropdown open: `setTimeout(() => { void fetch("/api/notifications", { method: "PATCH", ... body {} }).then(refetch) }, 2000)` (mark-all-read after 2s), and optimistically render items as read once marked. Each item: severity icon (info blue ℹ `PiInfoCircle`, success green ✓ `PiCheck`, warning amber ! `PiWarning`, error red ✗ `PiX`), bold title, message (truncated, `line-clamp-2` or 2-line cut), `timeAgo(createdAt)`, whole item clickable via `router.push(link)` when link present. Keep the "No notifications right now." empty state and the dropdown styling; remove the derived summary section. Close dropdowns on outside click (existing overlay).
      Files: `components/shared/Topbar.tsx`
      Verify: `npm run build`; manual: as owner, register a student from another browser → within 60s the badge shows 1; open dropdown → after 2s items mark read, badge clears; clicking the item navigates to `/students?tab=approvals`.

- [ ] 11. Add a notification bell to `app/(portal)/PortalLayoutClient.tsx`.
      In the top header (right side, next to Sign Out), add a bell button with unread badge that polls `GET /api/notifications` every 60s (student role is now allowed) and a dropdown listing items with the same rendering helpers (`lib/notification-ui.ts`): severity icon, bold title, truncated message, timeAgo, clickable link (student links like `/portal`, `/portal?tab=fees`). On open, PATCH mark-all-read after 2s delay. Style using the portal's existing tokens (`var(--color-surface)`, `var(--color-hairline)`, rounded-xl cards) and react-icons `PiBell`. Keep the existing header layout intact on mobile (bell before the Sign Out button, icon-only).
      Files: `app/(portal)/PortalLayoutClient.tsx`
      Verify: `npm run build`; manual: as an approved student, have the owner approve another flow / record a payment / post an announcement → badge appears on the portal header within 60s; open → item visible and marked read.

- [ ] 12. Create `GET /api/portal/announcements/route.ts`.
      `requireAuth()`; reject unless `ctx.role === "student"`. `getOwnStudent(ctx)` (from `lib/server/portal-service.ts`). Resolve the student's current batch: `BatchModel.findOne({ instituteId: student.instituteId, studentIds: student._id }).lean()`. Query `AnnouncementModel.find({ instituteId: student.instituteId, $or: [ { target: { $in: ["all", "students"] } }, { target: "specific_batch", targetBatchId: batch ? batch._id : "___never___" }, { target: "specific_student", targetStudentIds: student._id } ], expiresAt: null-or-future })`, `.sort({ isPinned: -1, createdAt: -1 }).limit(50).lean()`. Return a public shape mirroring `toPublicAnnouncement` (export that mapper from `lib/server/announcement-service.ts` and reuse it, dropping `targetUserIds` exposure is fine — keep parity with the dashboard shape).
      Files: `app/api/portal/announcements/route.ts` (new), `lib/server/announcement-service.ts` (export the mapper)
      Verify: `npm run build`; manual: as a student, `GET /api/portal/announcements` returns only announcements targeted to them (all/students, their batch, or their id), pinned first; as owner (non-student role) returns 403.

- [ ] 13. Rewrite `app/(portal)/portal/announcements/page.tsx` to fetch real data.
      Client component: on mount `fetch("/api/portal/announcements")`; render a list of cards (portal styling like other portal pages — `var(--color-surface)` cards, `rounded-[var(--radius-md)]`), each showing title (bold), pinned indicator (e.g. a "📌 Pinned" badge), priority badge (color by low/medium/high/urgent), content, and `createdAt` formatted with a simple date helper. Keep the existing empty state ("No announcements yet.") when the list is empty. Add a loading state.
      Files: `app/(portal)/portal/announcements/page.tsx`
      Verify: `npm run build`; manual: as a student, create announcements as the owner (all / the student's batch / specifically that student) → each appears on `/portal/announcements` correctly; targeted at another batch does NOT appear.

- [ ] 14. End-to-end verification pass (whole feature set).
      Run `npm run build` (zero TS errors). Run `npm run dev` and walk: (a) register student → owner bell "New Admission Request"; (b) approve → student portal bell "Admission Approved 🎉" and portal login works; (c) reject path for a second request; (d) record fee payment → both bells; (e) transfer batch → student bell; (f) announcement (all / batch / student targets) → student bell + announcements page; (g) `?mode=legacy` notifications still works. Clean up any test data created.
      Files: none (verification only)
      Verify: all flows behave as described; `git status` shows all changes uncommitted.

## Notes

- The repo's working tree contains an untracked `.agents/tasks/notification-investigation.md` and committed prior work; the notification changes are the only new working-tree code changes and must remain uncommitted per the task.
- No existing production schema is modified — the Notification model is purely additive.
- Polling only (60s), matching the existing Topbar pattern; no SSE/websockets.
