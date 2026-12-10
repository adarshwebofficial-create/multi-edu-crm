export type PlanId = "starter" | "growth" | "enterprise";
export type BillingCycle = "monthly" | "annual";
export type SubscriptionStatus = "trial" | "active" | "expired" | "grace_period";
export type PlanFeatureKey = keyof PlanFeatureConfig["features"];

export interface PlanFeatureConfig {
  id: PlanId | "free_trial";
  name: string;
  tagline: string;
  monthlyPrice: number;
  annualPrice: number;
  maxStudents: number;
  maxStaff: number;
  maxBatches: number;
  storageMb: number;
  badge?: string;
  highlights: string[];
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
}

export const FREE_TRIAL_PLAN: PlanFeatureConfig = {
  id: "free_trial",
  name: "7-Day Free Trial",
  tagline: "Demo & evaluation access",
  monthlyPrice: 0,
  annualPrice: 0,
  maxStudents: 15,
  maxStaff: 2,
  maxBatches: 3,
  storageMb: 0,
  highlights: [
    "Up to 15 Active Students",
    "2 Staff/Teacher Logins + Owner",
    "3 Batches",
    "Basic Attendance, Fee Entry & Leads",
  ],
  features: {
    examsAndResults: false,
    studyMaterials: false,
    announcements: false,
    reports: false,
    whatsAppAlerts: false,
    whatsAppQueue: false,
    idCardGenerator: false,
    customLogoOnReceipts: false,
    excelExport: false,
    advancedAnalytics: false,
    multipleStaffLogins: false,
  },
};

export const SUBSCRIPTION_PLANS: Record<PlanId, PlanFeatureConfig> = {
  starter: {
    id: "starter",
    name: "Starter",
    tagline: "For micro coaching & home tutors",
    monthlyPrice: 100,
    annualPrice: 999,
    maxStudents: 60,
    maxStaff: 3,
    maxBatches: 5,
    storageMb: 150,
    highlights: [
      "Up to 60 Active Students",
      "3 Staff Logins + Owner",
      "Up to 5 Batches",
      "Tests & Results + Announcements",
      "150 MB Study Material Storage",
    ],
    features: {
      examsAndResults: true,
      studyMaterials: true,
      announcements: true,
      reports: false,
      whatsAppAlerts: false,
      whatsAppQueue: false,
      idCardGenerator: false,
      customLogoOnReceipts: false,
      excelExport: false,
      advancedAnalytics: false,
      multipleStaffLogins: false,
    },
  },
  growth: {
    id: "growth",
    name: "Growth",
    tagline: "For established coaching centers & academies",
    monthlyPrice: 199,
    annualPrice: 1999,
    maxStudents: 250,
    maxStaff: 5,
    maxBatches: 10,
    storageMb: 2048,
    badge: "Most Popular",
    highlights: [
      "Up to 250 Active Students",
      "Up to 5 Staff/Teacher Logins",
      "Up to 10 Batches",
      "1-Click WhatsApp Parent Alerts (wa.me)",
      "Reports & Fee Defaulters List",
      "2 GB Study Material Cloud Storage",
    ],
    features: {
      examsAndResults: true,
      studyMaterials: true,
      announcements: true,
      reports: true,
      whatsAppAlerts: true,
      whatsAppQueue: false,
      idCardGenerator: false,
      customLogoOnReceipts: false,
      excelExport: false,
      advancedAnalytics: false,
      multipleStaffLogins: true,
    },
  },
  enterprise: {
    id: "enterprise",
    name: "Pro Enterprise",
    tagline: "For competitive prep institutes & multi-batch academies",
    monthlyPrice: 499,
    annualPrice: 4999,
    maxStudents: Infinity,
    maxStaff: Infinity,
    maxBatches: Infinity,
    storageMb: 10240,
    badge: "Full Power",
    highlights: [
      "Unlimited Students & Batches",
      "Unlimited Staff & Faculty Logins",
      "Printable Student ID Card Generator (QR Code)",
      "Coaching Logo on Header & Receipts",
      "Bulk WhatsApp Queue & Custom Templates",
      "1-Click Excel / CSV Data Backup & Export",
      "Advanced Revenue & Dropout Analytics",
      "10 GB Cloud Storage",
    ],
    features: {
      examsAndResults: true,
      studyMaterials: true,
      announcements: true,
      reports: true,
      whatsAppAlerts: true,
      whatsAppQueue: true,
      idCardGenerator: true,
      customLogoOnReceipts: true,
      excelExport: true,
      advancedAnalytics: true,
      multipleStaffLogins: true,
    },
  },
};

export function getEffectivePlanId(
  planId?: string | null,
  status?: string | null
): string {
  // Any account on "trial" status gets strictly "free_trial" limits,
  // even if an older trial record had "growth" or "enterprise" stored in DB.
  if (status === "trial") {
    return "free_trial";
  }
  return planId || "free_trial";
}

export function getPlanConfig(planId?: string | null, status?: string | null): PlanFeatureConfig {
  const effective = getEffectivePlanId(planId, status);
  const normalized = effective.trim().toLowerCase();
  if (normalized === "enterprise" || normalized === "pro") {
    return SUBSCRIPTION_PLANS.enterprise;
  }
  if (normalized === "growth") {
    return SUBSCRIPTION_PLANS.growth;
  }
  if (normalized === "starter") {
    return SUBSCRIPTION_PLANS.starter;
  }
  return FREE_TRIAL_PLAN;
}

export function isPlanActive(status?: string | null, expiresAt?: Date | string | null): boolean {
  if (!status) return false;
  if (status === "active" || status === "trial") {
    if (!expiresAt) return true;
    return new Date(expiresAt).getTime() > Date.now();
  }
  return false;
}

/**
 * Strict plan-based feature gate.
 * Free trial ("free_trial" / status="trial") gets demo limits only;
 * Starter ("starter") unlocks Exams, Materials & Announcements;
 * Growth ("growth") unlocks 1-click WhatsApp, Reports & 5 staff;
 * Pro Enterprise ("enterprise") unlocks ID cards, Excel export, bulk queue, custom logo & analytics.
 */
export function hasPlanFeature(
  planId: string | null | undefined,
  status: string | null | undefined,
  expiresAt: Date | string | null | undefined,
  feature: PlanFeatureKey
): boolean {
  if (!isPlanActive(status, expiresAt)) {
    return false;
  }
  return getPlanConfig(planId, status).features[feature];
}
