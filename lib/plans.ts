export type PlanId = "starter" | "growth" | "enterprise";
export type BillingCycle = "monthly" | "annual";
export type SubscriptionStatus = "trial" | "active" | "expired" | "grace_period";

export interface PlanFeatureConfig {
  id: PlanId;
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
    whatsAppAlerts: boolean;
    whatsAppQueue: boolean;
    idCardGenerator: boolean;
    customLogoOnReceipts: boolean;
    excelExport: boolean;
    advancedAnalytics: boolean;
    multipleStaffLogins: boolean;
  };
}

export const SUBSCRIPTION_PLANS: Record<PlanId, PlanFeatureConfig> = {
  starter: {
    id: "starter",
    name: "Starter",
    tagline: "For micro coaching & home tutors",
    monthlyPrice: 50,
    annualPrice: 500,
    maxStudents: 75,
    maxStaff: 1,
    maxBatches: 3,
    storageMb: 150,
    highlights: [
      "Up to 75 Active Students",
      "1 Owner Admin Login",
      "Up to 3 Batches",
      "Manual Attendance & Fee Records",
      "150 MB Notes Storage",
    ],
    features: {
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
    monthlyPrice: 70,
    annualPrice: 700,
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
      "Auto Fee Dues & Defaulters List",
      "2 GB Study Material Cloud Storage",
    ],
    features: {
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
    monthlyPrice: 100,
    annualPrice: 1000,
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

export function getPlanConfig(planId?: string | null): PlanFeatureConfig {
  const normalized = (planId || "").trim().toLowerCase();
  if (normalized === "enterprise" || normalized === "pro") {
    return SUBSCRIPTION_PLANS.enterprise;
  }
  if (normalized === "growth") {
    return SUBSCRIPTION_PLANS.growth;
  }
  return SUBSCRIPTION_PLANS.starter;
}

export function isPlanActive(status?: string | null, expiresAt?: Date | string | null): boolean {
  if (!status) return true; // Default trial/active if unspecified
  if (status === "active" || status === "trial") {
    if (!expiresAt) return true;
    return new Date(expiresAt).getTime() > Date.now();
  }
  return false;
}
