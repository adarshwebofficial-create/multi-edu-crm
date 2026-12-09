# Storage Implementation — Completion Report

**Date:** 2025-01-07  
**Status:** ✅ Complete — build passes with 0 TypeScript errors

---

## Summary of Changes

### Part 1 — Model Changes (`lib/server/models.ts`)

**IInstitute interface:**
- Added `storageUsedBytes?: number`

**InstituteSchema:**
- Added `storageUsedBytes: { type: Number, default: 0, min: 0 }` after `subscriptionSelectedAt`

**IStudyMaterial interface:**
- Added `fileSizeBytes?: number` (kept `fileSize?: string` for backward compatibility)

**StudyMaterialSchema:**
- Added `fileSizeBytes: { type: Number, default: 0, min: 0 }` as a new field
- Kept existing `fileSize` string field unchanged

---

### Part 2 — Storage Helper (`lib/server/storage.ts`) — NEW FILE

Created `/lib/server/storage.ts` with four exports:

| Function | Purpose |
|---|---|
| `getStorageLimitBytes(institute)` | Returns plan's storage limit in bytes (0 for free_trial) |
| `assertStorageQuota(id, bytes, institute)` | Throws `ApiError.Forbidden` with `E_STORAGE_LIMIT` if over quota or on free trial |
| `incrementStorage(id, bytes)` | Atomic `$inc` on `storageUsedBytes` after successful upload |
| `decrementStorage(id, bytes)` | Atomic `$inc` decrement + clamp-to-zero after file deletion |

---

### Part 3a — Study Materials (`lib/server/material-service.ts`)

**createMaterial:**
- Added `fileSizeBytesVal` variable
- Added `await assertStorageQuota(...)` **before** calling `uploadFileToCloudinary`
- Saves `fileSizeBytes: res.bytes ?? file.size` on the StudyMaterial document
- Calls `await incrementStorage(...)` after the document is saved

**deleteMaterial:**
- Reads `doc.fileSizeBytes` after deletion
- Calls `await decrementStorage(...)` to keep the counter accurate

---

### Part 3b — Upload Endpoint (`app/api/upload/route.ts`)

- Added `INFRASTRUCTURE_FOLDERS` set (`students/avatars`, `institutes/logos`) — these skip quota
- Changed `await requireAuth()` → `const ctx = await requireAuth()` (single call, used for quota check)
- Added quota check for content uploads (only `students/documents`): `assertStorageQuota` **before** upload
- Added `incrementStorage(...)` **after** successful Cloudinary upload for content folders

---

### Part 3c — Student Route (`app/api/students/route.ts`)

- Added import for `assertStorageQuota` and `incrementStorage` from `@/lib/server/storage`
- Changed `safeUploadFile` return type from `Promise<string>` to `Promise<{ url: string; bytes: number }>` — returns both URL and actual uploaded bytes
- **Profile photos** (`students/avatars`): infrastructure upload, no quota check
- **Each document** (Aadhaar, Parent Aadhaar, Marksheet):
  - `assertStorageQuota(...)` called **before** upload
  - `incrementStorage(...)` called **after** upload with actual bytes from Cloudinary

---

### Part 4 — Storage API (`app/api/storage/usage/route.ts`) — NEW FILE

**GET /api/storage/usage**
- Requires `requireAuthWithOnboarding()`
- Allowed roles: `institute_owner`, `admin`, `teacher`, `super_admin`
- Fetches fresh institute from DB (avoids stale ctx.institute)
- Returns:
  ```json
  {
    "usedBytes": 0,
    "usedMb": 0,
    "limitBytes": 157286400,
    "limitMb": 150,
    "percentUsed": 0,
    "planName": "starter",
    "isAtLimit": false
  }
  ```

---

### Part 5 — Storage Widget

**New component:** `components/dashboard/StorageWidget.tsx`

Features:
- Fetches `GET /api/storage/usage` on mount; hides gracefully on error
- Loading skeleton during fetch
- Progress bar: green (0–60%), amber (60–80%), red (80–100%)
- Free trial: shows upgrade CTA with link to `/subscribe`
- Near-limit (>80%): amber warning banner
- At-limit (100%): red banner "uploads are blocked"
- Three stat items: Used / Remaining / Limit (formatted: KB < 1 MB, MB < 1 GB, GB ≥ 1 GB)
- Plan badge in header
- "Manage Materials" link → `/materials`
- "Upgrade Plan" link → `/subscribe` when >80% and not on enterprise

**Dashboard integration** (`app/(dashboard)/dashboard/page.tsx`):
- Imported `StorageWidget` component
- Added `<StorageWidget />` **below** the "Upcoming Tests" full-width card
- No disruption to existing grid layout

---

## Enforcement Order (Correct)

For every upload path: **check → upload → increment**

1. `assertStorageQuota` throws before any Cloudinary bytes are consumed
2. `uploadFileToCloudinary` / `uploadToCloudinary` performs the actual upload
3. `incrementStorage` atomically increments the counter in MongoDB

---

## Backward Compatibility

- `fileSize` string field on `StudyMaterial` is **kept intact** — existing DB records unaffected
- `fileSizeBytes` is a new additive field, defaulting to `0`
- Existing uploads already in Cloudinary will show as `0 bytes` in the counter until re-uploaded
- Student documents already uploaded are unaffected (counter starts from 0 and only tracks new uploads)

---

## Build Result

```
✓ Compiled successfully in 14.7s
✓ TypeScript: 0 errors
✓ All 150 routes built successfully
```
