# Storage Investigation Report

**Date:** 2025-01-07  
**Task:** Investigate storage/upload system for Cloudinary enforcement + dashboard storage widget  
**Status:** Read-only. No code changes made.

---

## Summary Answers

1. **IInstitute has NO `storageUsedMb` field.** The Institute model has only subscription fields — no storage counter anywhere in the schema.
2. **File size is NOT stored in bytes anywhere.** It is saved only as a human-readable string like `"142 KB"` and only for study materials. Student document uploads do not save size at all.
3. **StudyMaterial saves:** `title`, `description`, `type`, `subject`, `batchId`, `fileUrl`, `youtubeUrl`, `textContent`, `fileName`, `fileSize` (string "X KB"), `uploadedBy`, `instituteId`, `createdAt`, `updatedAt`.
4. **Best place for storage widget:** The dashboard's right column (currently the Leads Pipeline card at `lg:col-span-4`) or as a new row below the existing bento grid. Alternatively, inside `Settings` page. The dashboard already has an empty 4-col KPI row and a 12-col bento grid — a third bento card below the "Upcoming Tests" row would be ideal.
5. **StudyMaterial `fileSize` field type:** `String` (e.g. `"142 KB"`). It is NOT a number; it cannot be summed to compute total storage used. Must be changed to `Number` (bytes) to support aggregation.
6. **Upload endpoints:** Two distinct paths that call Cloudinary:
   - `POST /api/upload` → `app/api/upload/route.ts` (avatars, documents, logos via base64 data URI)
   - `POST /api/materials` → `app/api/materials/route.ts` → `material-service.ts` → `uploadFileToCloudinary` (study materials via multipart)
   - `POST /api/students` → `app/api/students/route.ts` → directly calls `uploadFileToCloudinary` (student photos + 4 document types)

   **Total: 3 API routes trigger Cloudinary uploads.**

---

## Detailed Evidence

### 1. IInstitute — no storage fields

**File:** `lib/server/models.ts` lines 32–49 (interface) and lines 163–232 (schema)

```ts
export interface IInstitute extends Document {
  name: string;
  slug: string;
  status: InstituteStatus;
  logoUrl?: string;
  // ... subscription fields only:
  subscriptionPlan?: "free_trial" | "starter" | "growth" | "enterprise";
  subscriptionStatus?: "trial" | "active" | "expired" | "grace_period";
  subscriptionExpiresAt?: Date;
  subscriptionBillingCycle?: "monthly" | "annual";
  subscriptionSelectedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
```

The `InstituteSchema` matches exactly — no `storageUsedMb`, no `storageUsedBytes`, no storage array. **Storage usage is completely untracked in the database.**

---

### 2. /api/upload — bytes not saved to DB

**File:** `app/api/upload/route.ts`

This endpoint validates file type/size, calls `uploadToCloudinary`, and returns the full Cloudinary result object (which includes `bytes`). However, it **does not write anything to the database** — it only returns the `secure_url` and metadata to the caller. The caller (frontend) then saves the URL wherever it needs to.

```ts
const result = await uploadToCloudinary(file, { folder, publicId, ... });
return result; // { secure_url, public_id, bytes, format, ... } — never written to DB
```

The Cloudinary SDK response includes `bytes` (integer). That value is returned to the browser but discarded; nothing writes it to any MongoDB document.

---

### 3. StudyMaterial — fileSize saved as string "X KB"

**File:** `lib/server/material-service.ts` line 75

```ts
fileSize = Math.round(file.size / 1024) + " KB";
```

**File:** `lib/server/models.ts` lines 1262–1265 (StudyMaterialSchema)

```ts
fileSize: {
  type: String,
  trim: true,
  maxlength: [50, "File size is too long."],
},
```

The field is a human-readable string. You cannot do `$sum: "$fileSize"` in a MongoDB aggregation. To compute total used storage, the field would need to be changed to `Number` storing raw bytes.

---

### 4. Student document uploads — size not saved at all

**File:** `app/api/students/route.ts` lines 164, 190, 216

```ts
fileSize: Math.round(file.size / 1024) + " KB",
```

This saves the string in the student's `documents` sub-array. The `IStudentDocument` interface has `fileSize?: string` — same string issue. Additionally, `app/api/upload/route.ts` (used for logo/avatar uploads) **does not save size anywhere at all.**

---

### 5. Plans — storageMb is defined but unenforced

**File:** `lib/plans.ts`

| Plan        | storageMb |
|-------------|-----------|
| free_trial  | 0         |
| starter     | 150       |
| growth      | 2048      |
| enterprise  | 10240     |

The `storageMb` field exists on `PlanFeatureConfig` and has correct values. However, **no code anywhere reads this field to enforce a quota at upload time.** The `app/api/materials/route.ts` only checks `hasPlanFeature(..., "studyMaterials")` (true/false gate), not bytes consumed. The `app/api/upload/route.ts` has no plan check at all.

---

### 6. Dashboard — no storage widget exists

**File:** `app/(dashboard)/dashboard/page.tsx`

The dashboard renders:
- 4-column KPI row: Active Students, Collection Rate, Active Batches, Today Attendance
- 12-column bento: Fee Overview (8 cols) + Leads Pipeline (4 cols)
- Full-width: Upcoming Tests card

**No storage widget anywhere in the dashboard.** The Sidebar (`components/shared/Sidebar.tsx`) also has no storage display — it shows only nav items and a logout button.

---

### 7. Upload flow for Cloudinary `bytes` — available but discarded

**File:** `lib/server/cloudinary.ts`

```ts
export interface CloudinaryUploadResult {
  secure_url: string;
  public_id:  string;
  format:     string;
  bytes:      number;   // ← this is available from every upload
  resource_type: string;
  ...
}
```

Every call to `uploadToCloudinary`, `uploadFileToCloudinary`, or `uploadBufferToCloudinary` returns `bytes`. The value is available but **never written to the database**, so there is no way to compute cumulative usage from stored records.

---

## Conclusions

### What works
- Cloudinary upload infrastructure is solid and returns `bytes` on every upload.
- Plan limits (`storageMb`) are defined per plan in `lib/plans.ts`.
- `StudyMaterial.fileSize` is at least saved (as a string), making retroactive calculation possible if converted.

### What is missing

| Gap | Impact |
|-----|--------|
| `IInstitute` has no `storageUsedMb` counter | Cannot show or enforce storage usage |
| `StudyMaterial.fileSize` is a string, not a number | Cannot aggregate to compute total usage |
| `Student.documents[].fileSize` is a string | Cannot count document storage |
| `POST /api/upload` (avatars/logos) saves no size at all | Avatar/logo bytes are invisible |
| No quota enforcement at upload time | Users can upload past plan limits |
| No storage UI anywhere | Owner cannot see usage |

---

## Recommended Fix Plan

### Step 1 — Add `storageUsedBytes` to `IInstitute` (Number, default 0)

Add `storageUsedBytes: { type: Number, default: 0 }` to `InstituteSchema`. This is a running counter — simpler and faster than querying + aggregating on every page load.

### Step 2 — Change `StudyMaterial.fileSize` from String to Number (bytes)

Rename to `fileSizeBytes: Number`. Update `material-service.ts` to save `file.size` (raw bytes) instead of `Math.round(file.size/1024) + " KB"`. Existing "142 KB" strings in the DB become stale — a one-time migration query converts them or they are ignored (materials without numeric size count as 0 for quota purposes).

### Step 3 — Increment `storageUsedBytes` on every upload

In `material-service.ts → createMaterial`: after successful Cloudinary upload, do an atomic `$inc: { storageUsedBytes: res.bytes }` on the Institute document.

In `app/api/students/route.ts`: after each document upload, `$inc` by the uploaded `file.size`.

In `app/api/upload/route.ts` (logos/avatars): `$inc` by `result.bytes`.

### Step 4 — Add quota gate before upload

Before calling `uploadToCloudinary` in each upload path, compare `institute.storageUsedBytes` against `getPlanConfig(plan, status).storageMb * 1024 * 1024`. Throw `ApiError.Forbidden("Storage limit reached", { code: "E_STORAGE_LIMIT" })` if over.

### Step 5 — Add storage widget to dashboard

Best placement: **below the "Upcoming Tests" card**, full width, as a compact `apple-card` row showing:
- Plan storage limit (e.g. "2 GB")
- Used (MB/GB)
- A progress bar (green → orange → red as usage approaches limit)
- "Upgrade Plan" link if near/at limit

Alternatively, embed a smaller version as a 5th KPI card in the top row (replace the 4-col grid with a 5-col grid on larger screens).

Data source: a new `GET /api/dashboard/stats` response field, or a dedicated `GET /api/storage/usage` endpoint that reads `institute.storageUsedBytes` and the plan's `storageMb`.

### Step 6 — Decrement on delete

`deleteMaterial` already removes from DB. Add `$inc: { storageUsedBytes: -doc.fileSizeBytes }` after deletion to keep the counter accurate.

---

## File Map for Implementer

| File | Change needed |
|------|--------------|
| `lib/server/models.ts` | Add `storageUsedBytes: Number` to `IInstitute` + schema |
| `lib/server/material-service.ts` | Save `fileSizeBytes` as number; `$inc` institute counter on create/delete |
| `app/api/students/route.ts` | `$inc` institute counter on each document upload |
| `app/api/upload/route.ts` | `$inc` institute counter; add quota gate |
| `app/(dashboard)/dashboard/page.tsx` | Add storage widget card |
| `app/api/dashboard/stats/route.ts` | Return `storageUsedBytes` + `storageLimitBytes` in response |
| `lib/plans.ts` | No change needed — `storageMb` already correct |
