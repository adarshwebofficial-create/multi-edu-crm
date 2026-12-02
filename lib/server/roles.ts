export type PlatformRole = "super_admin";

export type InstituteRole =
  | "institute_owner"
  | "admin"
  | "counselor"
  | "teacher"
  | "accountant"
  | "student"
  | "parent";

export type MembershipRole = PlatformRole | InstituteRole;

export const PLATFORM_ROLES: readonly PlatformRole[] = ["super_admin"];

export const INSTITUTE_ROLES: readonly InstituteRole[] = [
  "institute_owner",
  "admin",
  "counselor",
  "teacher",
  "accountant",
  "student",
  "parent",
];

export const ALL_MEMBERSHIP_ROLES: readonly MembershipRole[] = [
  ...PLATFORM_ROLES,
  ...INSTITUTE_ROLES,
];

export const MEMBERSHIP_ROLE_LABELS: Record<MembershipRole, string> = {
  super_admin: "Super Admin",
  institute_owner: "Institute Owner",
  admin: "Admin",
  counselor: "Counselor",
  teacher: "Teacher",
  accountant: "Accountant",
  student: "Student",
  parent: "Parent",
};

export type AccountStatus =
  | "active"
  | "pending"
  | "suspended"
  | "banned";

export const ACCOUNT_STATUSES: readonly AccountStatus[] = [
  "active",
  "pending",
  "suspended",
  "banned",
];

export type MembershipStatus =
  | "active"
  | "pending"
  | "suspended"
  | "invited"
  | "revoked";

export const MEMBERSHIP_STATUSES: readonly MembershipStatus[] = [
  "active",
  "pending",
  "suspended",
  "invited",
  "revoked",
];

export type InstituteStatus = "active" | "suspended" | "pending" | "archived";

export const INSTITUTE_STATUSES: readonly InstituteStatus[] = [
  "active",
  "suspended",
  "pending",
  "archived",
];

export function isPlatformRole(role: string): role is PlatformRole {
  return (PLATFORM_ROLES as readonly string[]).includes(role);
}

export function isInstituteRole(role: string): role is InstituteRole {
  return (INSTITUTE_ROLES as readonly string[]).includes(role);
}

export function isMembershipRole(role: unknown): role is MembershipRole {
  return (
    typeof role === "string" &&
    (ALL_MEMBERSHIP_ROLES as readonly string[]).includes(role)
  );
}
