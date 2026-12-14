import { z } from "zod";
import { LEAD_STATUSES, LEAD_SCORES, LEAD_SOURCES, STUDENT_STATUSES, STUDENT_GENDERS, BATCH_STATUSES, FEE_STATUSES, PAYMENT_MODES, ATTENDANCE_STATUSES } from "./models";

export const emailSchema = z
  .string()
  .trim()
  .email({ message: "Invalid email address" });

export const passwordSchema = z
  .string()
  .min(8, { message: "Password must be at least 8 characters long" })
  .max(256, { message: "Password is too long" });

export const instituteNameSchema = z
  .string()
  .trim()
  .min(2, { message: "Institute name must be at least 2 characters" })
  .max(120, { message: "Institute name must be 120 characters or fewer" });

export const personNameSchema = z
  .string()
  .trim()
  .min(2, { message: "Name must be at least 2 characters" })
  .max(120, { message: "Name must be 120 characters or fewer" });

export const slugSchema = z
  .string()
  .trim()
  .min(3, { message: "Slug must be at least 3 characters" })
  .max(60, { message: "Slug must be 60 characters or fewer" })
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message:
      "Slug must contain only lowercase letters, numbers, and single hyphens between words.",
  });

export const instituteSignupInputSchema = z
  .object({
    name: personNameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: passwordSchema,
    instituteName: instituteNameSchema,
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, { message: "Enter the 6-digit OTP sent to your email." }),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Passwords do not match.",
        path: ["confirmPassword"],
      });
    }
  });

export type InstituteSignupInput = z.infer<typeof instituteSignupInputSchema>;

export const loginInputSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { message: "Password is required" }),
  otp: z.string().trim().optional(),
});

export type LoginInput = z.infer<typeof loginInputSchema>;

export const strongPasswordSchema = passwordSchema
  .regex(/[A-Z]/, { message: "At least one uppercase letter required." })
  .regex(/[a-z]/, { message: "At least one lowercase letter required." })
  .regex(/\d/, { message: "At least one digit required." })
  .regex(/[^A-Za-z0-9]/, {
    message: "At least one special character required.",
  });

// ── Institute Profile Update (PATCH /api/institute/profile) ───────────────────
// All fields optional — partial update.
export const instituteProfileUpdateSchema = z.object({
  name: instituteNameSchema.optional(),
  phone: z.string().trim().max(30, { message: "Phone must be 30 characters or fewer" }).optional(),
  supportEmail: emailSchema.optional(),
  website: z.string().trim().max(2048, { message: "Website URL is too long" }).optional(),
  address: z.string().trim().max(1024, { message: "Address is too long" }).optional(),
  logoUrl: z.string().max(15000000).optional().or(z.literal("")),
});

export type InstituteProfileUpdateInput = z.infer<typeof instituteProfileUpdateSchema>;

// ── Onboarding Completion (POST /api/institute/onboarding) ─────────────────────
// Required fields to complete institute setup.
export const onboardingCompleteSchema = z.object({
  name: instituteNameSchema,
  phone: z.string().trim().min(7, { message: "Phone number is too short" }).max(30, { message: "Phone must be 30 characters or fewer" }),
  supportEmail: emailSchema,
  address: z.string().trim().min(5, { message: "Address is too short" }).max(1024, { message: "Address is too long" }),
  website: z.string().trim().max(200).optional().or(z.literal("")),
  category: z.string().trim().max(100).optional().or(z.literal("")),
  logoUrl: z.string().max(15000000).optional().or(z.literal("")),
});

export type OnboardingCompleteInput = z.infer<typeof onboardingCompleteSchema>;

// ── Lead Schemas ──────────────────────────────────────────────────────────────

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

export const leadCreateSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(200, "Name is too long."),
  phone: z.string().trim().min(7, "Phone number is too short.").max(30, "Phone number is too long."),
  email: z.string().trim().email("Invalid email.").max(254).optional().or(z.literal("")),
  course: z.string().trim().max(200, "Course/stream is too long.").optional().or(z.literal("")),
  source: z.enum(LEAD_SOURCES as unknown as [string, ...string[]]).default("other"),
  status: z.enum(LEAD_STATUSES as unknown as [string, ...string[]]).default("new_enquiry"),
  score: z.enum(LEAD_SCORES as unknown as [string, ...string[]]).default("warm"),
  notes: z.string().trim().max(4000, "Notes are too long.").optional().or(z.literal("")),
  assignedTo: z.string().regex(objectIdPattern, "Invalid user ID.").optional().or(z.literal("")),
  nextFollowUpAt: z.coerce.date().optional().or(z.literal("")),
});

export type LeadCreateInput = z.infer<typeof leadCreateSchema>;

export const leadUpdateSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  phone: z.string().trim().min(7).max(30).optional(),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
  course: z.string().trim().max(200).optional().or(z.literal("")),
  source: z.enum(LEAD_SOURCES as unknown as [string, ...string[]]).optional(),
  status: z.enum(LEAD_STATUSES as unknown as [string, ...string[]]).optional(),
  score: z.enum(LEAD_SCORES as unknown as [string, ...string[]]).optional(),
  notes: z.string().trim().max(4000).optional().or(z.literal("")),
  assignedTo: z.string().regex(objectIdPattern, "Invalid user ID.").optional().nullable(),
  nextFollowUpAt: z.coerce.date().optional().nullable(),
});

export type LeadUpdateInput = z.infer<typeof leadUpdateSchema>;

export const leadListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional().or(z.literal("")),
  status: z.enum(LEAD_STATUSES as unknown as [string, ...string[]]).optional(),
  source: z.enum(LEAD_SOURCES as unknown as [string, ...string[]]).optional(),
  score: z.enum(LEAD_SCORES as unknown as [string, ...string[]]).optional(),
  assignedTo: z.string().regex(objectIdPattern).optional().or(z.literal("")),
  sortBy: z.enum(["createdAt", "name", "updatedAt"]).default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
});

export type LeadListQuery = z.infer<typeof leadListQuerySchema>;

// ── Student Schemas ───────────────────────────────────────────────────────────

export const studentDocumentSchema = z.object({
  id: z.string().default(() => Math.random().toString(36).slice(2, 10)),
  title: z.string().trim().max(200).optional().or(z.literal("")),
  name: z.string().trim().max(200).optional().or(z.literal("")),
  type: z.string().trim().max(100).optional().or(z.literal("")),
  fileType: z.string().trim().max(100).optional().or(z.literal("")),
  fileUrl: z.string().max(15000000).optional().or(z.literal("")),
  url: z.string().max(15000000).optional().or(z.literal("")),
  fileSize: z.string().max(50).optional(),
  studentId: z.string().optional(),
  uploadedAt: z.coerce.date().optional(),
});

export const studentCreateSchema = z.object({
  photoUrl:          z.string().max(15000000).optional().or(z.literal("")),
  avatar:            z.string().max(15000000).optional().or(z.literal("")),
  avatarUrl:         z.string().max(15000000).optional().or(z.literal("")),
  profileImage:      z.string().max(15000000).optional().or(z.literal("")),
  profilePictureUrl: z.string().max(15000000).optional().or(z.literal("")),
  documents:         z.array(studentDocumentSchema).optional(),
  portalAccess:     z.boolean().optional(),
  portalEmail:      z.string().trim().email("Invalid email.").max(254).optional().or(z.literal("")),
  portalPassword:   strongPasswordSchema.optional().or(z.literal("")),
  firstName:        z.string().trim().min(1, "First name is required.").max(100, "First name is too long."),
  lastName:         z.string().trim().min(1, "Last name is required.").max(100, "Last name is too long."),
  phone:            z.string().trim().min(7, "Phone number is too short.").max(30, "Phone number is too long."),
  email:            z.string().trim().email("Invalid email.").max(254).optional().or(z.literal("")),
  dateOfBirth:      z.coerce.date().optional().or(z.literal("")),
  gender:           z.enum(STUDENT_GENDERS as unknown as [string, ...string[]]).optional(),
  address:          z.string().trim().max(1024, "Address is too long.").optional().or(z.literal("")),
  guardianName:     z.string().trim().max(200, "Guardian name is too long.").optional().or(z.literal("")),
  guardianPhone:    z.string().trim().max(30, "Guardian phone is too long.").optional().or(z.literal("")),
  guardianRelation: z.string().trim().max(100, "Guardian relation is too long.").optional().or(z.literal("")),
  stream:           z.string().trim().max(200, "Stream is too long.").optional().or(z.literal("")),
  board:            z.string().trim().max(100, "Board is too long.").optional().or(z.literal("")),
  status:           z.enum(STUDENT_STATUSES as unknown as [string, ...string[]]).default("active"),
  source:           z.enum(LEAD_SOURCES as unknown as [string, ...string[]]).optional(),
  admissionDate:    z.coerce.date().optional().or(z.literal("")),
  leadId:           z.string().regex(objectIdPattern, "Invalid lead ID.").optional().or(z.literal("")),
  notes:            z.string().trim().max(4000, "Notes are too long.").optional().or(z.literal("")),
  admissionNumber:  z.string().trim().max(50, "Admission number is too long.").optional().or(z.literal("")),
});

export type StudentCreateInput = z.infer<typeof studentCreateSchema>;

export const studentUpdateSchema = z.object({
  photoUrl:          z.string().max(15000000).optional().nullable().or(z.literal("")),
  avatar:            z.string().max(15000000).optional().nullable().or(z.literal("")),
  avatarUrl:         z.string().max(15000000).optional().nullable().or(z.literal("")),
  profileImage:      z.string().max(15000000).optional().nullable().or(z.literal("")),
  profilePictureUrl: z.string().max(15000000).optional().nullable().or(z.literal("")),
  documents:         z.array(studentDocumentSchema).optional(),
  portalAccess:     z.boolean().optional(),
  portalEmail:      z.string().trim().email("Invalid email.").max(254).optional().or(z.literal("")),
  portalPassword:   z.string().min(4).max(100).optional().or(z.literal("")),
  firstName:        z.string().trim().min(1).max(100).optional(),
  lastName:         z.string().trim().min(1).max(100).optional(),
  phone:            z.string().trim().min(7).max(30).optional(),
  email:            z.string().trim().email().max(254).optional().or(z.literal("")),
  dateOfBirth:      z.coerce.date().optional().nullable(),
  gender:           z.enum(STUDENT_GENDERS as unknown as [string, ...string[]]).optional().nullable(),
  address:          z.string().trim().max(1024).optional().or(z.literal("")),
  guardianName:     z.string().trim().max(200).optional().or(z.literal("")),
  guardianPhone:    z.string().trim().max(30).optional().or(z.literal("")),
  guardianRelation: z.string().trim().max(100).optional().or(z.literal("")),
  stream:           z.string().trim().max(200).optional().or(z.literal("")),
  board:            z.string().trim().max(100).optional().or(z.literal("")),
  status:           z.enum(STUDENT_STATUSES as unknown as [string, ...string[]]).optional(),
  source:           z.enum(LEAD_SOURCES as unknown as [string, ...string[]]).optional(),
  admissionDate:    z.coerce.date().optional().nullable(),
  notes:            z.string().trim().max(4000).optional().or(z.literal("")),
});

export type StudentUpdateInput = z.infer<typeof studentUpdateSchema>;

export const studentListQuerySchema = z.object({
  page:    z.coerce.number().int().min(1).default(1),
  limit:   z.coerce.number().int().min(1).max(100).default(20),
  search:  z.string().trim().max(200).optional().or(z.literal("")),
  status:  z.enum(STUDENT_STATUSES as unknown as [string, ...string[]]).optional(),
  sortBy:  z.enum(["createdAt", "admissionDate", "firstName", "lastName", "updatedAt"]).default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
});

export type StudentListQuery = z.infer<typeof studentListQuerySchema>;

// ── Lead Convert Schema ───────────────────────────────────────────────────────

export const leadConvertSchema = z.object({
  firstName:        z.string().trim().min(1, "First name is required.").max(100),
  lastName:         z.string().trim().min(1, "Last name is required.").max(100),
  phone:            z.string().trim().min(7, "Phone is required.").max(30),
  email:            z.string().trim().email("Invalid email.").max(254).optional().or(z.literal("")),
  admissionDate:    z.coerce.date().optional(),
  stream:           z.string().trim().max(200).optional().or(z.literal("")),
  board:            z.string().trim().max(100).optional().or(z.literal("")),
  guardianName:     z.string().trim().max(200).optional().or(z.literal("")),
  guardianPhone:    z.string().trim().max(30).optional().or(z.literal("")),
  guardianRelation: z.string().trim().max(100).optional().or(z.literal("")),
  notes:            z.string().trim().max(4000).optional().or(z.literal("")),
});

export type LeadConvertInput = z.infer<typeof leadConvertSchema>;


// ── Batch Schemas ─────────────────────────────────────────────────────────────

export const batchCreateSchema = z.object({
  name: z.string().trim().min(1, "Batch name is required.").max(120),
  code: z.string().trim().max(50).optional().or(z.literal("")),
  course: z.string().trim().min(1, "Course is required.").max(150),
  stream: z.string().trim().max(100).optional().or(z.literal("")),
  subject: z.string().trim().max(150).optional().or(z.literal("")),
  timing: z.string().trim().max(100).optional().or(z.literal("")),
  daysOfWeek: z.array(z.string()).default([]),
  roomNumber: z.string().trim().max(50).optional().or(z.literal("")),
  maxCapacity: z.coerce.number().int().min(1).default(40),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  status: z.enum(BATCH_STATUSES as unknown as [string, ...string[]]).default("active"),
  facultyId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid faculty ID").optional().or(z.literal("")),
});
export type BatchCreateInput = z.infer<typeof batchCreateSchema>;

export const batchUpdateSchema = z.object({
  name: z.string().trim().min(1, "Batch name is required.").max(120).optional(),
  code: z.string().trim().max(50).optional().or(z.literal("")),
  course: z.string().trim().min(1, "Course is required.").max(150).optional(),
  stream: z.string().trim().max(100).optional().or(z.literal("")),
  subject: z.string().trim().max(150).optional().or(z.literal("")),
  timing: z.string().trim().max(100).optional().or(z.literal("")),
  // No default — absent field stays undefined so the service skips it in $set
  daysOfWeek: z.array(z.string()).optional(),
  roomNumber: z.string().trim().max(50).optional().or(z.literal("")),
  // No default — absent field stays undefined so the service skips it in $set
  maxCapacity: z.coerce.number().int().min(1).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  // No default — absent field stays undefined so the service skips it in $set
  status: z.enum(BATCH_STATUSES as unknown as [string, ...string[]]).optional(),
  facultyId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid faculty ID").optional().or(z.literal("")),
});
export type BatchUpdateInput = z.infer<typeof batchUpdateSchema>;

export const batchListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  search: z.string().trim().max(100).optional().or(z.literal("")),
  status: z.enum(BATCH_STATUSES as unknown as [string, ...string[]]).optional(),
});
export type BatchListQuery = z.infer<typeof batchListQuerySchema>;

export const batchEnrollStudentSchema = z.object({
  studentIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid student ID")).min(1, "At least one student is required."),
});

// ── Fee Schemas ───────────────────────────────────────────────────────────────

export const feeAssignSchema = z.object({
  studentId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid student ID"),
  batchId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid batch ID").optional().or(z.literal("")),
  academicYear: z.string().trim().default("2025-2026"),
  totalAmount: z.coerce.number().min(0, "Total amount cannot be negative."),
  discountAmount: z.coerce.number().min(0).default(0),
  installmentsCount: z.coerce.number().int().min(1).max(12).default(1),
  firstDueDate: z.coerce.date().optional(),
});
export type FeeAssignInput = z.infer<typeof feeAssignSchema>;

export const feePaymentSchema = z.object({
  studentId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid student ID"),
  amount: z.coerce.number().min(1, "Payment amount must be at least 1."),
  paymentMode: z.enum(PAYMENT_MODES as unknown as [string, ...string[]]),
  transactionRef: z.string().trim().max(100).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
  paidDate: z.coerce.date().optional(),
});
export type FeePaymentInput = z.infer<typeof feePaymentSchema>;

export const feeListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  search: z.string().trim().max(100).optional().or(z.literal("")),
  status: z.enum(FEE_STATUSES as unknown as [string, ...string[]]).optional(),
  defaultersOnly: z.coerce.boolean().optional(),
});
export type FeeListQuery = z.infer<typeof feeListQuerySchema>;

// ── Attendance Schemas ────────────────────────────────────────────────────────

export const attendanceSaveSchema = z.object({
  batchId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid batch ID"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  records: z.array(
    z.object({
      studentId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid student ID"),
      status: z.enum(ATTENDANCE_STATUSES as unknown as [string, ...string[]]),
      remarks: z.string().trim().max(200).optional(),
    })
  ),
});
export type AttendanceSaveInput = z.infer<typeof attendanceSaveSchema>;

export const attendanceHolidaySchema = z.object({
  batchId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid batch ID"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  name: z.string().trim().min(1, "Holiday name is required.").max(100),
});
export type AttendanceHolidayInput = z.infer<typeof attendanceHolidaySchema>;

export const attendanceHolidayDeleteSchema = attendanceHolidaySchema.pick({ batchId: true, date: true });
export type AttendanceHolidayDeleteInput = z.infer<typeof attendanceHolidayDeleteSchema>;

export const attendanceQuerySchema = z.object({
  batchId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid batch ID"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD").optional(),
  month: z.string().regex(/^\d{4}-\d{2}$/, "Month must be YYYY-MM").optional(),
});

// ── Exam Schemas ──────────────────────────────────────────────────────────────

export const examCreateSchema = z.object({
  batchId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid batch ID"),
  title: z.string().trim().min(1, "Title is required.").max(150),
  subject: z.string().trim().min(1, "Subject is required.").max(100),
  examDate: z.coerce.date().default(() => new Date()),
  totalMarks: z.coerce.number().min(1, "Total marks must be at least 1."),
  passingMarks: z.coerce.number().min(0, "Passing marks cannot be negative."),
}).refine((data) => data.passingMarks <= data.totalMarks, {
  message: "Passing marks cannot exceed total marks.",
  path: ["passingMarks"],
});
export type ExamCreateInput = z.infer<typeof examCreateSchema>;

export const examUpdateSchema = z.object({
  batchId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid batch ID").optional(),
  title: z.string().trim().min(1, "Title is required.").max(150).optional(),
  subject: z.string().trim().min(1, "Subject is required.").max(100).optional(),
  examDate: z.coerce.date().optional(),
  totalMarks: z.coerce.number().min(1, "Total marks must be at least 1.").optional(),
  passingMarks: z.coerce.number().min(0, "Passing marks cannot be negative.").optional(),
});

export const examMarksSubmitSchema = z.object({
  results: z.array(
    z.object({
      studentId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid student ID"),
      marksObtained: z.coerce.number().min(0),
      isAbsent: z.boolean().default(false),
      remarks: z.string().trim().max(200).optional(),
    })
  ),
});
export type ExamMarksSubmitInput = z.infer<typeof examMarksSubmitSchema>;

export const studentPasswordResetSchema = z.object({
  newPassword: z.string().min(8, "Password must be at least 8 characters.").max(100, "Password is too long."),
});

export type StudentPasswordResetInput = z.infer<typeof studentPasswordResetSchema>;

// ── Study Material Schemas ─────────────────────────────────────────────────

export const MATERIAL_TYPES_CONST = ["pdf", "ppt", "image", "video", "text", "other"] as const;

export const materialCreateSchema = z.object({
  title: z.string().trim().min(2, "Title is required.").max(200),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  type: z.enum(MATERIAL_TYPES_CONST as unknown as [string, ...string[]]).default("pdf"),
  subject: z.string().trim().max(100).optional().or(z.literal("")),
  batchId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid batch ID").optional().or(z.literal("")),
  fileUrl: z.string().trim().max(5000000).optional().or(z.literal("")),
  youtubeUrl: z.string().trim().max(1000).optional().or(z.literal("")),
  textContent: z.string().trim().max(20000).optional().or(z.literal("")),
  fileName: z.string().trim().max(300).optional().or(z.literal("")),
  fileSize: z.string().trim().max(50).optional().or(z.literal("")),
}).superRefine((data, ctx) => {
  if (data.type === "video" && !data.youtubeUrl) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "YouTube URL is required for video.", path: ["youtubeUrl"] });
  }
  if (data.type === "text" && !data.textContent) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Text content is required.", path: ["textContent"] });
  }
  // File check is done in service after handling multipart file upload, not here
});

export type MaterialCreateInput = z.infer<typeof materialCreateSchema>;

// ── Faculty Schemas ───────────────────────────────────────────────────────────

export const facultyCreateSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(120),
  email: z.string().trim().email("Invalid email address.").max(254),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  role: z.enum(["admin", "counselor", "teacher", "accountant"]).default("teacher"),
  designation: z.string().trim().max(120).optional().or(z.literal("")),
  qualification: z.string().trim().max(150).optional().or(z.literal("")),
  experience: z.string().trim().max(60).optional().or(z.literal("")),
  subjects: z.array(z.string()).default([]),
  photoUrl: z.string().max(2000000).optional().or(z.literal("")),
  tempPassword: z.string().min(6, "Password must be at least 6 characters.").optional(),
});
export type FacultyCreateInput = z.infer<typeof facultyCreateSchema>;

// ── Follow-Up Schemas ────────────────────────────────────────────────────────

export const followupCreateSchema = z.object({
  leadId: z.string().regex(objectIdPattern, "Invalid lead ID.").optional().or(z.literal("")),
  studentId: z.string().regex(objectIdPattern, "Invalid student ID.").optional().or(z.literal("")),
  type: z.enum(["call", "visit", "whatsapp", "email", "note", "meeting"]).default("call"),
  subject: z.string().trim().min(1, "Subject is required.").max(200),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  scheduledAt: z.coerce.date({ message: "Scheduled date is required." }),
  assignedTo: z.string().regex(objectIdPattern, "Invalid user ID.").optional().or(z.literal("")),
});
export type FollowUpCreateInput = z.infer<typeof followupCreateSchema>;

export const followupUpdateSchema = z.object({
  type: z.enum(["call", "visit", "whatsapp", "email", "note", "meeting"]).optional(),
  subject: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  scheduledAt: z.coerce.date().optional(),
  status: z.enum(["pending", "completed", "cancelled"]).optional(),
  outcome: z.string().trim().max(2000).optional().or(z.literal("")),
  assignedTo: z.string().regex(objectIdPattern).optional().nullable(),
});
export type FollowUpUpdateInput = z.infer<typeof followupUpdateSchema>;

export const followupListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["pending", "completed", "cancelled"]).optional(),
  type: z.enum(["call", "visit", "whatsapp", "email", "note", "meeting"]).optional(),
  leadId: z.string().regex(objectIdPattern).optional().or(z.literal("")),
  studentId: z.string().regex(objectIdPattern).optional().or(z.literal("")),
  assignedTo: z.string().regex(objectIdPattern).optional().or(z.literal("")),
  upcoming: z.coerce.boolean().optional(),
  overdue: z.coerce.boolean().optional(),
});
export type FollowUpListQuery = z.infer<typeof followupListQuerySchema>;

// ── Announcement Schemas ─────────────────────────────────────────────────────

export const announcementCreateSchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(200),
  content: z.string().trim().min(1, "Content is required.").max(5000),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  target: z.enum(["all", "students", "staff", "specific_batch", "specific_student"]).default("all"),
  targetBatchId: z.string().regex(objectIdPattern, "Invalid batch ID.").optional().or(z.literal("")),
  targetStudentIds: z.array(z.string().regex(objectIdPattern)).optional(),
  targetUserIds: z.array(z.string().regex(objectIdPattern)).optional(),
  isPinned: z.boolean().default(false),
  expiresAt: z.coerce.date().optional().nullable(),
});
export type AnnouncementCreateInput = z.infer<typeof announcementCreateSchema>;

export const announcementUpdateSchema = announcementCreateSchema.partial();
export type AnnouncementUpdateInput = z.infer<typeof announcementUpdateSchema>;

// ── Batch Transfer Schema ────────────────────────────────────────────────────

export const batchTransferSchema = z.object({
  studentId: z.string().regex(objectIdPattern, "Invalid student ID."),
  toBatchId: z.string().regex(objectIdPattern, "Invalid target batch ID."),
  reason: z.string().trim().max(500).optional().or(z.literal("")),
});
export type BatchTransferInput = z.infer<typeof batchTransferSchema>;

// ── Dropout Schema ───────────────────────────────────────────────────────────

export const dropoutSchema = z.object({
  reason: z.string().trim().min(1, "Reason is required.").max(500),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});
export type DropoutInput = z.infer<typeof dropoutSchema>;

export const rejoinSchema = z.object({
  batchId: z.string().regex(objectIdPattern, "Invalid batch ID.").optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});
export type RejoinInput = z.infer<typeof rejoinSchema>;

// ── Bulk Action Schema ───────────────────────────────────────────────────────

export const bulkLeadActionSchema = z.object({
  ids: z.array(z.string().regex(objectIdPattern)).min(1, "At least one lead is required.").max(100),
  action: z.enum(["delete", "assign", "status", "score"]),
  value: z.string().optional(),
});
export type BulkLeadActionInput = z.infer<typeof bulkLeadActionSchema>;

export const bulkStudentActionSchema = z.object({
  ids: z.array(z.string().regex(objectIdPattern)).min(1, "At least one student is required.").max(100),
  action: z.enum(["delete", "status"]),
  value: z.string().optional(),
});
export type BulkStudentActionInput = z.infer<typeof bulkStudentActionSchema>;

// ── Course Schemas ────────────────────────────────────────────────────────────

export const courseCreateSchema = z.object({
  name: z.string().trim().min(1, "Course name is required.").max(100, "Course name is too long."),
  code: z.string().trim().max(30, "Course code is too long.").optional().or(z.literal("")),
  description: z.string().trim().max(500, "Description is too long.").optional().or(z.literal("")),
  subjects: z.array(z.string().trim()).default([]),
  durationMonths: z.coerce.number().int().min(1).max(60).optional(),
  feeAmount: z.coerce.number().min(0, "Fee amount cannot be negative.").default(0),
  status: z.enum(["active", "archived"]).default("active"),
});
export type CourseCreateInput = z.infer<typeof courseCreateSchema>;

export const courseUpdateSchema = courseCreateSchema.partial();
export type CourseUpdateInput = z.infer<typeof courseUpdateSchema>;

export const courseListQuerySchema = z.object({
  search: z.string().trim().max(200).optional().or(z.literal("")),
  status: z.enum(["active", "archived"]).optional(),
});
export type CourseListQuery = z.infer<typeof courseListQuerySchema>;
