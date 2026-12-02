// ============================================================
// EXPECTO EDUCRM — TYPE DEFINITIONS
// ============================================================

// ── CANONICAL ROLES ─────────────────────────────────────────────────────────
// The single source of truth for roles lives in `@/lib/server/roles.ts`.
// `UserRole` here re-exports the canonical MembershipRole union so that
// domain types (User, Lead, mock data) stay consistent with the auth layer.
//
// "branch_admin" is intentionally NOT in the canonical server-side set.
// The UI branch switcher is a placeholder (see PHASE-1-CODEBASE-AUDIT.md §9)
// and any branch_admin values still present in mock data are treated as
// institute-level "admin" for rendering purposes only — they are never
// created or enforced by the server auth layer.
import type { MembershipRole } from "@/lib/server/roles";

export type UserRole = MembershipRole;

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  super_admin: "Super Admin",
  institute_owner: "Institute Owner",
  admin: "Admin",
  counselor: "Counselor",
  teacher: "Teacher",
  accountant: "Accountant",
  student: "Student",
  parent: "Parent",
};

export type LeadStatus =
  | "new_enquiry"
  | "contacted"
  | "demo_scheduled"
  | "trial_class"
  | "negotiation"
  | "enrolled"
  | "lost";

export type LeadScore = "hot" | "warm" | "cold";

export type LeadSource =
  | "walk_in"
  | "whatsapp"
  | "meta_ads"
  | "google_ads"
  | "referral"
  | "website"
  | "other";

export type FeeStatus = "paid" | "pending" | "overdue" | "partial";

export type AttendanceStatus = "present" | "absent" | "late";

export type StudentStatus = "active" | "inactive" | "dropped" | "alumni";

export type Board = "CBSE" | "ICSE" | "State";

export type Stream =
  | "Class 9"
  | "Class 10"
  | "Class 11 Science"
  | "Class 11 Commerce"
  | "Class 12 Science"
  | "Class 12 Commerce"
  | "JEE Foundation"
  | "JEE Target"
  | "NEET Target";

export type PaymentMode = "cash" | "upi" | "card" | "bank_transfer" | "cheque";

export interface Branch {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  headCount: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  branchId: string;
  avatarInitials: string;
  joinedAt: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  parentPhone: string;
  email?: string;
  interestedStream: Stream;
  board: Board;
  currentClass: string;
  source: LeadSource;
  score: LeadScore;
  status: LeadStatus;
  assignedCounselorId: string;
  daysInStage: number;
  createdAt: string;
  lastContactedAt: string;
  notes: string;
  branchId: string;
}

export interface Batch {
  id: string;
  name: string;
  stream: Stream;
  board: Board;
  subjects: string[];
  facultyIds: string[];
  schedule: BatchSchedule[];
  capacity: number;
  enrolled: number;
  startDate: string;
  endDate: string;
  feeTemplateId: string;
  branchId: string;
  status: "active" | "upcoming" | "completed";
}

export interface BatchSchedule {
  day: "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";
  startTime: string;
  endTime: string;
  subject: string;
}

export interface Student {
  id: string;
  rollNumber: string;
  name: string;
  phone: string;
  email?: string;
  parentName: string;
  parentPhone: string;
  address: string;
  batchId: string;
  stream: Stream;
  board: Board;
  status: StudentStatus;
  feeStatus: FeeStatus;
  attendancePercent: number;
  lastTestScore: number;
  scoreTrend: "up" | "down" | "flat";
  dropoutRisk: "high" | "medium" | "low" | "none";
  dropoutScore: number; // 0–100
  admissionDate: string;
  branchId: string;
  avatarInitials: string;
  documents: StudentDocument[];
}

export interface StudentDocument {
  id: string;
  type: "aadhar" | "photo" | "marksheet" | "other";
  name: string;
  uploadedAt: string;
}

export interface FeeTemplate {
  id: string;
  name: string;
  totalAmount: number;
  installments: FeeInstallment[];
  discountRules: DiscountRule[];
  branchId: string;
}

export interface FeeInstallment {
  number: number;
  amount: number;
  dueDate: string;
  label: string;
}

export interface DiscountRule {
  type: "sibling" | "early_bird" | "scholarship" | "custom";
  label: string;
  discountType: "percent" | "flat";
  value: number;
}

export interface StudentFee {
  id: string;
  studentId: string;
  templateId: string;
  installments: StudentFeeInstallment[];
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
  branchId: string;
}

export interface StudentFeeInstallment {
  number: number;
  label: string;
  amount: number;
  dueDate: string;
  paidDate?: string;
  status: FeeStatus;
  receiptNumber?: string;
  paymentMode?: PaymentMode;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  batchId: string;
  date: string;
  status: AttendanceStatus;
  markedById: string;
}

export interface Exam {
  id: string;
  name: string;
  batchId: string;
  subjects: string[];
  date: string;
  maxMarks: number;
  weightage: number;
  chaptersCovers: string[];
  branchId: string;
}

export interface ExamResult {
  id: string;
  examId: string;
  studentId: string;
  marksObtained: number;
  rank: number;
  percentile: number;
}

export interface Faculty {
  id: string;
  name: string;
  phone: string;
  email: string;
  subjects: string[];
  batchIds: string[];
  weeklyHours: number;
  joinedAt: string;
  branchId: string;
  avatarInitials: string;
  rating: number;
}

export interface CommunicationTemplate {
  id: string;
  name: string;
  category:
    | "fee_reminder"
    | "absent_alert"
    | "result_share"
    | "announcement"
    | "promotional";
  channel: "whatsapp" | "sms";
  body: string;
  variables: string[];
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  type: "info" | "success" | "warning" | "danger";
  read: boolean;
  createdAt: string;
}

// Dashboard metric types
export interface KpiMetric {
  label: string;
  value: number | string;
  change: number; // percent change
  changeDirection: "up" | "down" | "flat";
  isMonetary?: boolean;
  suffix?: string;
  link: string;
}

export interface FeeDefaulter {
  studentId: string;
  name: string;
  amount: number;
  daysOverdue: number;
  phone: string;
  batchName: string;
}
