# Notification System — FEAT-003 Implementation Summary

**Status:** Complete. `npm run build` passes with zero TypeScript errors.

---

## Files Changed / Created

### New files

| File | Purpose |
|------|---------|
| `lib/notification-ui.ts` | Client-safe helpers: `timeAgo()`, `SEVERITY_STYLES`, `SEVERITY_ICON_NAMES` |
| `app/api/portal/announcements/route.ts` | Student-only GET endpoint returning targeted announcements |

### Modified files

| File | Changes |
|------|---------|
| `components/shared/Topbar.tsx` | Reworked to use persisted notifications: polls GET `/api/notifications` every 60s, badge shows `unreadCount`, mark-all-read on dropdown open (2s delay + optimistic update), severity icons, `timeAgo()`, removed derived summary section |
| `app/(portal)/PortalLayoutClient.tsx` | Added notification bell with unread badge in top header (right side, before Sign Out); same polling/mark-read/dropdown pattern as Topbar; uses portal CSS tokens |
| `app/(portal)/portal/announcements/page.tsx` | Rewritten as a live client component: fetches `/api/portal/announcements`, renders cards with pinned badge, priority badge (low/medium/high/urgent), content, date; loading skeleton + empty state |
| `lib/server/announcement-service.ts` | Exported `toPublicAnnouncement` mapper (changed `function` to `export function`) |

---

## Step-by-step notes

### Step 9 — `lib/notification-ui.ts`
- `timeAgo(iso)` returns: `"just now"` (<1 min), `"Xm ago"` (<1 h), `"Xh ago"` (<1 d), `"Xd ago"` (<1 w), or `"dd-mm-yyyy"` (≥1 w).
- `SEVERITY_STYLES` maps `info|success|warning|error|danger` to `{ bg, text, iconColor }` using CSS variables.
- `SEVERITY_ICON_NAMES` maps severity keys to react-icons string names (for documentation; actual rendering uses inline JSX).
- No server imports.

### Step 10 — `components/shared/Topbar.tsx`
- Switched from the old `NotificationItem` shape (derived) to `PersistedNotification` (from `/api/notifications`).
- `fetchNotifications` reads `data.data.notifications` and `data.data.unreadCount`.
- Badge shows `unreadCount`; dropdown header shows `"{n} new"` when unread > 0.
- On open: `useEffect` starts a 2-second timer, then optimistically clears unread state, fires `PATCH /api/notifications`, then refetches.
- Each item: severity-colored icon circle, bold title, 2-line-clamped message, `timeAgo(createdAt)` timestamp, clickable via `router.push(link)`.
- Removed derived-notification summary section (fee defaulters / follow-ups / exams counts).
- Kept: empty state "No notifications right now.", outside-click overlay, existing dropdown styling.
- **Icon fix:** `PiInfoCircle` doesn't exist in this react-icons/pi version — replaced with `PiInfo`.

### Step 11 — `app/(portal)/PortalLayoutClient.tsx`
- Added `notifState`, `fetchNotifications`, mark-read `useEffect` (same 2s pattern as Topbar).
- Bell button with `unreadCount` badge placed right of brand logo, left of Sign Out.
- Dropdown uses `var(--color-surface)` + `var(--color-hairline)` portal tokens, `rounded-xl`.
- Outside-click handled by a `fixed inset-0 z-40` overlay inside the conditional render.
- Mobile: bell icon appears before Sign Out (icon-only on mobile).

### Step 12 — `app/api/portal/announcements/route.ts`
- `requireAuth()` → 403 if `ctx.role !== "student"`.
- `getOwnStudent(ctx)` resolves the student record.
- Finds current batch via `BatchModel.findOne({ instituteId, studentIds: student._id })`.
- Queries `AnnouncementModel` with `$and [ $or[target], $or[expiresAt] ]` to avoid duplicate `$or` keys at the same object level.
- Sorts `{ isPinned: -1, createdAt: -1 }`, limit 50.
- Uses `toPublicAnnouncement` (now exported from `announcement-service.ts`).
- Returns `{ announcements: [...] }`.

### Step 13 — `app/(portal)/portal/announcements/page.tsx`
- Client component fetching `/api/portal/announcements` on mount.
- Loading: 3 skeleton pulse cards.
- Empty state: "No announcements yet." with sub-text.
- Error state: danger-coloured message.
- Cards: left gold border when pinned, "📌 Pinned" badge, priority badge (gray/blue/amber/red), content, date + author footer.
- Styling matches other portal pages (`var(--color-surface)` background, `var(--radius-md)` border radius).

### Step 14 — Build verification
- `npm run build` → ✓ compiled, ✓ TypeScript, 76 routes generated, 0 errors.
- `/api/portal/announcements` route appears in the build output.

---

## Manual verification checklist (run with `npm run dev`)

| Test | Expected |
|------|----------|
| `GET /api/notifications` as owner | `{ success: true, data: { notifications: [], unreadCount: 0 } }` |
| `GET /api/notifications?mode=legacy` as owner | Old derived array format |
| `GET /api/notifications?counts=true` as owner | Counts object (legacy) |
| `PATCH /api/notifications` with `{}` body | `{ success: true, data: { updated: 0 } }` |
| `GET /api/portal/announcements` as student | 200 with `{ announcements: [...] }` |
| `GET /api/portal/announcements` as owner | 403 |
| Register student → owner bell | Badge increments within 60s |
| Open owner bell dropdown | After 2s items render as read, badge clears |
| Click notification item with link | Navigates to link |
| Student portal bell (after approval) | Notifications appear within 60s |
| `/portal/announcements` page | Live data, pinned/priority badges, loading skeleton |

---

## Working tree status

All changes are **uncommitted** as required. No branch was pushed, no PR created.
