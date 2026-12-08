# Implementation Plan — Courses, Results, Sidebar Split

## Codebase Findings (Grounding)

### Key patterns discovered

**`getOrCreateModel` in `lib/server/models.ts`:**
In development it deletes the cached model before re-registering (hot-reload safety):
```ts
function getOrCreateModel<T extends Document, U extends Model<T>>(name, schema): U {
  if (process.env.NODE_ENV !== "production") {
    if (mongoose.models[name]) delete (mongoose.models as any)[name];
  }
  const existing = mongoose.models[name] as U | undefined;
  if (existing) return existing;
  return mongoose.model<T, U>(name, schema);
}
```
Every new model must follow this same pattern exactly.

**`requireAuthWithOnboarding` in API routes:**
Imported from `@/lib/server/auth`. Returns `AuthenticatedContext` which has `ctx.institute._id`, `ctx.role`, and subscription fields. Every route uses `withApiHandler(async () => { ... })` from `@/lib/server/errors`.

**`withInstituteScope(ctx, filter)`** from `@/lib/server/tenant.ts` — merges `instituteId: ctx.institute._id` into any MongoDB filter. Always used for tenant-scoped queries.

**Plan gating pattern** (exams page):
```tsx
if (hydrated && !hasPlanFeature(user?.subscriptionPlan, user?.subscriptionStatus, user?.subscriptionExpiresAt, "examsAndResults")) {
  return <PlanLockCard title="..." description="..." requiredPlanLabel="..." />;
}
```
Courses are NOT plan-gated (available on all plans like batches). Results IS plan-gated under `examsAndResults` (same as exams).

**Sidebar icons already imported** in `components/shared/Sidebar.tsx`:
```
PiBook — already imported (used for Study Material)
PiExam — already imported (used for Tests & Results)
PiCalendarBlank — already imported (used for Batches & Courses)
PiChartLine — already imported (used for Reports)
```
For Results, use `PiChartBar` — it is NOT currently imported. Must add it to the import.
Alternatively use `PiTrophy` (already imported in exams page but NOT in Sidebar.tsx). The safest choice is `PiChartBar` from `react-icons/pi` — add it to Sidebar's existing react-icons/pi import line.

**`ROLE_NAV` in `lib/auth.tsx`:**
Current state: `institute_owner`, `admin`, `super_admin`, `teacher` all have `/batches` and `/exams`. `counselor` and `accountant` do NOT. We must add `/courses` to the same roles that have `/batches`, and `/results` to the same roles that have `/exams`.

**middleware.ts:** Does NOT enumerate individual dashboard routes — it only checks the session cookie is present, then does role-based redirects for student/parent/super_admin paths. No static allowlist of dashboard routes. So `/courses` and `/results` need NO change to middleware.ts.

**Validation file pattern:** Zod schemas are defined in `lib/server/validation.ts` and exported as types. The `objectIdPattern = /^[0-9a-fA-F]{24}$/` is already defined there but not exported — reuse it inline in the new schemas.

**[id] route params pattern** (Next.js 15+):
```ts
{ params }: { params: Promise<{ id: string }> }
// then:
const { id } = await params;
```

**Build command:** `npm run build` (runs `next build`).

---

## Implementation Plan

- [ ] 1. Add `ICourse` interface + `CourseSchema` + `CourseModel` to `lib/server/models.ts`.

      Append after the `BatchModel` block (before the StudentFee block). Fields:
      ```ts
      export interface ICourse extends Document {
        instituteId: mongoose.Types.ObjectId;   // required, indexed
        name: string;                            // required, trim, maxlength 100
        code?: string;                           // optional, uppercase, trim
        description?: string;                   // optional, maxlength 500
        subjects: string[];                     // optional array
        durationMonths?: number;                // optional
        feeAmount: number;                      // optional, default 0
        status: "active" | "archived";          // default "active"
        createdBy?: mongoose.Types.ObjectId;
        updatedBy?: mongoose.Types.ObjectId;
        createdAt: Date;
        updatedAt: Date;
      }
      ```
      Schema: use `Schema.Types.ObjectId` for `instituteId`, `createdBy`, `updatedBy`. Add compound index `{ instituteId: 1, status: 1 }`. Register with `getOrCreateModel<ICourse, Model<ICourse>>("Course", CourseSchema)`.

      Files: `lib/server/models.ts`
      Verify: `npm run build` — zero TypeScript errors.

- [ ] 2. Add Zod schemas for Course to `lib/server/validation.ts`.

      Add at the end of the file:
      ```ts
      export const courseCreateSchema = z.object({
        name: z.string().trim().min(1, "Course name is required.").max(100),
        code: z.string().trim().toUpperCase().max(30).optional().or(z.literal("")),
        description: z.string().trim().max(500).optional().or(z.literal("")),
        subjects: z.array(z.string().trim()).default([]),
        durationMonths: z.coerce.number().int().min(1).max(60).optional(),
        feeAmount: z.coerce.number().min(0).default(0),
        status: z.enum(["active", "archived"]).default("active"),
      });
      export type CourseCreateInput = z.infer<typeof courseCreateSchema>;

      export const courseUpdateSchema = courseCreateSchema.partial();
      export type CourseUpdateInput = z.infer<typeof courseUpdateSchema>;

      export const courseListQuerySchema = z.object({
        search: z.string().trim().max(100).optional().or(z.literal("")),
        status: z.enum(["active", "archived"]).optional(),
      });
      export type CourseListQuery = z.infer<typeof courseListQuerySchema>;
      ```

      Files: `lib/server/validation.ts`
      Verify: `npm run build` — zero TypeScript errors.

- [ ] 3. Create `lib/server/course-service.ts` with `listCourses`, `getCourse`, `createCourse`, `updateCourse`, `deleteCourse`.

      Follow `exam-service.ts` as the structural pattern:
      - Import `CourseModel` from `./models`, `AuthenticatedContext` from `./auth`, helpers from `./tenant`, `ApiError` from `./errors`, `ensureMongoConnected` from `./db`.
      - `PublicCourse` interface: `{ id, name, code, description, subjects, durationMonths, feeAmount, status, createdAt, updatedAt }` — all strings/numbers/arrays, no ObjectId.
      - `toPublicCourse(doc)` — converts lean doc to `PublicCourse`.
      - `listCourses(ctx, query)` — `CourseModel.find(withInstituteScope(ctx, filter)).sort({ name: 1 }).lean()`.
        Filter: if `query.search`, use `{ $regex: query.search, $options: "i" }` on `name`.
        If `query.status`, add to filter.
      - `getCourse(ctx, id)` — validates ObjectId, findOne with instituteScope, throws 404 if not found.
      - `createCourse(ctx, input)` — `CourseModel.create({ instituteId: resolveInstituteId(ctx), ...input, createdBy: resolveUserId(ctx) })`, then returns `getCourse`.
      - `updateCourse(ctx, id, input)` — `findOneAndUpdate` with instituteScope, `{ $set: { ...input, updatedBy: resolveUserId(ctx) } }`, `{ new: true }`.
      - `deleteCourse(ctx, id)` — `findOneAndDelete` with instituteScope, throws 404 if not found.

      Files: `lib/server/course-service.ts` (new file)
      Verify: `npm run build` — zero TypeScript errors.

- [ ] 4. Create `app/api/courses/route.ts` (GET list + POST create).

      Follow `app/api/batches/route.ts` exactly:
      ```ts
      const READ_ROLES = ["institute_owner", "admin", "counselor", "teacher", "accountant", "super_admin"];
      const WRITE_ROLES = ["institute_owner", "admin", "super_admin"];

      export async function GET(req: NextRequest) {
        return withApiHandler(async () => {
          const ctx = await requireAuthWithOnboarding();
          if (!READ_ROLES.includes(ctx.role)) throw ApiError.Forbidden("...");
          const query = courseListQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
          return listCourses(ctx, query);
        });
      }

      export async function POST(req: NextRequest) {
        return withApiHandler(async () => {
          const ctx = await requireAuthWithOnboarding();
          if (!WRITE_ROLES.includes(ctx.role)) throw ApiError.Forbidden("...");
          const body = await req.json();
          const parsed = courseCreateSchema.parse(body);
          return createCourse(ctx, parsed);
        });
      }
      ```
      No plan gating on courses — available on all plans (like batches).

      Files: `app/api/courses/route.ts` (new file)
      Verify: `npm run build` — zero TypeScript errors.

- [ ] 5. Create `app/api/courses/[id]/route.ts` (GET + PATCH + DELETE).

      Follow `app/api/batches/[id]/route.ts` exactly — `params` is `Promise<{ id: string }>`, must `await params` before destructuring. Use `getCourse`, `updateCourse`, `deleteCourse` from course-service.

      Files: `app/api/courses/[id]/route.ts` (new file)
      Verify: `npm run build` — zero TypeScript errors.

- [ ] 6. Create `app/(dashboard)/courses/page.tsx` — Courses list page with create/edit/delete modal.

      Match `batches/page.tsx` styling exactly. Key specifics:

      **ApICourse interface:**
      ```ts
      interface ApiCourse {
        id: string; name: string; code: string | null; description: string | null;
        subjects: string[]; durationMonths: number | null; feeAmount: number;
        status: "active" | "archived"; createdAt: string;
      }
      ```

      **Header:**
      - Title: "Courses"
      - Subtitle: "Manage your course catalogue and fee structures"
      - Right: search input + "Add Course" button (PiPlus icon)

      **No plan gate** — courses are available on all plans.

      **Card grid** (`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4`):
      Each card shows:
      - Course name (font-heading font-600)
      - Code badge if present (badge badge-info text-[10px])
      - Status badge (badge-success for active, badge-neutral for archived)
      - Subjects as comma-separated text or individual badges
      - Duration: `{durationMonths} months` if present
      - Fee: `₹{feeAmount.toLocaleString('en-IN')}` (or "No fee" if 0)
      - "Edit" button at card bottom

      **Single modal for create + edit** (controlled by `editingCourse: ApiCourse | null` and `showModal: boolean`):
      Fields: Course Name*, Code, Description, Subjects (comma-separated text input → split/join on save), Duration (months, number), Fee Amount (₹, number), Status (select: active/archived).
      Delete button in edit mode (with `confirm()` dialog, only shown when editing an existing course).

      **Client-side search** filters by name or code (case-insensitive includes check on the fetched list).

      **Empty state:** PiBook icon, "No courses yet", "Create your first course..." text, Add Course button.

      **Fetch pattern:** `useCallback` + `useEffect` with debounce like batches page.
      POST to `/api/courses`, PATCH to `/api/courses/${id}`, DELETE to `/api/courses/${id}`.

      **Imports needed:**
      ```tsx
      import { PiBook, PiPlus, PiMagnifyingGlass, PiX, PiPencilSimple, PiTrash } from "react-icons/pi";
      import { Button } from "@/components/ui/button";
      import { Input } from "@/components/ui/input";
      import { useAuth } from "@/lib/auth";
      import { cn } from "@/lib/utils";
      ```

      Files: `app/(dashboard)/courses/page.tsx` (new file)
      Verify: `npm run build` — zero TypeScript errors.

- [ ] 7. Create `app/api/results/route.ts` — GET-only results aggregation endpoint.

      ```ts
      const READ_ROLES = ["institute_owner", "admin", "teacher", "super_admin"];

      export async function GET(req: NextRequest) {
        return withApiHandler(async () => {
          const ctx = await requireAuthWithOnboarding();
          if (!READ_ROLES.includes(ctx.role)) throw ApiError.Forbidden("...");
          if (!hasPlanFeature(ctx.institute.subscriptionPlan, ctx.institute.subscriptionStatus,
              ctx.institute.subscriptionExpiresAt, "examsAndResults")) {
            throw ApiError.Forbidden("Tests & Results is locked on this plan.", { code: "E_PLAN_LIMIT_REACHED" });
          }
          const batchId = new URL(req.url).searchParams.get("batchId") || undefined;
          return getResults(ctx, batchId);
        });
      }
      ```

      `getResults(ctx, batchId?)` function in a new `lib/server/results-service.ts`:
      - Fetches `ExamModel.find(withInstituteScope(ctx, batchFilter)).populate("batchId", "name").sort({ examDate: -1 }).limit(200).lean()`
      - Fetches `StudentModel.find(withInstituteScope(ctx, {})).select("_id firstName lastName").lean()` — builds `Map<string, string>` of `id → fullName`
      - Maps each exam → `{ examId, examTitle, subject, batchId, batchName, examDate, totalMarks, passingMarks, results: [...] }`
        Each result row: `{ studentId, studentName (from map, fallback "Student"), marksObtained, isAbsent, percent, passed }`
        percent = `isAbsent ? null : Math.round((marksObtained / totalMarks) * 100)`
        passed = `!isAbsent && marksObtained >= passingMarks`
      - Computes summary: `totalExams`, `totalStudentsAssessed` (unique studentIds across all results, excluding absent), `averageScore` (avg percent across all non-absent results, 1 decimal), `passRate` (% of non-absent results that passed, 1 decimal)
      - Returns `{ exams, summary }`

      Files: `lib/server/results-service.ts` (new), `app/api/results/route.ts` (new)
      Verify: `npm run build` — zero TypeScript errors.

- [ ] 8. Create `app/(dashboard)/results/page.tsx` — Results analytics page.

      **Plan gate** — same pattern as exams page:
      ```tsx
      if (hydrated && !hasPlanFeature(..., "examsAndResults")) {
        return <PlanLockCard title="Results is a Paid Feature" description="..." requiredPlanLabel="Starter Plan (₹50/mo) & Above" />;
      }
      ```

      **Header:**
      - Title: "Results"
      - Subtitle: "Student performance across all tests and batches"
      - No create button (read-only page)

      **Summary stats bar** (4 cards, same style as exams page metrics row):
      Total Tests | Total Students Assessed | Avg Score % | Pass Rate %

      **Batch filter dropdown:** `<CustomSelect>` populated from unique batches in returned data. "All Batches" default option.

      **Results table** (sorted date desc, filtered by selected batch):
      Columns: Student Name | Batch | Test Name | Subject | Date | Marks (X/Y) | % | Pass/Fail badge
      - Pass badge: `badge-success`, Fail badge: `badge-danger`, Absent: `badge-neutral`
      - Date formatted with `formatDate` from `@/lib/utils`

      **Top Performers section** (compute client-side):
      Filter non-absent results, group by studentId, compute average percent, take top 5.
      Show as a horizontal leaderboard row: rank medal emoji (🥇🥈🥉4 5), student name, avg score %.

      **Empty state:** PiTrophy icon, "No results yet", link to Tests page.

      **Loading state:** spinner (matches batches/exams pattern).

      **Data fetch:** `useEffect` → `GET /api/results?batchId=...` (pass batchId when filter selected, otherwise no param). Refetch when batch filter changes.

      **Imports:**
      ```tsx
      import { PiTrophy, PiMagnifyingGlass } from "react-icons/pi";
      import { Button } from "@/components/ui/button";
      import { CustomSelect } from "@/components/ui/custom-select";
      import { useAuth } from "@/lib/auth";
      import { hasPlanFeature } from "@/lib/plans";
      import { PlanLockCard } from "@/components/billing/PlanLockCard";
      import { cn, formatDate } from "@/lib/utils";
      ```

      Files: `app/(dashboard)/results/page.tsx` (new file)
      Verify: `npm run build` — zero TypeScript errors.

- [ ] 9. Update `components/shared/Sidebar.tsx` — split nav items.

      **Add `PiChartBar` to the import line** (it is not currently imported):
      Change:
      ```tsx
      import {
        PiGauge, PiUsers, PiStudent, PiCalendarBlank,
        PiCurrencyInr, PiCheckSquare, PiExam, PiChalkboardTeacher,
        PiChatTeardropDots, PiChartLine, PiGearSix, PiCaretLeft,
        PiCaretRight, PiSignOut, PiBook,
        PiMegaphone, PiClockCountdown, PiLockKey,
      } from "react-icons/pi";
      ```
      To:
      ```tsx
      import {
        PiGauge, PiUsers, PiStudent, PiCalendarBlank,
        PiCurrencyInr, PiCheckSquare, PiExam, PiChalkboardTeacher,
        PiChatTeardropDots, PiChartLine, PiGearSix, PiCaretLeft,
        PiCaretRight, PiSignOut, PiBook, PiChartBar,
        PiMegaphone, PiClockCountdown, PiLockKey,
      } from "react-icons/pi";
      ```

      **In `ALL_NAV_ITEMS`, replace:**
      ```tsx
      { label: "Batches & Courses", href: "/batches", icon: <PiCalendarBlank size={18} /> },
      ```
      With TWO items:
      ```tsx
      { label: "Batches",  href: "/batches", icon: <PiCalendarBlank size={18} /> },
      { label: "Courses",  href: "/courses", icon: <PiBook size={18} /> },
      ```

      **Replace:**
      ```tsx
      {
        label: "Tests & Results",
        href: "/exams",
        icon: <PiExam size={18} />,
        requiredFeature: "examsAndResults",
        recommendedPlan: "starter",
        lockDescription: "Tests & Results module Starter plan ...",
      },
      ```
      With TWO items:
      ```tsx
      {
        label: "Tests",
        href: "/exams",
        icon: <PiExam size={18} />,
        requiredFeature: "examsAndResults",
        recommendedPlan: "starter",
        lockDescription: "Tests module is available from the Starter plan (₹50/mo) and above.",
      },
      {
        label: "Results",
        href: "/results",
        icon: <PiChartBar size={18} />,
        requiredFeature: "examsAndResults",
        recommendedPlan: "starter",
        lockDescription: "Results & analytics are available from the Starter plan (₹50/mo) and above.",
      },
      ```

      **Study Material stays between Tests and Courses** — maintain original ordering. Final order after change:
      Dashboard → Follow-ups → Leads → Students → **Batches** → **Courses** → Fees (section: Academic) → Attendance → **Tests** → **Results** → Study Material → Faculty → Announcements (section: Manage) → Communication → Reports → Settings

      Files: `components/shared/Sidebar.tsx`
      Verify: `npm run build` — zero TypeScript errors.

- [ ] 10. Update `lib/auth.tsx` — add `/courses` and `/results` to `ROLE_NAV`.

       Roles that currently have `/batches`: `super_admin`, `institute_owner`, `admin`, `teacher`.
       Add `/courses` to those same four roles.

       Roles that currently have `/exams`: `super_admin`, `institute_owner`, `admin`, `teacher`.
       Add `/results` to those same four roles.

       `counselor` and `accountant` do NOT get either new route — keep unchanged.

       Final ROLE_NAV entries for affected roles:
       ```ts
       super_admin:     [..., "/batches", "/courses", ..., "/exams", "/results", ...]
       institute_owner: [..., "/batches", "/courses", ..., "/exams", "/results", ...]
       admin:           [..., "/batches", "/courses", ..., "/exams", "/results", ...]
       teacher:         [..., "/batches", "/courses", "/attendance", "/exams", "/results", "/materials"]
       ```

       Files: `lib/auth.tsx`
       Verify: `npm run build` — zero TypeScript errors.

- [ ] 11. Final build verification.

       Run `npm run build` from the workspace root. Confirm zero TypeScript errors and zero build failures. Leave all changes uncommitted.

       Files: (none — verification only)
       Verify: `npm run build` exits with code 0.

---

## Gotchas & Notes

1. **`PiBook` is already in Sidebar** (used for Study Material) — using it for Courses too is fine since they appear as different nav items with different labels. The icon is just a visual cue.

2. **`PiChartBar` must be imported** — it is not in Sidebar's current import. If `PiChartBar` doesn't exist in the installed `react-icons` version (react-icons v5.6.0), use `PiChartLineUp` or `PiPresentationChart` as a fallback — both are present in pi set. Verify by checking `node_modules/react-icons/pi/index.js` before using.

3. **No middleware.ts change needed** — the middleware only blocks unauthenticated access generically; it does not maintain an allowlist of dashboard routes. `/courses` and `/results` are automatically protected once they fall under the session-required paths.

4. **No `Batch` model change** — the investigation found `Batch.course` is a plain string. The plan does NOT link `Course` to `Batch`. Courses are standalone entities. This keeps the diff minimal and avoids breaking existing batch functionality.

5. **`hasPlanFeature` import in results route** — import from `@/lib/plans`, same as `app/api/exams/route.ts`.

6. **Zod v4 note** — the project uses `zod: "^4.4.3"`. `.toUpperCase()` does not exist as a Zod method. Instead, transform code as: `code: z.string().trim().max(30).optional().or(z.literal("")).transform(v => v ? v.toUpperCase() : v)` — but this complicates partial updates. Simpler: skip the transform in the Zod schema; handle uppercasing in the service layer with `.toUpperCase()` before saving, or rely on Mongoose's `uppercase: true` on the schema field.

7. **`subjects` field** — the page accepts a comma-separated string input but the API and model store `string[]`. The page must split on comma and trim before POSTing: `subjects: formData.subjectsText.split(",").map(s => s.trim()).filter(Boolean)`.
