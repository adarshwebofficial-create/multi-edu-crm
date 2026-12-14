import mongoose, { Schema, Document, Model } from "mongoose";
import {
  AccountStatus,
  ACCOUNT_STATUSES,
  InstituteStatus,
  INSTITUTE_STATUSES,
  MembershipStatus,
  MEMBERSHIP_STATUSES,
  MembershipRole,
  ALL_MEMBERSHIP_ROLES,
} from "./roles";

export interface IUser extends Document {
  name: string;
  email: string;
  emailNormalized: string;
  passwordHash: string;
  status: AccountStatus;
  tokenVersion: number; // Increment to revoke all sessions
  avatarInitials?: string;
  phone?: string;
  photoUrl?: string;
  designation?: string;
  qualification?: string;
  experience?: string;
  subjects?: string[];
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IInstitute extends Document {
  name: string;
  slug: string;
  status: InstituteStatus;
  logoUrl?: string;
  phone?: string;
  supportEmail?: string;
  website?: string;
  address?: string;
  onboardingCompleted: boolean;
  subscriptionPlan?: "free_trial" | "starter" | "growth" | "enterprise";
  subscriptionStatus?: "trial" | "active" | "expired" | "grace_period";
  subscriptionExpiresAt?: Date;
  subscriptionBillingCycle?: "monthly" | "annual";
  /**
   * Set the first time the owner commits to a plan on /subscribe
   * (free-trial activation or UTR submission). While this is unset the
   * institute is treated as "has not chosen a plan yet" and is routed
   * through /subscribe by the dashboard gate.
   */
  subscriptionSelectedAt?: Date;
  storageUsedBytes?: number;
  whatsappAlerts?: {
    absentAlert?: { enabled: boolean; delayMinutes: number; delayDays: number };
    resultAlert?: { enabled: boolean; delayMinutes: number; delayDays: number };
    feeReceiptAlert?: { enabled: boolean; delayMinutes: number; delayDays: number };
    feeOverdueAlert?: { enabled: boolean; delayMinutes: number; delayDays: number };
    leadWelcomeAlert?: { enabled: boolean; delayMinutes: number; delayDays: number };
    importWelcomeAlert?: { enabled: boolean; delayMinutes: number; delayDays: number };
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface IMembership extends Document {
  userId: mongoose.Types.ObjectId;
  instituteId: mongoose.Types.ObjectId;
  role: MembershipRole;
  status: MembershipStatus;
  lastActiveAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const USER_SCHEMA_DEFAULTS = {
  status: "pending" as AccountStatus,
  timestamps: true,
};

const INSTITUTE_SCHEMA_DEFAULTS = {
  status: "pending" as InstituteStatus,
  timestamps: true,
};

const MEMBERSHIP_SCHEMA_DEFAULTS = {
  status: "active" as MembershipStatus,
  timestamps: true,
};

const UserSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, "User name is required."],
      trim: true,
      minlength: [2, "User name must be at least 2 characters."],
      maxlength: [120, "User name cannot exceed 120 characters."],
      index: true,
    },
    email: {
      type: String,
      required: [true, "Email is required."],
      trim: true,
      maxlength: [254, "Email is too long."],
    },
    emailNormalized: {
      type: String,
      required: true,
      unique: true,
      index: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: [true, "Password hash is required."],
      select: false,
    },
    status: {
      type: String,
      enum: {
        values: ACCOUNT_STATUSES as unknown as string[],
        message: "Invalid account status.",
      },
      default: USER_SCHEMA_DEFAULTS.status,
      index: true,
    },
    tokenVersion: {
      type: Number,
      default: 0,
      select: false,
    },
    avatarInitials: {
      type: String,
      maxlength: 4,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    photoUrl: {
      type: String,
      trim: true,
    },
    designation: {
      type: String,
      trim: true,
    },
    qualification: {
      type: String,
      trim: true,
    },
    experience: {
      type: String,
      trim: true,
    },
    subjects: [{
      type: String,
      trim: true,
    }],
    lastLoginAt: { type: Date },
  },
  {
    timestamps: USER_SCHEMA_DEFAULTS.timestamps,
  }
);

UserSchema.index({ status: 1, updatedAt: -1 });

const InstituteSchema = new Schema<IInstitute>(
  {
    name: {
      type: String,
      required: [true, "Institute name is required."],
      trim: true,
      minlength: [2, "Institute name must be at least 2 characters."],
      maxlength: [120, "Institute name cannot exceed 120 characters."],
      index: true,
    },
    slug: {
      type: String,
      required: [true, "Institute slug is required."],
      unique: true,
      index: true,
      trim: true,
      lowercase: true,
      minlength: [3, "Slug must be at least 3 characters."],
      maxlength: [60, "Slug cannot exceed 60 characters."],
      match: [
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Slug must contain only lowercase letters, numbers, and single hyphens between words.",
      ],
    },
    status: {
      type: String,
      enum: {
        values: INSTITUTE_STATUSES as unknown as string[],
        message: "Invalid institute status.",
      },
      default: INSTITUTE_SCHEMA_DEFAULTS.status,
      index: true,
    },
    logoUrl: { type: String, trim: true, maxlength: 2048 },
    phone: { type: String, trim: true, maxlength: 30 },
    supportEmail: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    website: { type: String, trim: true, maxlength: 2048 },
    address: { type: String, trim: true, maxlength: 1024 },
    onboardingCompleted: {
      type: Boolean,
      default: false,
    },
    subscriptionPlan: {
      type: String,
      enum: ["free_trial", "starter", "growth", "enterprise"],
      default: "free_trial",
    },
    subscriptionStatus: {
      type: String,
      enum: ["trial", "active", "expired", "grace_period"],
      default: "trial",
      index: true,
    },
    subscriptionExpiresAt: { type: Date },
    subscriptionBillingCycle: {
      type: String,
      enum: ["monthly", "annual"],
    },
    subscriptionSelectedAt: { type: Date },
    storageUsedBytes: { type: Number, default: 0, min: 0 },
    whatsappAlerts: {
      absentAlert: {
        enabled: { type: Boolean, default: true },
        delayMinutes: { type: Number, default: 0, min: 0, max: 1440 },
        delayDays: { type: Number, default: 0, min: 0, max: 30 },
      },
      resultAlert: {
        enabled: { type: Boolean, default: true },
        delayMinutes: { type: Number, default: 0, min: 0, max: 1440 },
        delayDays: { type: Number, default: 0, min: 0, max: 30 },
      },
      feeReceiptAlert: {
        enabled: { type: Boolean, default: true },
        delayMinutes: { type: Number, default: 0, min: 0, max: 1440 },
        delayDays: { type: Number, default: 0, min: 0, max: 30 },
      },
      feeOverdueAlert: {
        enabled: { type: Boolean, default: false },
        delayMinutes: { type: Number, default: 0, min: 0, max: 1440 },
        delayDays: { type: Number, default: 3, min: 0, max: 30 },
      },
      leadWelcomeAlert: {
        enabled: { type: Boolean, default: false },
        delayMinutes: { type: Number, default: 0, min: 0, max: 1440 },
        delayDays: { type: Number, default: 0, min: 0, max: 30 },
      },
      importWelcomeAlert: {
        enabled: { type: Boolean, default: true },
        delayMinutes: { type: Number, default: 0, min: 0, max: 1440 },
        delayDays: { type: Number, default: 0, min: 0, max: 30 },
      },
    },
  },
  {
    timestamps: INSTITUTE_SCHEMA_DEFAULTS.timestamps,
  }
);

InstituteSchema.index({ status: 1, createdAt: -1 });

const MembershipSchema = new Schema<IMembership>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Membership must reference a user."],
      index: true,
    },
    instituteId: {
      type: Schema.Types.ObjectId,
      ref: "Institute",
      required: [true, "Membership must reference an institute."],
      index: true,
    },
    role: {
      type: String,
      required: [true, "Membership role is required."],
      enum: {
        values: ALL_MEMBERSHIP_ROLES as unknown as string[],
        message: "Invalid membership role.",
      },
      index: true,
    },
    status: {
      type: String,
      enum: {
        values: MEMBERSHIP_STATUSES as unknown as string[],
        message: "Invalid membership status.",
      },
      default: MEMBERSHIP_SCHEMA_DEFAULTS.status,
      index: true,
    },
    lastActiveAt: { type: Date },
  },
  {
    timestamps: MEMBERSHIP_SCHEMA_DEFAULTS.timestamps,
  }
);

MembershipSchema.index({ userId: 1, instituteId: 1 }, { unique: true });
MembershipSchema.index({ instituteId: 1, role: 1 });
MembershipSchema.index({ userId: 1, status: 1 });

UserSchema.virtual("memberships", {
  ref: "Membership",
  localField: "_id",
  foreignField: "userId",
});

InstituteSchema.virtual("memberships", {
  ref: "Membership",
  localField: "_id",
  foreignField: "instituteId",
});

function getOrCreateModel<T extends Document, U extends Model<T>>(
  name: string,
  schema: Schema<T>
): U {
  if (process.env.NODE_ENV !== "production") {
    if (mongoose.models[name]) {
      delete (mongoose.models as any)[name];
    }
  }
  const existing = mongoose.models[name] as U | undefined;
  if (existing) return existing;
  return mongoose.model<T, U>(name, schema);
}

export const UserModel = getOrCreateModel<IUser, Model<IUser>>(
  "User",
  UserSchema
);
export const InstituteModel = getOrCreateModel<IInstitute, Model<IInstitute>>(
  "Institute",
  InstituteSchema
);
export const MembershipModel = getOrCreateModel<IMembership, Model<IMembership>>(
  "Membership",
  MembershipSchema
);

// ── Lead Model ────────────────────────────────────────────────────────────────

export const LEAD_STATUSES = [
  "new_enquiry",
  "contacted",
  "demo_scheduled",
  "trial_class",
  "negotiation",
  "enrolled",
  "lost",
] as const;
export type LeadStatusType = (typeof LEAD_STATUSES)[number];

export const LEAD_SCORES = ["hot", "warm", "cold"] as const;
export type LeadScoreType = (typeof LEAD_SCORES)[number];

export const LEAD_SOURCES = [
  "walk_in",
  "whatsapp",
  "meta_ads",
  "google_ads",
  "referral",
  "website",
  "other",
] as const;
export type LeadSourceType = (typeof LEAD_SOURCES)[number];

export interface ILead extends Document {
  instituteId: mongoose.Types.ObjectId;
  name: string;
  phone: string;
  email?: string;
  course?: string;
  source: LeadSourceType;
  status: LeadStatusType;
  score: LeadScoreType;
  notes?: string;
  assignedTo?: mongoose.Types.ObjectId;
  nextFollowUpAt?: Date;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  // Conversion metadata — set when lead is converted to a student
  convertedToStudentId?: mongoose.Types.ObjectId;
  convertedAt?: Date;
  convertedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const LeadSchema = new Schema<ILead>(
  {
    instituteId: {
      type: Schema.Types.ObjectId,
      ref: "Institute",
      required: [true, "Lead must belong to an institute."],
      index: true,
    },
    name: {
      type: String,
      required: [true, "Lead name is required."],
      trim: true,
      minlength: [1, "Lead name cannot be empty."],
      maxlength: [200, "Lead name is too long."],
    },
    phone: {
      type: String,
      required: [true, "Phone number is required."],
      trim: true,
      maxlength: [30, "Phone number is too long."],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: [254, "Email is too long."],
    },
    course: {
      type: String,
      trim: true,
      maxlength: [200, "Course/stream is too long."],
    },
    source: {
      type: String,
      enum: {
        values: LEAD_SOURCES as unknown as string[],
        message: "Invalid lead source.",
      },
      default: "other",
    },
    status: {
      type: String,
      enum: {
        values: LEAD_STATUSES as unknown as string[],
        message: "Invalid lead status.",
      },
      default: "new_enquiry",
      index: true,
    },
    score: {
      type: String,
      enum: {
        values: LEAD_SCORES as unknown as string[],
        message: "Invalid lead score.",
      },
      default: "warm",
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [4000, "Notes are too long."],
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    nextFollowUpAt: {
      type: Date,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    // Conversion metadata — set atomically when a lead is converted to a student
    convertedToStudentId: {
      type: Schema.Types.ObjectId,
      ref: "Student",
    },
    convertedAt: {
      type: Date,
    },
    convertedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

// Indexes for common query patterns (all tenant-scoped)
LeadSchema.index({ instituteId: 1, createdAt: -1 });
LeadSchema.index({ instituteId: 1, status: 1, createdAt: -1 });
LeadSchema.index({ instituteId: 1, score: 1 });
LeadSchema.index({ instituteId: 1, assignedTo: 1 });
LeadSchema.index({ instituteId: 1, nextFollowUpAt: 1 });
LeadSchema.index({ instituteId: 1, source: 1, status: 1 }); // Lead conversion report by source

export const LeadModel = getOrCreateModel<ILead, Model<ILead>>(
  "Lead",
  LeadSchema
);

// ── Student Model ─────────────────────────────────────────────────────────────

export const STUDENT_STATUSES = [
  "active",
  "inactive",
  "dropped",
  "alumni",
  "pending_approval",
  "rejected",
] as const;
export type StudentStatusType = (typeof STUDENT_STATUSES)[number];

export const STUDENT_GENDERS = [
  "male",
  "female",
  "other",
  "prefer_not_to_say",
] as const;
export type StudentGenderType = (typeof STUDENT_GENDERS)[number];

export interface IStudentDocument {
  id: string;
  title?: string;
  name: string;
  type: string;
  fileType?: string;
  fileUrl: string;
  url?: string;
  fileSize?: string;
  studentId?: mongoose.Types.ObjectId;
  uploadedAt: Date;
}

export interface IStudent extends Document {
  instituteId: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId;
  admissionNumber: string;
  photoUrl?: string;
  avatar?: string;
  avatarUrl?: string;
  profileImage?: string;
  profilePictureUrl?: string;
  documents?: IStudentDocument[];
  portalAccess?: boolean;
  registeredOnline?: boolean;
  requestedBatchId?: mongoose.Types.ObjectId;
  rejectionReason?: string;
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  dateOfBirth?: Date;
  gender?: StudentGenderType;
  address?: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianRelation?: string;
  stream?: string;
  board?: string;
  status: StudentStatusType;
  source?: LeadSourceType;
  admissionDate?: Date;
  leadId?: mongoose.Types.ObjectId;
  dropoutReason?: string;
  dropoutDate?: Date;
  dropoutNotes?: string;
  batchHistory?: Array<{
    batchId: mongoose.Types.ObjectId;
    joinedAt?: Date;
    leftAt?: Date;
    reason?: string;
  }>;
  notes?: string;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const StudentSchema = new Schema<IStudent>(
  {
    instituteId: {
      type: Schema.Types.ObjectId,
      ref: "Institute",
      required: [true, "Student must belong to an institute."],
      index: true,
    },
    admissionNumber: {
      type: String,
      required: [true, "Admission number is required."],
      trim: true,
      maxlength: [50, "Admission number is too long."],
    },
    photoUrl: {
      type: String,
      trim: true,
    },
    avatar: {
      type: String,
      trim: true,
    },
    avatarUrl: {
      type: String,
      trim: true,
    },
    profileImage: {
      type: String,
      trim: true,
    },
    profilePictureUrl: {
      type: String,
      trim: true,
    },
    registeredOnline: {
      type: Boolean,
      default: false,
    },
    requestedBatchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    portalAccess: {
      type: Boolean,
      default: false,
    },
    documents: [
      {
        id: { type: String, default: () => "doc_" + Math.random().toString(36).slice(2, 10) },
        title: { type: String },
        name: { type: String },
        type: { type: String },
        fileType: { type: String },
        fileUrl: { type: String },
        url: { type: String },
        fileSize: { type: String },
        studentId: { type: Schema.Types.ObjectId, ref: "Student" },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    firstName: {
      type: String,
      required: [true, "First name is required."],
      trim: true,
      minlength: [1, "First name cannot be empty."],
      maxlength: [100, "First name is too long."],
    },
    lastName: {
      type: String,
      required: [true, "Last name is required."],
      trim: true,
      minlength: [1, "Last name cannot be empty."],
      maxlength: [100, "Last name is too long."],
    },
    phone: {
      type: String,
      required: [true, "Phone number is required."],
      trim: true,
      maxlength: [30, "Phone number is too long."],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: [254, "Email is too long."],
    },
    dateOfBirth: { type: Date },
    gender: {
      type: String,
      enum: {
        values: STUDENT_GENDERS as unknown as string[],
        message: "Invalid gender value.",
      },
    },
    address: {
      type: String,
      trim: true,
      maxlength: [1024, "Address is too long."],
    },
    guardianName: {
      type: String,
      trim: true,
      maxlength: [200, "Guardian name is too long."],
    },
    guardianPhone: {
      type: String,
      trim: true,
      maxlength: [30, "Guardian phone is too long."],
    },
    guardianRelation: {
      type: String,
      trim: true,
      maxlength: [100, "Guardian relation is too long."],
    },
    stream: {
      type: String,
      trim: true,
      maxlength: [200, "Stream is too long."],
    },
    board: {
      type: String,
      trim: true,
      maxlength: [100, "Board is too long."],
    },
    status: {
      type: String,
      enum: {
        values: STUDENT_STATUSES as unknown as string[],
        message: "Invalid student status.",
      },
      default: "active",
      index: true,
    },
    source: {
      type: String,
      enum: {
        values: LEAD_SOURCES as unknown as string[],
        message: "Invalid lead source.",
      },
    },
    admissionDate: { type: Date },
    leadId: {
      type: Schema.Types.ObjectId,
      ref: "Lead",
    },
    dropoutReason: { type: String, trim: true, maxlength: [500, "Dropout reason is too long."] },
    dropoutDate: { type: Date },
    dropoutNotes: { type: String, trim: true, maxlength: [2000, "Dropout notes are too long."] },
    batchHistory: [{
      batchId: { type: Schema.Types.ObjectId, ref: "Batch" },
      joinedAt: { type: Date },
      leftAt: { type: Date },
      reason: { type: String, trim: true },
    }],
    notes: {
      type: String,
      trim: true,
      maxlength: [4000, "Notes are too long."],
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true, strict: false }
);

// Indexes — all tenant-scoped
StudentSchema.index({ instituteId: 1, createdAt: -1 });
StudentSchema.index({ instituteId: 1, status: 1, createdAt: -1 });
StudentSchema.index({ instituteId: 1, admissionNumber: 1 }, { unique: true });
StudentSchema.index({ instituteId: 1, phone: 1 });
StudentSchema.index({ instituteId: 1, leadId: 1 });
StudentSchema.index({ instituteId: 1, firstName: 1, lastName: 1 }); // Name search
StudentSchema.index({ instituteId: 1, batchId: 1, status: 1 }); // Batch enrollment queries

export const StudentModel = getOrCreateModel<IStudent, Model<IStudent>>(
  "Student",
  StudentSchema
);


// ── Batch Model ──────────────────────────────────────────────────────────────

export const BATCH_STATUSES = [
  "upcoming",
  "active",
  "completed",
  "archived",
] as const;
export type BatchStatusType = (typeof BATCH_STATUSES)[number];

export interface IBatch extends Document {
  instituteId: mongoose.Types.ObjectId;
  name: string;
  code?: string;
  course: string;
  stream?: string;
  subject?: string;
  timing?: string;
  daysOfWeek: string[];
  roomNumber?: string;
  maxCapacity: number;
  startDate?: Date;
  endDate?: Date;
  status: BatchStatusType;
  facultyId?: mongoose.Types.ObjectId;
  studentIds: mongoose.Types.ObjectId[];
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const BatchSchema = new Schema<IBatch>(
  {
    instituteId: {
      type: Schema.Types.ObjectId,
      ref: "Institute",
      required: [true, "Batch must belong to an institute."],
      index: true,
    },
    name: {
      type: String,
      required: [true, "Batch name is required."],
      trim: true,
      maxlength: [120, "Batch name is too long."],
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [50, "Batch code is too long."],
    },
    course: {
      type: String,
      required: [true, "Course is required."],
      trim: true,
      maxlength: [150, "Course is too long."],
    },
    stream: {
      type: String,
      trim: true,
      maxlength: [100, "Stream is too long."],
    },
    subject: {
      type: String,
      trim: true,
      maxlength: [150, "Subject is too long."],
    },
    timing: {
      type: String,
      trim: true,
      maxlength: [100, "Timing is too long."],
    },
    daysOfWeek: {
      type: [String],
      default: [],
    },
    roomNumber: {
      type: String,
      trim: true,
      maxlength: [50, "Room number is too long."],
    },
    maxCapacity: {
      type: Number,
      default: 40,
      min: [1, "Capacity must be at least 1."],
    },
    startDate: { type: Date },
    endDate: { type: Date },
    status: {
      type: String,
      enum: {
        values: BATCH_STATUSES as unknown as string[],
        message: "Invalid batch status.",
      },
      default: "active",
      index: true,
    },
    facultyId: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    studentIds: [
      {
        type: Schema.Types.ObjectId,
        ref: "Student",
      },
    ],
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

BatchSchema.index({ instituteId: 1, createdAt: -1 });
BatchSchema.index({ instituteId: 1, status: 1 });
BatchSchema.index({ instituteId: 1, facultyId: 1 });

export const BatchModel = getOrCreateModel<IBatch, Model<IBatch>>(
  "Batch",
  BatchSchema
);

// ── Student Fee Model ─────────────────────────────────────────────────────────

export const FEE_STATUSES = ["paid", "partial", "overdue", "unpaid"] as const;
export type FeeStatusType = (typeof FEE_STATUSES)[number];

export const PAYMENT_MODES = ["cash", "upi", "bank_transfer", "cheque"] as const;
export type PaymentModeType = (typeof PAYMENT_MODES)[number];

export interface IFeeInstallment {
  installmentNumber: number;
  dueDate: Date;
  amount: number;
  status: FeeStatusType;
  paidAmount: number;
  paidDate?: Date;
  paymentMode?: PaymentModeType;
}

export interface IFeePayment {
  receiptNumber: string;
  amount: number;
  paymentMode: PaymentModeType;
  transactionRef?: string;
  paidDate: Date;
  collectedBy?: mongoose.Types.ObjectId;
  notes?: string;
}

export interface IStudentFee extends Document {
  instituteId: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  batchId?: mongoose.Types.ObjectId;
  academicYear: string;
  totalAmount: number;
  discountAmount: number;
  netPayable: number;
  paidAmount: number;
  dueAmount: number;
  status: FeeStatusType;
  installments: IFeeInstallment[];
  payments: IFeePayment[];
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const FeeInstallmentSchema = new Schema<IFeeInstallment>(
  {
    installmentNumber: { type: Number, required: true },
    dueDate: { type: Date, required: true },
    amount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: FEE_STATUSES,
      default: "unpaid",
    },
    paidAmount: { type: Number, default: 0, min: 0 },
    paidDate: { type: Date },
    paymentMode: { type: String, enum: PAYMENT_MODES },
  },
  { _id: false }
);

const FeePaymentSchema = new Schema<IFeePayment>(
  {
    receiptNumber: { type: String, required: true },
    amount: { type: Number, required: true, min: 1 },
    paymentMode: { type: String, enum: PAYMENT_MODES, required: true },
    transactionRef: { type: String, trim: true },
    paidDate: { type: Date, default: Date.now },
    collectedBy: { type: Schema.Types.ObjectId, ref: "User" },
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { _id: true, timestamps: true }
);

const StudentFeeSchema = new Schema<IStudentFee>(
  {
    instituteId: {
      type: Schema.Types.ObjectId,
      ref: "Institute",
      required: true,
      index: true,
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "Student",
      required: true,
      index: true,
    },
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
    },
    academicYear: {
      type: String,
      required: true,
      default: "2025-2026",
    },
    totalAmount: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    netPayable: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    dueAmount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: FEE_STATUSES,
      default: "unpaid",
      index: true,
    },
    installments: [FeeInstallmentSchema],
    payments: [FeePaymentSchema],
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

StudentFeeSchema.index({ instituteId: 1, studentId: 1 });
StudentFeeSchema.index({ instituteId: 1, status: 1 });
StudentFeeSchema.index({ instituteId: 1, dueAmount: 1 });
StudentFeeSchema.index({ instituteId: 1, batchId: 1, status: 1 }); // Batch profitability report
StudentFeeSchema.index({ instituteId: 1, academicYear: 1, status: 1 }); // Fee collection by year

export const StudentFeeModel = getOrCreateModel<IStudentFee, Model<IStudentFee>>(
  "StudentFee",
  StudentFeeSchema
);

// ── Attendance Model ──────────────────────────────────────────────────────────

export const ATTENDANCE_STATUSES = ["present", "absent", "late", "excused"] as const;
export type AttendanceStatusType = (typeof ATTENDANCE_STATUSES)[number];

export interface IAttendanceRecord {
  studentId: mongoose.Types.ObjectId;
  status: AttendanceStatusType;
  remarks?: string;
}

export interface IAttendance extends Document {
  instituteId: mongoose.Types.ObjectId;
  batchId: mongoose.Types.ObjectId;
  date: string; // YYYY-MM-DD
  records: IAttendanceRecord[];
  dayType?: "class" | "holiday";
  holidayName?: string;
  markedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceRecordSchema = new Schema<IAttendanceRecord>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    status: {
      type: String,
      enum: ATTENDANCE_STATUSES,
      default: "present",
    },
    remarks: { type: String, trim: true, maxlength: 200 },
  },
  { _id: false }
);

const AttendanceSchema = new Schema<IAttendance>(
  {
    instituteId: {
      type: Schema.Types.ObjectId,
      ref: "Institute",
      required: true,
      index: true,
    },
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    records: [AttendanceRecordSchema],
    dayType: {
      type: String,
      enum: ["class", "holiday"],
      default: "class",
      index: true,
    },
    holidayName: { type: String, trim: true, maxlength: 100 },
    markedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

// Prevent duplicate attendance for the same batch on the same date within an institute
AttendanceSchema.index({ instituteId: 1, batchId: 1, date: 1 }, { unique: true });
AttendanceSchema.index({ instituteId: 1, date: 1 });
AttendanceSchema.index({ instituteId: 1, "records.studentId": 1, date: -1 }); // Student attendance history

export const AttendanceModel = getOrCreateModel<IAttendance, Model<IAttendance>>(
  "Attendance",
  AttendanceSchema
);

// ── Exam Model ────────────────────────────────────────────────────────────────

export interface IExamResult {
  studentId: mongoose.Types.ObjectId;
  marksObtained: number;
  isAbsent: boolean;
  remarks?: string;
}

export interface IExam extends Document {
  instituteId: mongoose.Types.ObjectId;
  batchId: mongoose.Types.ObjectId;
  title: string;
  subject: string;
  examDate: Date;
  totalMarks: number;
  passingMarks: number;
  questionType?: "mcq_single" | "mcq_multi" | "fill" | "code" | "subjective" | "mixed";
  isPublished?: boolean;
  publishedAt?: Date;
  durationMinutes?: number;
  instructions?: string;
  showResultsImmediately?: boolean;
  allowedViolations?: number;
  resultsPublished?: boolean;
  resultsPublishedAt?: Date;
  results: IExamResult[];
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const ExamResultSchema = new Schema<IExamResult>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    marksObtained: { type: Number, default: 0, min: 0 },
    isAbsent: { type: Boolean, default: false },
    remarks: { type: String, trim: true, maxlength: 200 },
  },
  { _id: false }
);

const ExamSchema = new Schema<IExam>(
  {
    instituteId: {
      type: Schema.Types.ObjectId,
      ref: "Institute",
      required: true,
      index: true,
    },
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, "Exam title is required."],
      trim: true,
      maxlength: [150, "Exam title is too long."],
    },
    subject: {
      type: String,
      required: [true, "Subject is required."],
      trim: true,
      maxlength: [100, "Subject is too long."],
    },
    examDate: {
      type: Date,
      required: [true, "Exam date is required."],
      default: Date.now,
    },
    totalMarks: {
      type: Number,
      required: [true, "Total marks is required."],
      min: [1, "Total marks must be at least 1."],
    },
    passingMarks: {
      type: Number,
      required: [true, "Passing marks is required."],
      min: [0, "Passing marks cannot be negative."],
    },
    questionType: { type: String, enum: ["mcq_single","mcq_multi","fill","code","subjective","mixed"], default: "subjective" },
    isPublished:  { type: Boolean, default: false },
    publishedAt:  { type: Date },
    durationMinutes: { type: Number },
    instructions: { type: String, trim: true, maxlength: 1000 },
    showResultsImmediately: { type: Boolean, default: true },
    allowedViolations: { type: Number, default: 3 },
    resultsPublished: { type: Boolean, default: false },
    resultsPublishedAt: { type: Date },
    results: [ExamResultSchema],
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

ExamSchema.index({ instituteId: 1, batchId: 1, examDate: -1 });
ExamSchema.index({ instituteId: 1, createdAt: -1 });

export const ExamModel = getOrCreateModel<IExam, Model<IExam>>(
  "Exam",
  ExamSchema
);

// ── Study Material Model ────────────────────────────────────────────────────

export const MATERIAL_TYPES = ["pdf", "ppt", "image", "video", "text", "other"] as const;
export type MaterialType = (typeof MATERIAL_TYPES)[number];

export interface IStudyMaterial extends Document {
  instituteId: mongoose.Types.ObjectId;
  title: string;
  description?: string;
  type: MaterialType;
  subject?: string;
  batchId?: mongoose.Types.ObjectId;
  fileUrl?: string;
  youtubeUrl?: string;
  textContent?: string;
  fileName?: string;
  fileSize?: string;
  fileSizeBytes?: number;
  uploadedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const StudyMaterialSchema = new Schema<IStudyMaterial>(
  {
    instituteId: {
      type: Schema.Types.ObjectId,
      ref: "Institute",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, "Title is required."],
      trim: true,
      maxlength: [200, "Title is too long."],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, "Description is too long."],
    },
    type: {
      type: String,
      enum: MATERIAL_TYPES,
      required: true,
      default: "pdf",
    },
    subject: {
      type: String,
      trim: true,
      maxlength: [100, "Subject is too long."],
    },
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
    },
    fileUrl: {
      type: String,
      trim: true,
      maxlength: [5000000, "File URL is too long."],
    },
    youtubeUrl: {
      type: String,
      trim: true,
      maxlength: [1000, "YouTube URL is too long."],
    },
    textContent: {
      type: String,
      trim: true,
      maxlength: [20000, "Text content is too long."],
    },
    fileName: {
      type: String,
      trim: true,
      maxlength: [300, "File name is too long."],
    },
    fileSize: {
      type: String,
      trim: true,
      maxlength: [50, "File size is too long."],
    },
    fileSizeBytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

StudyMaterialSchema.index({ instituteId: 1, createdAt: -1 });
StudyMaterialSchema.index({ instituteId: 1, type: 1 });
StudyMaterialSchema.index({ instituteId: 1, batchId: 1 });

export const StudyMaterialModel = getOrCreateModel<IStudyMaterial, Model<IStudyMaterial>>(
  "StudyMaterial",
  StudyMaterialSchema
);

// ── Follow-Up Model ──────────────────────────────────────────────────────────

export const FOLLOWUP_TYPES = ["call", "visit", "whatsapp", "email", "note", "meeting"] as const;
export type FollowUpType = (typeof FOLLOWUP_TYPES)[number];

export const FOLLOWUP_STATUSES = ["pending", "completed", "cancelled"] as const;
export type FollowUpStatusType = (typeof FOLLOWUP_STATUSES)[number];

export interface IFollowUp extends Document {
  instituteId: mongoose.Types.ObjectId;
  leadId?: mongoose.Types.ObjectId;
  studentId?: mongoose.Types.ObjectId;
  type: FollowUpType;
  subject: string;
  description?: string;
  scheduledAt: Date;
  completedAt?: Date;
  status: FollowUpStatusType;
  outcome?: string;
  assignedTo?: mongoose.Types.ObjectId;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const FollowUpSchema = new Schema<IFollowUp>(
  {
    instituteId: { type: Schema.Types.ObjectId, ref: "Institute", required: true, index: true },
    leadId: { type: Schema.Types.ObjectId, ref: "Lead", index: true },
    studentId: { type: Schema.Types.ObjectId, ref: "Student", index: true },
    type: { type: String, enum: FOLLOWUP_TYPES as unknown as string[], required: true, default: "call" },
    subject: { type: String, required: true, trim: true, maxlength: [200, "Subject is too long."] },
    description: { type: String, trim: true, maxlength: [2000, "Description is too long."] },
    scheduledAt: { type: Date, required: true, index: true },
    completedAt: { type: Date },
    status: { type: String, enum: FOLLOWUP_STATUSES as unknown as string[], default: "pending", index: true },
    outcome: { type: String, trim: true, maxlength: [2000, "Outcome is too long."] },
    assignedTo: { type: Schema.Types.ObjectId, ref: "User", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

FollowUpSchema.index({ instituteId: 1, scheduledAt: -1 });
FollowUpSchema.index({ instituteId: 1, status: 1, scheduledAt: 1 });
FollowUpSchema.index({ instituteId: 1, leadId: 1, scheduledAt: -1 });
FollowUpSchema.index({ instituteId: 1, studentId: 1, scheduledAt: -1 });
FollowUpSchema.index({ instituteId: 1, assignedTo: 1, status: 1 });

export const FollowUpModel = getOrCreateModel<IFollowUp, Model<IFollowUp>>(
  "FollowUp",
  FollowUpSchema
);

// ── Announcement Model ───────────────────────────────────────────────────────

export const ANNOUNCEMENT_TARGETS = ["all", "students", "staff", "specific_batch", "specific_student"] as const;
export type AnnouncementTarget = (typeof ANNOUNCEMENT_TARGETS)[number];

export const ANNOUNCEMENT_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type AnnouncementPriority = (typeof ANNOUNCEMENT_PRIORITIES)[number];

export interface IAnnouncement extends Document {
  instituteId: mongoose.Types.ObjectId;
  title: string;
  content: string;
  priority: AnnouncementPriority;
  target: AnnouncementTarget;
  targetBatchId?: mongoose.Types.ObjectId;
  targetStudentIds?: mongoose.Types.ObjectId[];
  targetUserIds?: mongoose.Types.ObjectId[];
  isPinned: boolean;
  expiresAt?: Date;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AnnouncementSchema = new Schema<IAnnouncement>(
  {
    instituteId: { type: Schema.Types.ObjectId, ref: "Institute", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: [200, "Title is too long."] },
    content: { type: String, required: true, trim: true, maxlength: [5000, "Content is too long."] },
    priority: { type: String, enum: ANNOUNCEMENT_PRIORITIES as unknown as string[], default: "medium" },
    target: { type: String, enum: ANNOUNCEMENT_TARGETS as unknown as string[], default: "all", index: true },
    targetBatchId: { type: Schema.Types.ObjectId, ref: "Batch" },
    targetStudentIds: [{ type: Schema.Types.ObjectId, ref: "Student" }],
    targetUserIds: [{ type: Schema.Types.ObjectId, ref: "User" }],
    isPinned: { type: Boolean, default: false },
    expiresAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

AnnouncementSchema.index({ instituteId: 1, createdAt: -1 });
AnnouncementSchema.index({ instituteId: 1, target: 1, createdAt: -1 });
AnnouncementSchema.index({ instituteId: 1, isPinned: -1, createdAt: -1 });

export const AnnouncementModel = getOrCreateModel<IAnnouncement, Model<IAnnouncement>>(
  "Announcement",
  AnnouncementSchema
);

// ── Notification Model ────────────────────────────────────────────────────────

export const NOTIFICATION_TYPES_OWNER = [
  "new_admission_request",
  "new_lead",
  "follow_up_overdue",
  "fee_payment_received",
  "subscription_approved",
  "subscription_rejected",
  "batch_full",
] as const;
export type OwnerNotificationType = (typeof NOTIFICATION_TYPES_OWNER)[number];

export const NOTIFICATION_TYPES_STUDENT = [
  "admission_approved",
  "admission_rejected",
  "fee_due",
  "fee_overdue",
  "payment_received",
  "batch_assigned",
  "batch_transferred",
  "announcement",
  "exam_result_published",
  "low_attendance",
] as const;
export type StudentNotificationType = (typeof NOTIFICATION_TYPES_STUDENT)[number];

export const NOTIFICATION_SEVERITIES = ["info", "success", "warning", "error"] as const;
export type NotificationSeverity = (typeof NOTIFICATION_SEVERITIES)[number];

export type NotificationType = OwnerNotificationType | StudentNotificationType;

export interface INotification extends Document {
  instituteId: mongoose.Types.ObjectId;
  recipientUserId: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  severity: NotificationSeverity;
  link?: string;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    instituteId: { type: Schema.Types.ObjectId, ref: "Institute", required: true, index: true },
    recipientUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: {
      type: String,
      enum: [...NOTIFICATION_TYPES_OWNER, ...NOTIFICATION_TYPES_STUDENT] as unknown as string[],
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: [200, "Title is too long."] },
    message: { type: String, required: true, trim: true, maxlength: [1000, "Message is too long."] },
    severity: { type: String, enum: NOTIFICATION_SEVERITIES as unknown as string[], default: "info" },
    link: { type: String, trim: true, maxlength: [500, "Link is too long."] },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

NotificationSchema.index({ recipientUserId: 1, readAt: 1 });
NotificationSchema.index({ instituteId: 1, createdAt: -1 });

export const NotificationModel = getOrCreateModel<INotification, Model<INotification>>(
  "Notification",
  NotificationSchema
);

// ── Batch Transfer History Model ─────────────────────────────────────────────

export interface IBatchTransferHistory extends Document {
  instituteId: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  fromBatchId: mongoose.Types.ObjectId;
  toBatchId: mongoose.Types.ObjectId;
  reason?: string;
  transferredBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const BatchTransferHistorySchema = new Schema<IBatchTransferHistory>(
  {
    instituteId: { type: Schema.Types.ObjectId, ref: "Institute", required: true, index: true },
    studentId: { type: Schema.Types.ObjectId, ref: "Student", required: true, index: true },
    fromBatchId: { type: Schema.Types.ObjectId, ref: "Batch", required: true },
    toBatchId: { type: Schema.Types.ObjectId, ref: "Batch", required: true },
    reason: { type: String, trim: true, maxlength: [500, "Reason is too long."] },
    transferredBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

BatchTransferHistorySchema.index({ instituteId: 1, studentId: 1, createdAt: -1 });

export const BatchTransferHistoryModel = getOrCreateModel<IBatchTransferHistory, Model<IBatchTransferHistory>>(
  "BatchTransferHistory",
  BatchTransferHistorySchema
);

// ── Audit Log Model ──────────────────────────────────────────────────────────

export const AUDIT_ACTIONS = ["create", "update", "delete", "login", "logout", "password_reset", "status_change", "bulk_action"] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_MODULES = ["lead", "student", "batch", "fee", "attendance", "exam", "material", "faculty", "followup", "announcement", "institute", "auth", "system"] as const;
export type AuditModule = (typeof AUDIT_MODULES)[number];

export interface IAuditLog extends Document {
  instituteId?: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  userName: string;
  userRole: string;
  action: AuditAction;
  module: AuditModule;
  entityId?: mongoose.Types.ObjectId;
  entityType?: string;
  entityName?: string;
  description: string;
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    instituteId: { type: Schema.Types.ObjectId, ref: "Institute", index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    userName: { type: String, required: true, trim: true },
    userRole: { type: String, required: true, trim: true },
    action: { type: String, enum: AUDIT_ACTIONS as unknown as string[], required: true, index: true },
    module: { type: String, enum: AUDIT_MODULES as unknown as string[], required: true, index: true },
    entityId: { type: Schema.Types.ObjectId, index: true },
    entityType: { type: String, trim: true },
    entityName: { type: String, trim: true, maxlength: [200, "Entity name is too long."] },
    description: { type: String, required: true, trim: true, maxlength: [2000, "Description is too long."] },
    oldValues: { type: Schema.Types.Mixed },
    newValues: { type: Schema.Types.Mixed },
    ipAddress: { type: String, trim: true, maxlength: [50, "IP address is too long."] },
    userAgent: { type: String, trim: true, maxlength: [500, "User agent is too long."] },
  },
  { timestamps: { createdAt: "createdAt", updatedAt: false } }
);

AuditLogSchema.index({ instituteId: 1, createdAt: -1 });
AuditLogSchema.index({ instituteId: 1, module: 1, createdAt: -1 });
AuditLogSchema.index({ instituteId: 1, userId: 1, createdAt: -1 });
AuditLogSchema.index({ instituteId: 1, entityId: 1 });
AuditLogSchema.index({ createdAt: -1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 }); // Auto-delete after 90 days

export const AuditLogModel = getOrCreateModel<IAuditLog, Model<IAuditLog>>(
  "AuditLog",
  AuditLogSchema
);

// ── Password Reset Token Model ───────────────────────────────────────────────

export interface IPasswordResetToken extends Document {
  userId: mongoose.Types.ObjectId;
  token: string;
  expiresAt: Date;
  used: boolean;
  createdAt: Date;
}

const PasswordResetTokenSchema = new Schema<IPasswordResetToken>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    token: { type: String, required: true, unique: true, index: true },
    expiresAt: { type: Date, required: true },
    used: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: "createdAt", updatedAt: false } }
);

PasswordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PasswordResetTokenModel = getOrCreateModel<IPasswordResetToken, Model<IPasswordResetToken>>(
  "PasswordResetToken",
  PasswordResetTokenSchema
);

// ── Discount Code Model ──────────────────────────────────────────────────────

export interface IDiscountCode extends Document {
  code: string;
  discountType: "percentage" | "flat";
  discountValue: number;
  minOrderValue: number;
  maxDiscountAmount?: number;
  maxUses: number;
  usedCount: number;
  expiresAt?: Date;
  isActive: boolean;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DiscountCodeSchema = new Schema<IDiscountCode>(
  {
    code: {
      type: String,
      required: [true, "Discount code is required."],
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
      minlength: [3, "Code must be at least 3 characters."],
      maxlength: [30, "Code cannot exceed 30 characters."],
    },
    discountType: {
      type: String,
      enum: ["percentage", "flat"],
      required: true,
      default: "percentage",
    },
    discountValue: {
      type: Number,
      required: true,
      min: [1, "Discount value must be at least 1."],
    },
    minOrderValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxDiscountAmount: {
      type: Number,
      min: 0,
    },
    maxUses: {
      type: Number,
      default: 100,
      min: 1,
    },
    usedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    expiresAt: {
      type: Date,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  { timestamps: true }
);

export const DiscountCodeModel = getOrCreateModel<IDiscountCode, Model<IDiscountCode>>(
  "DiscountCode",
  DiscountCodeSchema
);

// ── Subscription Payment Model ────────────────────────────────────────────────

export interface ISubscriptionPayment extends Document {
  instituteId: mongoose.Types.ObjectId;
  instituteName: string;
  instituteSlug: string;
  userEmail: string;
  planId: "starter" | "growth" | "enterprise";
  billingCycle: "monthly" | "annual";
  originalAmount: number;
  discountCode?: string;
  discountAmount: number;
  finalAmount: number;
  utrNumber: string;
  paymentGateway?: "manual_upi" | "cashfree";
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  status: "pending" | "approved" | "rejected";
  rejectionReason?: string;
  approvedBy?: mongoose.Types.ObjectId;
  approvedAt?: Date;
  subscriptionStart?: Date;
  subscriptionEnd?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SubscriptionPaymentSchema = new Schema<ISubscriptionPayment>(
  {
    instituteId: {
      type: Schema.Types.ObjectId,
      ref: "Institute",
      required: true,
      index: true,
    },
    instituteName: {
      type: String,
      required: true,
      trim: true,
    },
    instituteSlug: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    userEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    planId: {
      type: String,
      enum: ["starter", "growth", "enterprise"],
      required: true,
    },
    billingCycle: {
      type: String,
      enum: ["monthly", "annual"],
      required: true,
      default: "monthly",
    },
    originalAmount: {
      type: Number,
      required: true,
    },
    discountCode: {
      type: String,
      uppercase: true,
      trim: true,
    },
    discountAmount: {
      type: Number,
      default: 0,
    },
    finalAmount: {
      type: Number,
      required: true,
    },
    utrNumber: {
      type: String,
      required: [true, "12-digit UPI UTR / Reference ID is required."],
      trim: true,
      index: true,
    },
    paymentGateway: {
      type: String,
      enum: ["manual_upi", "cashfree"],
      default: "manual_upi",
    },
    gatewayOrderId: {
      type: String,
      trim: true,
      index: true,
    },
    gatewayPaymentId: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    approvedAt: {
      type: Date,
    },
    subscriptionStart: {
      type: Date,
    },
    subscriptionEnd: {
      type: Date,
    },
  },
  { timestamps: true }
);

SubscriptionPaymentSchema.index({ status: 1, createdAt: -1 });

export const SubscriptionPaymentModel = getOrCreateModel<ISubscriptionPayment, Model<ISubscriptionPayment>>(
  "SubscriptionPayment",
  SubscriptionPaymentSchema
);

// ── Platform Settings Model ──────────────────────────────────────────────────

export interface IPlatformSetting extends Document {
  key: string;
  value: any;
  updatedAt: Date;
}

const PlatformSettingSchema = new Schema<IPlatformSetting>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    value: {
      type: Schema.Types.Mixed,
      required: true,
    },
  },
  { timestamps: { createdAt: false, updatedAt: true } }
);

export const PlatformSettingModel = getOrCreateModel<IPlatformSetting, Model<IPlatformSetting>>(
  "PlatformSetting",
  PlatformSettingSchema
);

// ── Email OTP Model (Signup, Login, Forgot Password) ─────────────────────────

export type EmailOtpPurpose = "signup" | "login" | "forgot_password";

export interface IEmailOtp extends Document {
  emailNormalized: string;
  purpose: EmailOtpPurpose;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  lastSentAt: Date;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const EmailOtpSchema = new Schema<IEmailOtp>(
  {
    emailNormalized: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    purpose: {
      type: String,
      enum: ["signup", "login", "forgot_password"],
      required: true,
    },
    codeHash: {
      type: String,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    maxAttempts: {
      type: Number,
      default: 5,
    },
    lastSentAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 },
    },
  },
  { timestamps: true }
);

EmailOtpSchema.index({ emailNormalized: 1, purpose: 1 }, { unique: true });

export const EmailOtpModel = getOrCreateModel<IEmailOtp, Model<IEmailOtp>>(
  "EmailOtp",
  EmailOtpSchema
);

// ── PlanConfig Model ──────────────────────────────────────────────────────────

export interface IPlanConfig extends Document {
  planId: "starter" | "growth" | "enterprise";
  monthlyPrice: number;
  annualPrice: number;
  features: {
    examsAndResults: boolean;
    studyMaterials: boolean;
    announcements: boolean;
    reports: boolean;
    whatsAppAlerts: boolean;
    whatsAppQueue: boolean;
    idCardGenerator: boolean;
    customLogoOnReceipts: boolean;
    excelExport: boolean;
    advancedAnalytics: boolean;
    multipleStaffLogins: boolean;
  };
  updatedBy?: string;
  updatedAt: Date;
}

const PlanConfigSchema = new Schema<IPlanConfig>(
  {
    planId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      enum: ["starter", "growth", "enterprise"],
    },
    monthlyPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    annualPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    features: {
      examsAndResults: { type: Boolean, default: false },
      studyMaterials: { type: Boolean, default: false },
      announcements: { type: Boolean, default: false },
      reports: { type: Boolean, default: false },
      whatsAppAlerts: { type: Boolean, default: false },
      whatsAppQueue: { type: Boolean, default: false },
      idCardGenerator: { type: Boolean, default: false },
      customLogoOnReceipts: { type: Boolean, default: false },
      excelExport: { type: Boolean, default: false },
      advancedAnalytics: { type: Boolean, default: false },
      multipleStaffLogins: { type: Boolean, default: false },
    },
    updatedBy: {
      type: String,
      trim: true,
    },
  },
  { timestamps: { createdAt: false, updatedAt: true } }
);

export const PlanConfigModel = getOrCreateModel<IPlanConfig, Model<IPlanConfig>>(
  "PlanConfig",
  PlanConfigSchema
);

// ── Course Model ──────────────────────────────────────────────────────────────

export const COURSE_STATUSES = ["active", "archived"] as const;
export type CourseStatusType = (typeof COURSE_STATUSES)[number];

export interface ICourse extends Document {
  instituteId: mongoose.Types.ObjectId;
  name: string;
  code?: string;
  description?: string;
  subjects?: string[];
  durationMonths?: number;
  feeAmount: number;
  status: CourseStatusType;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CourseSchema = new Schema<ICourse>(
  {
    instituteId: {
      type: Schema.Types.ObjectId,
      ref: "Institute",
      required: [true, "Course must belong to an institute."],
      index: true,
    },
    name: {
      type: String,
      required: [true, "Course name is required."],
      trim: true,
      maxlength: [100, "Course name is too long."],
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [30, "Course code is too long."],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, "Description is too long."],
    },
    subjects: [
      {
        type: String,
        trim: true,
      },
    ],
    durationMonths: {
      type: Number,
      min: [1, "Duration must be at least 1 month."],
      max: [60, "Duration cannot exceed 60 months."],
    },
    feeAmount: {
      type: Number,
      default: 0,
      min: [0, "Fee amount cannot be negative."],
    },
    status: {
      type: String,
      enum: {
        values: COURSE_STATUSES as unknown as string[],
        message: "Invalid course status.",
      },
      default: "active",
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

CourseSchema.index({ instituteId: 1, status: 1 });
CourseSchema.index({ instituteId: 1, createdAt: -1 });

export const CourseModel = getOrCreateModel<ICourse, Model<ICourse>>(
  "Course",
  CourseSchema
);

// ── Question Model ────────────────────────────────────────────────────────────

export interface IQuestion extends Document {
  examId:          mongoose.Types.ObjectId;
  instituteId:     mongoose.Types.ObjectId;
  type:            "mcq_single" | "mcq_multi" | "fill" | "code" | "subjective";
  text:            string;
  marks:           number;
  negativeMarks:   number;
  order:           number;
  options:         Array<{ id: string; text: string }>;
  correctOptionIds: string[];
  correctAnswers:  string[];
  expectedOutput?: string;
  language?:       string;
  createdAt: Date;
  updatedAt: Date;
}

const QuestionSchema = new Schema<IQuestion>({
  examId:      { type: Schema.Types.ObjectId, ref: "Exam",      required: true, index: true },
  instituteId: { type: Schema.Types.ObjectId, ref: "Institute", required: true, index: true },
  type:        { type: String, enum: ["mcq_single","mcq_multi","fill","code","subjective"], required: true },
  text:        { type: String, required: true, trim: true, maxlength: 2000 },
  marks:       { type: Number, required: true, min: 0.5, default: 1 },
  negativeMarks: { type: Number, default: 0, min: 0 },
  order:       { type: Number, required: true, default: 0 },
  options:     [{ id: { type: String }, text: { type: String } }],
  correctOptionIds: [{ type: String }],
  correctAnswers:   [{ type: String }],
  expectedOutput:   { type: String, trim: true },
  language:         { type: String, trim: true, default: "any" },
}, { timestamps: true });

QuestionSchema.index({ examId: 1, order: 1 });

export const QuestionModel = getOrCreateModel<IQuestion, Model<IQuestion>>("Question", QuestionSchema);

// ── ExamAttempt Model ─────────────────────────────────────────────────────────

export interface IExamAttemptAnswer {
  questionId:   mongoose.Types.ObjectId;
  answer:       string;
  marksAwarded: number;
  isCorrect?:   boolean;
}

export interface ISuspiciousEvent {
  type:      "tab_switch" | "fullscreen_exit" | "copy_attempt" | "focus_loss" | "context_menu" | "devtools";
  timestamp: Date;
  detail?:   string;
}

export interface IExamAttempt extends Document {
  examId:              mongoose.Types.ObjectId;
  studentId:           mongoose.Types.ObjectId;
  instituteId:         mongoose.Types.ObjectId;
  startedAt:           Date;
  submittedAt?:        Date;
  isSubmitted:         boolean;
  autoSubmitted:       boolean;
  answers:             IExamAttemptAnswer[];
  totalMarksObtained:  number;
  percentScore:        number;
  tabSwitchCount:      number;
  fullscreenExitCount: number;
  violationCount:      number;
  suspiciousEvents:    ISuspiciousEvent[];
  createdAt: Date;
  updatedAt: Date;
}

const ExamAttemptSchema = new Schema<IExamAttempt>({
  examId:      { type: Schema.Types.ObjectId, ref: "Exam",      required: true, index: true },
  studentId:   { type: Schema.Types.ObjectId, ref: "Student",   required: true, index: true },
  instituteId: { type: Schema.Types.ObjectId, ref: "Institute", required: true, index: true },
  startedAt:   { type: Date, default: Date.now, required: true },
  submittedAt: { type: Date },
  isSubmitted: { type: Boolean, default: false },
  autoSubmitted: { type: Boolean, default: false },
  answers: [{
    questionId:   { type: Schema.Types.ObjectId, ref: "Question", required: true },
    answer:       { type: String, default: "" },
    marksAwarded: { type: Number, default: 0 },
    isCorrect:    { type: Boolean },
  }],
  totalMarksObtained:  { type: Number, default: 0 },
  percentScore:        { type: Number, default: 0 },
  tabSwitchCount:      { type: Number, default: 0 },
  fullscreenExitCount: { type: Number, default: 0 },
  violationCount:      { type: Number, default: 0 },
  suspiciousEvents: [{
    type:      { type: String, enum: ["tab_switch","fullscreen_exit","copy_attempt","focus_loss","context_menu","devtools"], required: true },
    timestamp: { type: Date, default: Date.now },
    detail:    { type: String },
  }],
}, { timestamps: true });

ExamAttemptSchema.index({ examId: 1, studentId: 1 }, { unique: true });

export const ExamAttemptModel = getOrCreateModel<IExamAttempt, Model<IExamAttempt>>("ExamAttempt", ExamAttemptSchema);

